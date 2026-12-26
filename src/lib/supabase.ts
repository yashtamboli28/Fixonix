import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as sharedSupabase } from '../supabaseClient';
import { calculateHaversineKm } from './geo';
import type { PublicTechnician, ServiceCategory } from '../types/marketplace';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseClientConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  supabaseUrl.startsWith('http');

// Reuse the single shared Supabase client to avoid Web Locks contention between duplicate instances
export const supabase: SupabaseClient | null = sharedSupabase;

/**
 * Uploads an image file to Supabase Storage bucket `repair-media` when Supabase is configured,
 * returning the public URL, or returns null so the caller falls back to compressed Data URL persistence.
 */
export async function uploadImageToSupabaseStorage(
  file: File,
  folder: 'profiles' | 'bookings'
): Promise<string | null> {
  if (!supabase) return null;
  try {
    const ext = file.name.split('.').pop() || 'jpg';
    const filePath = `${folder}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from('repair-media')
      .upload(filePath, file, { upsert: false });
    if (error) return null;
    const { data } = supabase.storage.from('repair-media').getPublicUrl(filePath);
    return data.publicUrl || null;
  } catch {
    return null;
  }
}

function isMissingTableOrColumnError(error: any): boolean {
  const msg = String(error?.message || '');
  return (
    error?.code === 'PGRST205' ||
    error?.code === 'PGRST204' ||
    error?.code === '42P01' ||
    error?.code === '42703' ||
    msg.includes('Could not find the table') ||
    msg.includes('Could not find the')
  );
}

/**
 * Best-effort sync of a signed-in user's profile row to Supabase (`public.profiles`).
 * Silently skips when the Supabase tables have not been created yet.
 */
export async function mirrorProfileToSupabase(input: {
  fullName: string;
  phone?: string | null;
  email?: string | null;
  gender?: string | null;
  role?: 'customer' | 'technician';
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) return false;

    const { error } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        full_name: input.fullName,
        phone: input.phone || null,
        email: input.email || user.email || null,
        gender: input.gender || null,
        role: input.role || 'customer',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      if (!isMissingTableOrColumnError(error)) {
        console.warn('Supabase profile mirror skipped:', error.message);
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Best-effort sync of a customer address & profile location to Supabase.
 * Falls back to core columns if migration 002 has not been run yet.
 */
export async function mirrorAddressToSupabase(input: {
  houseNo?: string;
  street?: string;
  fullAddress: string;
  formattedAddress?: string;
  locality: string;
  district?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  landmark?: string;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) return false;

    await mirrorProfileToSupabase({
      fullName:
        (user.user_metadata?.full_name as string) ||
        user.email?.split('@')[0] ||
        'FIXONIX Customer',
      email: user.email || null,
      phone: user.phone || (user.user_metadata?.phone as string) || null,
      role: 'customer',
    });

    const nowIso = new Date().toISOString();
    const resolvedFormatted = input.formattedAddress || input.fullAddress;

    await supabase
      .from('customer_addresses')
      .update({ is_default: false })
      .eq('customer_id', user.id);

    const { error } = await supabase.from('customer_addresses').insert({
      customer_id: user.id,
      house_no: input.houseNo || '',
      street: input.street || null,
      full_address: input.fullAddress,
      formatted_address: resolvedFormatted,
      locality: input.locality,
      district: input.district || null,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      country: input.country || 'India',
      landmark: input.landmark || null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      location_updated_at: nowIso,
      is_default: true,
    });

    if (error && isMissingTableOrColumnError(error)) {
      await supabase.from('customer_addresses').insert({
        customer_id: user.id,
        house_no: input.houseNo || '',
        full_address: input.fullAddress,
        locality: input.locality,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        is_default: true,
      });
    } else if (error) {
      console.warn('Supabase address mirror skipped:', error.message);
      return false;
    }

    // Best-effort sync of confirmed GPS location onto public.profiles
    await supabase
      .from('profiles')
      .update({
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        formatted_address: resolvedFormatted,
        city: input.city,
        district: input.district || null,
        state: input.state,
        pincode: input.pincode,
        country: input.country || 'India',
        landmark: input.landmark || null,
        location_updated_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', user.id);

    return true;
  } catch {
    return false;
  }
}

/**
 * Best-effort sync of a pending technician onboarding request to Supabase
 * (`public.technician_profiles`) so the admin can review and approve it in Supabase.
 */
export async function mirrorTechnicianRequestToSupabase(input: {
  fullName: string;
  phone?: string;
  email?: string;
  gender?: string;
  fullAddress: string;
  serviceArea: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  serviceRadiusKm: number;
  hasShop: boolean;
  shopName?: string;
  shopAddress?: string;
  shopLocation?: string;
  shopContact?: string;
  serviceMode: string;
  experienceYears: number;
  professionalDescription: string;
  deviceSpecialization: 'mobile' | 'laptop' | 'both';
  skills: string;
  profileImage?: string;
  breakTime?: string;
  isAvailable: boolean;
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) return false;

    await mirrorProfileToSupabase({
      fullName: input.fullName,
      phone: input.phone || null,
      email: input.email || user.email || null,
      gender: input.gender || null,
      role: 'technician',
    });

    const { error } = await supabase.from('technician_profiles').upsert(
      {
        user_id: user.id,
        experience_years: input.experienceYears,
        professional_description: input.professionalDescription,
        skills: input.skills,
        device_specialization: input.deviceSpecialization,
        has_shop: input.hasShop,
        shop_name: input.shopName || null,
        shop_address: input.shopAddress || null,
        shop_location: input.shopLocation || null,
        shop_contact: input.shopContact || null,
        service_mode: input.serviceMode,
        full_address: input.fullAddress,
        service_area: input.serviceArea,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        latitude: input.latitude ?? 12.9716,
        longitude: input.longitude ?? 77.5946,
        service_radius_km: input.serviceRadiusKm,
        profile_image: input.profileImage || null,
        break_time: input.breakTime || null,
        verification_status: 'pending',
        is_available: input.isAvailable,
        is_active: true,
        is_demo: false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      if (!isMissingTableOrColumnError(error)) {
        console.warn('Supabase technician request mirror skipped:', error.message);
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function mirrorTechnicianLocationToSupabase(input: {
  fullAddress?: string;
  formattedAddress?: string;
  serviceArea: string;
  district?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  landmark?: string;
  latitude: number;
  longitude: number;
  hasShop?: boolean;
  shopName?: string | null;
  shopAddress?: string | null;
  shopLocation?: string | null;
  shopContact?: string | null;
  shopLatitude?: number | null;
  shopLongitude?: number | null;
}): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) return false;
    const nowIso = new Date().toISOString();

    const { error } = await supabase
      .from('technician_profiles')
      .update({
        full_address: input.fullAddress || input.formattedAddress || null,
        formatted_address: input.formattedAddress || input.fullAddress || null,
        service_area: input.serviceArea,
        district: input.district || null,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        country: input.country || 'India',
        landmark: input.landmark || null,
        latitude: input.latitude,
        longitude: input.longitude,
        location_updated_at: nowIso,
        has_shop: input.hasShop ?? undefined,
        shop_name: input.shopName ?? undefined,
        shop_address: input.shopAddress ?? undefined,
        shop_location: input.shopLocation ?? undefined,
        shop_contact: input.shopContact ?? undefined,
        shop_latitude: input.shopLatitude ?? undefined,
        shop_longitude: input.shopLongitude ?? undefined,
        updated_at: nowIso,
      })
      .eq('user_id', user.id);

    if (error && isMissingTableOrColumnError(error)) {
      await supabase
        .from('technician_profiles')
        .update({
          full_address: input.fullAddress || input.formattedAddress || null,
          service_area: input.serviceArea,
          city: input.city,
          state: input.state,
          pincode: input.pincode,
          latitude: input.latitude,
          longitude: input.longitude,
          has_shop: input.hasShop ?? undefined,
          shop_name: input.shopName ?? undefined,
          shop_address: input.shopAddress ?? undefined,
          shop_location: input.shopLocation ?? undefined,
          shop_contact: input.shopContact ?? undefined,
          updated_at: nowIso,
        })
        .eq('user_id', user.id);
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchCategoriesFromSupabase(): Promise<ServiceCategory[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('service_categories')
    .select('*')
    .eq('is_active', true);
  if (error || !data) return null;
  return data.map((row: any) => ({
    id: row.id,
    deviceType: row.device_type,
    categoryName: row.category_name,
    description: row.description,
    isActive: row.is_active,
  }));
}

export async function fetchApprovedTechniciansFromSupabase(params: {
  lat?: number;
  lng?: number;
  deviceType?: string;
  search?: string;
  availableOnly?: boolean;
  withinRadiusOnly?: boolean;
  sortBy?: 'nearest' | 'experience';
}): Promise<PublicTechnician[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('technician_profiles')
    .select(
      `
      id,
      experience_years,
      professional_description,
      skills,
      device_specialization,
      has_shop,
      shop_name,
      shop_location,
      service_mode,
      service_area,
      city,
      state,
      pincode,
      latitude,
      longitude,
      service_radius_km,
      profile_image,
      break_time,
      verification_status,
      is_available,
      is_demo,
      profiles!inner(full_name, phone, is_demo),
      technician_services(id, technician_id, device_type, repair_category, supported_brands),
      technician_availability(id, technician_id, day_of_week, start_time, end_time, is_available)
    `
    )
    .eq('verification_status', 'approved')
    .eq('is_active', true);

  if (error || !data) return null;

  const filteredData = data.filter((row: any) => {
    const profileObj = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const isDemo = Boolean(row.is_demo || profileObj?.is_demo);
    if (!isDemo) return true;
    return profileObj?.phone === '+919900112233';
  });

  const hasCoords =
    typeof params.lat === 'number' &&
    !Number.isNaN(params.lat) &&
    typeof params.lng === 'number' &&
    !Number.isNaN(params.lng);

  let mapped: PublicTechnician[] = filteredData.map((row: any) => {
    const profileObj = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const services = (row.technician_services || []).map((s: any) => ({
      id: s.id,
      technicianId: s.technician_id,
      deviceType: s.device_type,
      repairCategory: s.repair_category,
      supportedBrands: s.supported_brands,
    }));
    const availability = (row.technician_availability || []).map((a: any) => ({
      id: a.id,
      technicianId: a.technician_id,
      dayOfWeek: a.day_of_week,
      startTime: a.start_time,
      endTime: a.end_time,
      isAvailable: a.is_available,
    }));

    const distanceKm = hasCoords
      ? calculateHaversineKm(params.lat!, params.lng!, row.latitude, row.longitude)
      : null;

    const workingDays = availability.filter((d: any) => d.isAvailable);
    const workingHoursSummary =
      workingDays.length > 0
        ? `${workingDays[0].startTime} – ${workingDays[0].endTime} (${workingDays.length} days/wk)`
        : 'By appointment';

    const brandsSet = new Set<string>();
    const catsSet = new Set<string>();
    for (const s of services) {
      s.supportedBrands
        .split(',')
        .map((b: string) => b.trim())
        .filter(Boolean)
        .forEach((b: string) => brandsSet.add(b));
      s.repairCategory
        .split(',')
        .map((c: string) => c.trim())
        .filter(Boolean)
        .forEach((c: string) => catsSet.add(c));
    }

    return {
      id: row.id,
      fullName: profileObj?.full_name || 'Technician',
      isDemo: Boolean(row.is_demo || profileObj?.is_demo),
      experienceYears: row.experience_years,
      professionalDescription: row.professional_description,
      skills: row.skills,
      deviceSpecialization: row.device_specialization,
      hasShop: row.has_shop,
      shopName: row.shop_name,
      shopLocation: row.shop_location,
      serviceMode: row.service_mode,
      serviceArea: row.service_area,
      city: row.city,
      state: row.state,
      pincode: row.pincode,
      serviceRadiusKm: row.service_radius_km,
      profileImage: row.profile_image,
      breakTime: row.break_time,
      verificationStatus: row.verification_status,
      isAvailable: row.is_available,
      distanceKm,
      withinServiceRadius:
        distanceKm !== null ? distanceKm <= row.service_radius_km : true,
      workingHoursSummary,
      supportedBrands: Array.from(brandsSet),
      repairCategories: Array.from(catsSet),
      services,
      availability,
    };
  });

  if (params.availableOnly) {
    mapped = mapped.filter((t) => t.isAvailable);
  }
  if (params.deviceType && params.deviceType !== 'all') {
    const dev = params.deviceType.toLowerCase();
    mapped = mapped.filter((t) =>
      dev.includes('mobile')
        ? t.deviceSpecialization === 'mobile' || t.deviceSpecialization === 'both'
        : t.deviceSpecialization === 'laptop' || t.deviceSpecialization === 'both'
    );
  }
  if (params.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    mapped = mapped.filter(
      (t) =>
        t.fullName.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q) ||
        t.serviceArea.toLowerCase().includes(q) ||
        t.skills.toLowerCase().includes(q) ||
        t.supportedBrands.some((b) => b.toLowerCase().includes(q))
    );
  }
  if (params.withinRadiusOnly && hasCoords) {
    mapped = mapped.filter((t) => t.withinServiceRadius);
  }
  if (params.sortBy === 'experience') {
    mapped.sort((a, b) => b.experienceYears - a.experienceYears);
  } else if (hasCoords) {
    mapped.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
  }

  return mapped;
}
