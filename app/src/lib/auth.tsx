import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, saveSession, clearSession, restoreSession, setSignedOutHandler, getRefreshToken } from './api';

export type Me = {
  user: {
    id: string; name: string; email: string | null; phone: string | null; role: 'user' | 'admin'; lang: 'ar' | 'en';
    kycStatus: 'none' | 'pending' | 'verified' | 'rejected'; kycNote?: string | null; mfaEnabled: boolean; points: number; credit: number; payoutMethod: string | null;
    aiConsent: boolean; verified: boolean; memberSince: string; bio?: string | null; hasPassword: boolean;
  };
  badges: string[];
  asHost: { avg: number; count: number };
  asGuest: { avg: number; count: number };
  unread: number;
};

type Ctx = {
  me: Me | null; loading: boolean;
  signIn: (s: { accessToken: string; refreshToken: string }) => Promise<void>;
  signOut: (all?: boolean) => Promise<void>;
  reload: () => Promise<void>;
};

const AuthCtx = createContext<Ctx>({ me: null, loading: true, signIn: async () => {}, signOut: async () => {}, reload: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try { setMe(await api<Me>('/v1/users/me')); } catch { setMe(null); }
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => setMe(null));
    restoreSession().then((ok) => (ok ? reload() : undefined)).finally(() => setLoading(false));
  }, [reload]);

  const signIn = useCallback(async (s: { accessToken: string; refreshToken: string }) => {
    await saveSession(s);
    await reload();
  }, [reload]);

  const signOut = useCallback(async (all = false) => {
    try { await api('/v1/auth/logout', { body: { refreshToken: await getRefreshToken(), all } }); } catch { /* offline: still clear locally */ }
    await clearSession();
    setMe(null);
  }, []);

  return <AuthCtx.Provider value={{ me, loading, signIn, signOut, reload }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
