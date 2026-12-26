import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { normalizeIndianPhone } from '../lib/geo.ts';

export interface VerifiedIdentity {
  uid: string;
  email?: string;
  phone?: string;
  name?: string;
  authMethod: 'firebase' | 'phone_otp' | 'supabase';
}

export interface AuthRequest extends Request {
  authIdentity?: VerifiedIdentity;
}

// Ephemeral in-memory secret and OTP store (never persisted to database tables per security rules)
const SESSION_SECRET = crypto.randomBytes(32).toString('hex');

interface OtpChallenge {
  otpHash: string;
  expiresAt: number;
  attempts: number;
}

const otpChallenges = new Map<string, OtpChallenge>();

// Configured controlled demo fixed OTP (supports fallback test phone numbers)
const DEMO_FIXED_OTP = '123456';

function hashValue(val: string): string {
  return crypto.createHash('sha256').update(`${val}:${SESSION_SECRET}`).digest('hex');
}

export function createPhoneOtpChallenge(phone: string): { expiresInSeconds: number; demoHint: string } {
  const expiresAt = Date.now() + 5 * 60 * 1000;
  otpChallenges.set(phone, {
    otpHash: hashValue(DEMO_FIXED_OTP),
    expiresAt,
    attempts: 0,
  });
  return {
    expiresInSeconds: 300,
    demoHint: 'Controlled Demo Mode active: use configured test OTP 123456',
  };
}

export function verifyPhoneOtpChallenge(phone: string, otpCode: string): boolean {
  const challenge = otpChallenges.get(phone);
  if (!challenge) {
    return false;
  }
  if (Date.now() > challenge.expiresAt) {
    otpChallenges.delete(phone);
    return false;
  }
  challenge.attempts += 1;
  if (challenge.attempts > 5) {
    otpChallenges.delete(phone);
    return false;
  }
  const incomingHash = hashValue(otpCode.trim());
  if (incomingHash === challenge.otpHash) {
    otpChallenges.delete(phone);
    return true;
  }
  return false;
}

export function signPhoneSessionToken(phone: string): string {
  const payload = JSON.stringify({
    phone,
    iat: Date.now(),
    exp: Date.now() + 24 * 60 * 60 * 1000,
  });
  const base64Payload = Buffer.from(payload, 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(base64Payload)
    .digest('base64url');
  return `otp.${base64Payload}.${signature}`;
}

function verifyPhoneSessionToken(token: string): { phone: string } | null {
  if (!token.startsWith('otp.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, base64Payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(base64Payload)
    .digest('base64url');
  if (signature !== expectedSig) return null;

  try {
    const decoded = JSON.parse(Buffer.from(base64Payload, 'base64url').toString('utf8'));
    if (!decoded.phone || Date.now() > decoded.exp) {
      return null;
    }
    return { phone: decoded.phone };
  } catch {
    return null;
  }
}

// Supabase project endpoint helper (read dynamically so dotenv.config() ordering never affects values)
function getSupabaseAuthConfig(): { url: string; publicKey: string } {
  const defaultUrl = 'https://udymulruitfntqeemszg.supabase.co';
  const rawCandidate = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    defaultUrl
  ).trim();
  const isHttpUrl =
    rawCandidate.startsWith('https://') || rawCandidate.startsWith('http://');
  const url = (isHttpUrl ? rawCandidate : defaultUrl)
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/+$/, '');
  const publicKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    'sb_publishable_FjYqO_lq4kglH07GuqDUTA_YJLJHJQK'
  ).trim();
  return { url, publicKey };
}

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface JwtPayload {
  iss?: string;
  sub?: string;
  aud?: string | string[];
  exp?: number;
  email?: string;
  phone?: string;
  user_metadata?: {
    full_name?: string;
    phone?: string;
    role?: string;
  };
}

interface CachedJwks {
  fetchedAt: number;
  url: string;
  keys: Array<Record<string, any>>;
}

const JWKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
let jwksCache: CachedJwks | null = null;

function decodeJwtParts(token: string): {
  header: JwtHeader;
  payload: JwtPayload;
  signingInput: string;
  signature: Buffer;
} | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as JwtHeader;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as JwtPayload;
    return {
      header,
      payload,
      signingInput: `${parts[0]}.${parts[1]}`,
      signature: Buffer.from(parts[2], 'base64url'),
    };
  } catch {
    return null;
  }
}

function isSupabaseIssuedToken(header: JwtHeader, payload: JwtPayload, supabaseUrl: string): boolean {
  if (payload.iss) {
    const expectedIss = `${supabaseUrl}/auth/v1`;
    if (payload.iss === expectedIss || payload.iss.includes('.supabase.co/auth/v1')) {
      return true;
    }
  }
  // Supabase issues ES256 tokens; Firebase Auth ID tokens strictly use RS256
  if (header.alg === 'ES256') {
    return true;
  }
  return false;
}

function isTokenExpired(payload: JwtPayload): boolean {
  return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
}

async function fetchSupabaseJwks(supabaseUrl: string, forceRefresh = false): Promise<Array<Record<string, any>>> {
  const now = Date.now();
  if (
    !forceRefresh &&
    jwksCache &&
    jwksCache.url === supabaseUrl &&
    now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS
  ) {
    return jwksCache.keys;
  }

  const resp = await fetch(`${supabaseUrl}/auth/v1/.well-known/jwks.json`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new Error(`JWKS fetch failed with status ${resp.status}`);
  }
  const data = (await resp.json()) as { keys?: Array<Record<string, any>> };
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  jwksCache = { fetchedAt: now, url: supabaseUrl, keys };
  return keys;
}

async function verifySupabaseJwtLocally(
  token: string,
  parts: NonNullable<ReturnType<typeof decodeJwtParts>>,
  supabaseUrl: string
): Promise<VerifiedIdentity | null> {
  const { header, payload, signingInput, signature } = parts;
  if (!header.alg || !payload.sub || typeof payload.exp !== 'number') return null;
  if (isTokenExpired(payload)) return null;

  const expectedIss = `${supabaseUrl}/auth/v1`;
  const tokenIss = String(payload.iss || '').replace(/\/+$/, '');
  if (tokenIss !== expectedIss) {
    console.warn(`Supabase JWT issuer mismatch: got "${tokenIss}", expected "${expectedIss}"`);
    return null;
  }

  const audValid =
    !payload.aud ||
    payload.aud === 'authenticated' ||
    (Array.isArray(payload.aud) && payload.aud.includes('authenticated'));
  if (!audValid) {
    console.warn('Supabase JWT audience mismatch:', payload.aud);
    return null;
  }

  if (header.alg !== 'ES256' && header.alg !== 'RS256') {
    console.warn('Supabase JWT unsupported alg:', header.alg);
    return null;
  }

  try {
    let keys = await fetchSupabaseJwks(supabaseUrl, false);
    let jwk = header.kid
      ? keys.find((k) => k.kid === header.kid)
      : keys.find((k) => k.alg === header.alg || (header.alg === 'ES256' && k.kty === 'EC'));

    // Handle key rotation by refreshing JWKS once if kid is missing from cache
    if (!jwk && header.kid) {
      keys = await fetchSupabaseJwks(supabaseUrl, true);
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) {
      console.warn('Supabase JWKS key not found for kid:', header.kid);
      return null;
    }

    const publicKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
    const verified =
      header.alg === 'ES256'
        ? crypto.verify(
            'sha256',
            Buffer.from(signingInput, 'utf8'),
            { key: publicKey, dsaEncoding: 'ieee-p1363' },
            signature
          )
        : crypto.verify(
            'RSA-SHA256',
            Buffer.from(signingInput, 'utf8'),
            publicKey,
            signature
          );

    if (!verified) {
      console.warn('Supabase JWT signature verification returned false for kid:', header.kid);
      return null;
    }

    const rawPhone = payload.phone || payload.user_metadata?.phone || '';
    const normalizedPhone = rawPhone ? normalizeIndianPhone(String(rawPhone)) : '';
    return {
      uid: `supabase:${payload.sub}`,
      email: payload.email || undefined,
      phone: /^\+91\d{10}$/.test(normalizedPhone) ? normalizedPhone : rawPhone || undefined,
      name: payload.user_metadata?.full_name || undefined,
      authMethod: 'supabase',
    };
  } catch (err) {
    console.warn('Supabase JWKS verification failed, falling back to /auth/v1/user:', err instanceof Error ? err.message : err);
    return null;
  }
}

