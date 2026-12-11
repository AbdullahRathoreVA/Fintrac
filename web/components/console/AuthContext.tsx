"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, clearSession, getStoredUser, getToken, storeUser } from "@/lib/api";
import type { User } from "@/lib/types";

interface AuthState {
  user: User | null;
  ready: boolean;
  signOut: () => void;
}

const AuthCtx = createContext<AuthState>({ user: null, ready: false, signOut: () => {} });

export function useAuth() {
  return useContext(AuthCtx);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      const here = window.location.pathname + window.location.search;
      router.replace(`/login?next=${encodeURIComponent(here)}`);
      return;
    }
    setUser(getStoredUser());
    setReady(true);
    const ctrl = new AbortController();
    api<User>("/auth/me", { signal: ctrl.signal })
      .then((u) => {
        setUser(u);
        storeUser(u);
      })
      .catch(() => {
        /* 401 is handled by api(); a network error keeps the cached user. */
      });
    return () => ctrl.abort();
  }, [router]);

  const signOut = useCallback(() => {
    clearSession();
    router.replace("/login");
  }, [router]);

  const value = useMemo(() => ({ user, ready, signOut }), [user, ready, signOut]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
