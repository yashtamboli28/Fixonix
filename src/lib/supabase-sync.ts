import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { profiles, technicianProfiles } from '../db/schema.ts';

interface SupabaseTechnicianRow {
  id: string;
  user_id: string;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  service_area?: string | null;
  full_address?: string | null;
  shop_name?: string | null;
  skills?: string | null;
  experience_years?: number | null;
  verification_status: 'pending' | 'approved' | 'rejected' | string;
  is_active: boolean;
  is_demo?: boolean | null;
}

const DEFAULT_SUPABASE_URL = 'https://udymulruitfntqeemszg.supabase.co';
const DEFAULT_SUPABASE_PUBLIC_KEY = 'sb_publishable_FjYqO_lq4kglH07GuqDUTA_YJLJHJQK';
const SYNC_COOLDOWN_MS = 4000;
const FETCH_TIMEOUT_MS = 4500;

let lastGlobalSyncAt = 0;
let inFlightGlobalSync: Promise<number> | null = null;

function getSupabaseConfig(): { url: string; publicKey: string } {
  const rawCandidate = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  ).trim();
  const isHttpUrl =
    rawCandidate.startsWith('https://') || rawCandidate.startsWith('http://');
  const url = (isHttpUrl ? rawCandidate : DEFAULT_SUPABASE_URL)
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/+$/, '');
  const publicKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_PUBLIC_KEY
  ).trim();
  return { url, publicKey };
}

function norm(value: string | null | undefined): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isSameTechnicianRecord(
  localTech: {
    city: string;
    serviceArea: string;
    pincode: string;
    fullAddress: string | null;
    shopName: string | null;
    skills: string;
    isDemo: boolean;
  },
  localFirebaseUid: string | null,
  supa: SupabaseTechnicianRow
): boolean {
  if (localFirebaseUid && supa.user_id && localFirebaseUid === supa.user_id) {
    return true;
  }

  // Fallback match for technicians who onboarded via phone OTP / separate auth session
  if (localTech.isDemo || Boolean(supa.is_demo)) {
    return false;
  }

  const sameCity = norm(localTech.city) !== '' && norm(localTech.city) === norm(supa.city);
  const sameArea =
    norm(localTech.serviceArea) !== '' &&
    norm(localTech.serviceArea) === norm(supa.service_area);
  const samePincode =
    norm(localTech.pincode) !== '' && norm(localTech.pincode) === norm(supa.pincode);

  if (!sameCity || !sameArea || !samePincode) {
    return false;
  }

  if (norm(localTech.fullAddress) && norm(supa.full_address)) {
    if (norm(localTech.fullAddress) === norm(supa.full_address)) return true;
  }
  if (norm(localTech.shopName) && norm(supa.shop_name)) {
    if (norm(localTech.shopName) === norm(supa.shop_name)) return true;
  }
  if (norm(localTech.skills) && norm(supa.skills)) {
    if (norm(localTech.skills) === norm(supa.skills)) return true;
  }

  // City + service area + pincode all match on a real (non-demo) technician profile
  return true;
}

async function fetchJsonWithTimeout(url: string, headers: Record<string, string>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pulls admin-approved technician rows from Supabase using the public RLS policy
 * ("Public discovery of approved technicians") so only genuinely admin-approved rows
 * are returned and synced into the local PostgreSQL database.
 */
export async function syncApprovedTechniciansFromSupabase(options?: {
  force?: boolean;
}): Promise<number> {
  const force = Boolean(options?.force);
  if (!force && Date.now() - lastGlobalSyncAt < SYNC_COOLDOWN_MS) {
    return 0;
  }
  if (inFlightGlobalSync) {
    return inFlightGlobalSync;
  }

  inFlightGlobalSync = (async () => {
    try {
      const { url, publicKey } = getSupabaseConfig();
      const endpoint = `${url}/rest/v1/technician_profiles?verification_status=eq.approved&is_active=eq.true&select=id,user_id,city,state,pincode,service_area,full_address,shop_name,skills,experience_years,verification_status,is_active,is_demo`;

      const rows = (await fetchJsonWithTimeout(endpoint, {
        apikey: publicKey,
        Authorization: `Bearer ${publicKey}`,
      })) as SupabaseTechnicianRow[] | null;

      lastGlobalSyncAt = Date.now();
      if (!Array.isArray(rows) || rows.length === 0) {
        return 0;
      }

      const localRows = await db
        .select({
          tech: technicianProfiles,
          firebaseUid: profiles.firebaseUid,
        })
        .from(technicianProfiles)
        .innerJoin(profiles, eq(technicianProfiles.userId, profiles.id));

      let updatedCount = 0;

      for (const supa of rows) {
        if (supa.verification_status !== 'approved' || !supa.is_active) {
          continue;
        }

        const matched = localRows.find(({ tech, firebaseUid }) =>
          isSameTechnicianRecord(tech, firebaseUid, supa)
        );

        if (!matched) continue;

        if (
          matched.tech.verificationStatus !== 'approved' ||
          !matched.tech.isActive
        ) {
          await db
            .update(technicianProfiles)
            .set({
              verificationStatus: 'approved',
              isActive: true,
              updatedAt: new Date(),
            })
            .where(eq(technicianProfiles.id, matched.tech.id));
          matched.tech.verificationStatus = 'approved';
          matched.tech.isActive = true;
          updatedCount += 1;
        }
      }

      return updatedCount;
    } catch {
      return 0;
    } finally {
      inFlightGlobalSync = null;
    }
  })();

  return inFlightGlobalSync;
}

/**
 * Syncs a single authenticated technician's exact approval status (`pending`,
 * `approved`, or `rejected`) from Supabase using their own Bearer JWT under RLS.
 */
export async function syncTechnicianStatusFromSupabaseToken(
  localProfileId: string,
  supaUserId: string,
  bearerToken: string
): Promise<void> {
  try {
    const [localTech] = await db
      .select()
      .from(technicianProfiles)
      .where(eq(technicianProfiles.userId, localProfileId))
      .limit(1);

    if (!localTech) return;

    const { url, publicKey } = getSupabaseConfig();
    const endpoint = `${url}/rest/v1/technician_profiles?user_id=eq.${encodeURIComponent(
      supaUserId
    )}&select=id,user_id,verification_status,is_active&limit=1`;

    const rows = (await fetchJsonWithTimeout(endpoint, {
      apikey: publicKey,
      Authorization: `Bearer ${bearerToken}`,
    })) as SupabaseTechnicianRow[] | null;

    if (!Array.isArray(rows) || rows.length === 0) return;

    const supaRow = rows[0];
    const allowedStatuses = new Set(['pending', 'approved', 'rejected']);
    if (!allowedStatuses.has(supaRow.verification_status)) return;

    const nextStatus = supaRow.verification_status as
      | 'pending'
      | 'approved'
      | 'rejected';
    const nextActive = Boolean(supaRow.is_active);

    if (
      localTech.verificationStatus !== nextStatus ||
      localTech.isActive !== nextActive
    ) {
      await db
        .update(technicianProfiles)
        .set({
          verificationStatus: nextStatus,
          isActive: nextActive,
          updatedAt: new Date(),
        })
        .where(eq(technicianProfiles.id, localTech.id));
    }
  } catch {
    // Non-fatal: fall back to current local DB state
  }
}
