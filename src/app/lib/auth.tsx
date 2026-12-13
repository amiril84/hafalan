import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "./api";
import { player } from "./player";
import { clearPrivateCache } from "./pwa";

export interface Me {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  followsMaster: boolean;
  pendingRequests: number;
}

interface AuthState {
  me: Me | null;
  loading: boolean;
  /** true setelah user menekan Keluar (bukan sesi kedaluwarsa). */
  loggedOut: boolean;
  refresh: () => Promise<Me | null>;
  setMe: (me: Me | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggedOut, setLoggedOut] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const m = await api<Me>("/me");
      setMe(m);
      setLoggedOut(false);
      return m;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setMe(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      player.stop();
      await clearPrivateCache();
      setLoggedOut(true);
      setMe(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ me, loading, loggedOut, refresh, setMe, logout }), [me, loading, loggedOut, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus di dalam AuthProvider");
  return ctx;
}
