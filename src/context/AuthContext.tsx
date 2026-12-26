import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { auth, googleAuthProvider } from '../lib/firebase';
import { supabase } from '../supabaseClient';
import { apiRequest, getOtpSessionToken, setOtpSessionToken } from '../lib/api';
import type {
  CustomerAddress,
  OwnTechnicianProfile,
  UserProfile,
} from '../types/marketplace';

export interface AccountBundleResponse {
  profile: UserProfile | null;
  addresses: CustomerAddress[];
  technicianProfile: OwnTechnicianProfile | null;
  savedTechnicianIds: string[];
}

interface AuthContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  firebaseEmail: string | null;
  firebaseDisplayName: string | null;
  profile: UserProfile | null;
  addresses: CustomerAddress[];
  defaultAddress: CustomerAddress | null;
  technicianProfile: OwnTechnicianProfile | null;
  savedTechnicianIds: string[];
  guestLocation: {
    locality: string;
    city: string;
    pincode: string;
    latitude: number;
    longitude: number;
  } | null;
  setGuestLocation: (loc: {
    locality: string;
    city: string;
    pincode: string;
    latitude: number;
    longitude: number;
  } | null) => void;
  signInWithGoogle: () => Promise<AccountBundleResponse>;
  syncSupabaseAccount: (
    supaUser?: SupabaseUser | null,
    preferredRole?: 'customer' | 'technician'
  ) => Promise<AccountBundleResponse | null>;
  applyOtpLoginBundle: (
    sessionToken: string,
    bundle: AccountBundleResponse
  ) => void;
  refreshAccount: () => Promise<AccountBundleResponse | null>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function buildFallbackSupabaseProfile(supaUser: SupabaseUser): UserProfile {
  return {
    id: supaUser.id,
    fullName:
      supaUser.user_metadata?.full_name ||
      supaUser.email?.split('@')[0] ||
      (supaUser.phone ? `User ${supaUser.phone.slice(-4)}` : 'User'),
    phone: supaUser.phone || supaUser.user_metadata?.phone || '',
    email: supaUser.email || null,
    gender: null,
    role:
      supaUser.user_metadata?.role === 'technician'
        ? 'technician'
        : 'customer',
    isDemo: false,
    createdAt: supaUser.created_at,
    updatedAt: supaUser.updated_at || supaUser.created_at,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [hasFirebaseUser, setHasFirebaseUser] = useState(false);
  const [hasSupabaseUser, setHasSupabaseUser] = useState(false);
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [firebaseDisplayName, setFirebaseDisplayName] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [technicianProfile, setTechnicianProfile] =
    useState<OwnTechnicianProfile | null>(null);
  const [savedTechnicianIds, setSavedTechnicianIds] = useState<string[]>([]);
  const [guestLocation, setGuestLocation] = useState<{
    locality: string;
    city: string;
    pincode: string;
    latitude: number;
    longitude: number;
  } | null>(null);

  const inFlightSyncRef = useRef<Map<string, Promise<AccountBundleResponse | null>>>(
    new Map()
  );

  const applyBundle = useCallback((bundle: AccountBundleResponse) => {
    setProfile(bundle.profile);
    setAddresses(bundle.addresses || []);
    setTechnicianProfile(bundle.technicianProfile || null);
    setSavedTechnicianIds(bundle.savedTechnicianIds || []);
  }, []);

  const refreshAccount = useCallback(async () => {
    try {
      const bundle = await apiRequest<AccountBundleResponse>('/api/me');
      applyBundle(bundle);
      return bundle;
    } catch {
      return null;
    }
  }, [applyBundle]);

  const syncSupabaseAccount = useCallback(
    async (
      passedUser?: SupabaseUser | null,
      preferredRole?: 'customer' | 'technician'
    ): Promise<AccountBundleResponse | null> => {
      const supaUser =
        passedUser || (await supabase.auth.getUser()).data?.user || null;
      if (!supaUser) return null;

      const syncKey = `${supaUser.id}:${preferredRole || ''}`;
      const activePromise = inFlightSyncRef.current.get(syncKey);
      if (activePromise) {
        return activePromise;
      }

      const promise = (async (): Promise<AccountBundleResponse | null> => {
        try {
          setHasSupabaseUser(true);
          const existing = await apiRequest<AccountBundleResponse>('/api/me');
          if (existing?.profile) {
            applyBundle(existing);
            return existing;
          }

        const requestedRole =
          preferredRole ||
          (supaUser.user_metadata?.role === 'technician'
            ? 'technician'
            : 'customer');
        const fullName =
          supaUser.user_metadata?.full_name ||
          supaUser.email?.split('@')[0] ||
          (supaUser.phone ? `User ${supaUser.phone.slice(-4)}` : 'FIXONIX User');
        const rawPhone =
          supaUser.phone || supaUser.user_metadata?.phone || undefined;

        const synced = await apiRequest<AccountBundleResponse>('/api/me/sync', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            phone: rawPhone,
            email: supaUser.email || undefined,
            requestedRole,
          }),
        });
        applyBundle(synced);
        return synced;
        } catch (err: any) {
          const isInvalidSession =
            err?.status === 401 &&
            (err?.data?.code === 'SUPABASE_TOKEN_INVALID' ||
              err?.data?.code === 'SUPABASE_TOKEN_EXPIRED');
          if (isInvalidSession) {
            await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
            setHasSupabaseUser(false);
            setProfile(null);
            setAddresses([]);
            setTechnicianProfile(null);
            setSavedTechnicianIds([]);
            return null;
          }
          setProfile((prev) => prev || buildFallbackSupabaseProfile(supaUser));
          return null;
        } finally {
          inFlightSyncRef.current.delete(syncKey);
        }
      })();

      inFlightSyncRef.current.set(syncKey, promise);
      return promise;
    },
    [applyBundle]
  );

  useEffect(() => {
    let active = true;

    const handleSessionExpired = () => {
      if (!active) return;
      supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      setHasSupabaseUser(false);
      if (!auth.currentUser && !getOtpSessionToken()) {
        setProfile(null);
        setAddresses([]);
        setTechnicianProfile(null);
        setSavedTechnicianIds([]);
      }
    };
    window.addEventListener('fixonix:session-expired', handleSessionExpired);

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const supaUser = data?.session?.user;
      if (supaUser) {
        setHasSupabaseUser(true);
        await syncSupabaseAccount(supaUser);
      }
    });

    const { data: supaListener } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        if (!active) return;
        const supaUser = session?.user;
        if (supaUser) {
          setHasSupabaseUser(true);
          await syncSupabaseAccount(supaUser);
        } else {
          setHasSupabaseUser(false);
          if (!auth.currentUser && !getOtpSessionToken()) {
            setProfile(null);
            setAddresses([]);
            setTechnicianProfile(null);
            setSavedTechnicianIds([]);
          }
        }
      }
    );

    const unsubscribeFirebase = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (user) {
        setHasFirebaseUser(true);
        setFirebaseEmail(user.email);
        setFirebaseDisplayName(user.displayName);
        try {
          const bundle = await apiRequest<AccountBundleResponse>('/api/me');
          applyBundle(bundle);
        } catch {
          // User authenticated with Firebase, awaiting profile registration sync
        }
      } else if (!getOtpSessionToken()) {
        setHasFirebaseUser(false);
        setFirebaseEmail(null);
        setFirebaseDisplayName(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      window.removeEventListener('fixonix:session-expired', handleSessionExpired);
      supaListener.subscription.unsubscribe();
      unsubscribeFirebase();
    };
  }, [applyBundle, syncSupabaseAccount]);

  const signInWithGoogle = async (): Promise<AccountBundleResponse> => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    setHasFirebaseUser(true);
    setFirebaseEmail(cred.user.email);
    setFirebaseDisplayName(cred.user.displayName);
    const bundle = await apiRequest<AccountBundleResponse>('/api/me');
    applyBundle(bundle);
    return bundle;
  };

  const applyOtpLoginBundle = (
    sessionToken: string,
    bundle: AccountBundleResponse
  ) => {
    setOtpSessionToken(sessionToken);
    applyBundle(bundle);
  };

  const logout = async () => {
    setOtpSessionToken(null);
    await supabase.auth.signOut().catch(() => {});
    if (auth.currentUser) {
      await signOut(auth);
    }
    setHasSupabaseUser(false);
    setHasFirebaseUser(false);
    setFirebaseEmail(null);
    setFirebaseDisplayName(null);
    setProfile(null);
    setAddresses([]);
    setTechnicianProfile(null);
    setSavedTechnicianIds([]);
  };

  const deleteAccount = async () => {
    await apiRequest<{ deleted: boolean }>('/api/me', {
      method: 'DELETE',
    });
    await logout();
  };

  const defaultAddress =
    addresses.find((a) => a.isDefault) || addresses[0] || null;

  const isAuthenticated = Boolean(
    profile || hasSupabaseUser || hasFirebaseUser || getOtpSessionToken()
  );

  return (
    <AuthContext.Provider
      value={{
        loading,
        isAuthenticated,
        firebaseEmail,
        firebaseDisplayName,
        profile,
        addresses,
        defaultAddress,
        technicianProfile,
        savedTechnicianIds,
        guestLocation,
        setGuestLocation,
        signInWithGoogle,
        syncSupabaseAccount,
        applyOtpLoginBundle,
        refreshAccount,
        logout,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