async function verifySupabaseViaEndpoint(
  token: string,
  supabaseUrl: string,
  publicKey: string
): Promise<VerifiedIdentity | null> {
  try {
    const resp = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: publicKey,
      },
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      console.warn(`Supabase /auth/v1/user rejected token (${resp.status}):`, body.slice(0, 180));
      return null;
    }
    const user: any = await resp.json();
    if (!user?.id) return null;
    const rawPhone = user.phone || user.user_metadata?.phone || '';
    const normalizedPhone = rawPhone ? normalizeIndianPhone(String(rawPhone)) : '';
    return {
      uid: `supabase:${user.id}`,
      email: user.email || undefined,
      phone: /^\+91\d{10}$/.test(normalizedPhone) ? normalizedPhone : rawPhone || undefined,
      name: user.user_metadata?.full_name || undefined,
      authMethod: 'supabase',
    };
  } catch (err) {
    console.warn('Supabase /auth/v1/user fetch failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();

  // 1. Check Phone OTP HMAC session token
  if (token.startsWith('otp.')) {
    const phoneData = verifyPhoneSessionToken(token);
    if (!phoneData) {
      res.status(401).json({ error: 'Unauthorized: Session expired or invalid OTP token' });
      return;
    }
    req.authIdentity = {
      uid: `phone:${phoneData.phone}`,
      phone: phoneData.phone,
      authMethod: 'phone_otp',
    };
    next();
    return;
  }

  const { url: supabaseUrl, publicKey: supabasePublicKey } = getSupabaseAuthConfig();
  const jwtParts = decodeJwtParts(token);

  // 2. Check Supabase Auth JWT (Email confirmation & Twilio SMS OTP, including ES256 tokens)
  if (jwtParts && isSupabaseIssuedToken(jwtParts.header, jwtParts.payload, supabaseUrl)) {
    if (isTokenExpired(jwtParts.payload)) {
      res.status(401).json({
        error: 'Unauthorized: Your session has expired. Please sign in again.',
        code: 'SUPABASE_TOKEN_EXPIRED',
      });
      return;
    }

    const localIdentity = await verifySupabaseJwtLocally(token, jwtParts, supabaseUrl);
    if (localIdentity) {
      req.authIdentity = localIdentity;
      next();
      return;
    }

    const remoteIdentity = await verifySupabaseViaEndpoint(token, supabaseUrl, supabasePublicKey);
    if (remoteIdentity) {
      req.authIdentity = remoteIdentity;
      next();
      return;
    }

    // Never pass a Supabase / ES256 token to Firebase Admin verifyIdToken()
    res.status(401).json({
      error: 'Unauthorized: Invalid or expired Supabase session. Please sign in again.',
      code: 'SUPABASE_TOKEN_INVALID',
    });
    return;
  }

  // 3. Fallback to Firebase ID token verification (RS256) via firebase-admin
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authIdentity = {
      uid: decoded.uid,
      email: decoded.email,
      phone: decoded.phone_number,
      name: decoded.name,
      authMethod: 'firebase',
    };
    next();
  } catch (error) {
    console.error('Error verifying authentication token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
};
