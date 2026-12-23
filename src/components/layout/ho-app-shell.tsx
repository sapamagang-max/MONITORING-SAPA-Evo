"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppHeader, type AppActivePath } from "@/components/layout/app-header";
import { TempadLiveNotifier } from "@/components/layout/tempad-live-notifier";
import { PageLoader } from "@/components/ui/page-loader";
import {
  clearDeviceCacheByPrefix,
  readDeviceCache,
  writeDeviceCache,
} from "@/lib/device-cache";
import type { QuickPicProfile, SessionUser } from "@/types/database";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface CachedAuthPayload {
  user: SessionUser;
  profile: QuickPicProfile | null;
}

interface HoAuthContextValue {
  user: SessionUser | null;
  profile: QuickPicProfile | null;
  authStatus: AuthStatus;
  refreshAuth: () => Promise<SessionUser | null>;
  logout: () => Promise<void>;
}

const AUTH_CACHE_KEY = "ho:auth_me_v1";
const AUTH_CACHE_TTL_MS = 10 * 60 * 1000;

const HoAuthContext = createContext<HoAuthContextValue>({
  user: null,
  profile: null,
  authStatus: "loading",
  refreshAuth: async () => null,
  logout: async () => {},
});

export function useHoAuth() {
  return useContext(HoAuthContext);
}

function normalizePath(rawPath: string | null): string {
  if (!rawPath) return "/";
  const trimmed = rawPath.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

function toActivePath(path: string): AppActivePath {
  if (path.startsWith("/eksekutif")) return "/eksekutif";
  if (path.startsWith("/monitoring") || path.startsWith("/fokus")) return "/monitoring";
  if (path.startsWith("/pengajuan")) return "/pengajuan";
  if (path.startsWith("/laporan-toko")) return "/laporan-toko";
  if (path.startsWith("/upload")) return "/upload";
  if (path.startsWith("/analytics")) return "/analytics";
  if (path.startsWith("/profil")) return "/profil";
  if (path.startsWith("/admin")) return "/admin";
  return "/";
}

function getLoaderVariant(path: string): "home" | "monitoring" | "upload" | "profil" | "admin" {
  if (
    path.startsWith("/monitoring") ||
    path.startsWith("/pengajuan") ||
    path.startsWith("/laporan-toko")
  ) {
    return "monitoring";
  }
  if (path.startsWith("/upload")) return "upload";
  if (path.startsWith("/profil")) return "profil";
  if (path.startsWith("/admin")) return "admin";
  return "home";
}

export function HoAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const normalizedPath = normalizePath(pathname);
  const isLoginRoute = normalizedPath === "/login";
  const isAnalyticsRoute = normalizedPath.startsWith("/analytics");

  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<QuickPicProfile | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>("loading");
  const hydratedRef = useRef(false);

  const refreshAuth = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        clearDeviceCacheByPrefix("ho:");
        setUser(null);
        setProfile(null);
        setAuthStatus("unauthenticated");
        return null;
      }
      const data = await res.json();
      if (!data.ok || !data.user) {
        clearDeviceCacheByPrefix("ho:");
        setUser(null);
        setProfile(null);
        setAuthStatus("unauthenticated");
        return null;
      }
      const nextUser = data.user as SessionUser;
      const nextProfile = (data.profile ?? null) as QuickPicProfile | null;
      setUser(nextUser);
      setProfile(nextProfile);
      setAuthStatus("authenticated");
      writeDeviceCache<CachedAuthPayload>(AUTH_CACHE_KEY, {
        user: nextUser,
        profile: nextProfile,
      });
      return nextUser;
    } catch {
      // Pertahankan state cache jika hanya offline sebentar
      return null;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      clearDeviceCacheByPrefix("");
      setUser(null);
      setProfile(null);
      setAuthStatus("unauthenticated");
      router.replace("/login");
    }
  }, [router]);

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readDeviceCache<CachedAuthPayload>(
        AUTH_CACHE_KEY,
        AUTH_CACHE_TTL_MS
      );
      if (cached?.user) {
        setUser(cached.user);
        setProfile(cached.profile ?? null);
        setAuthStatus("authenticated");
      }
      void refreshAuth();
    });

    return () => {
      cancelled = true;
    };
  }, [refreshAuth]);

  useEffect(() => {
    if (authStatus === "unauthenticated" && !isLoginRoute) {
      const qs = searchParams.toString();
      const target = qs ? `${normalizedPath}?${qs}` : normalizedPath;
      router.replace(
        `/login?reason=auth_required&next=${encodeURIComponent(target)}`
      );
    } else if (authStatus === "authenticated" && isLoginRoute) {
      const nextParam = searchParams.get("next");
      const safeNext =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("/login")
          ? nextParam
          : "/";
      router.replace(safeNext);
    }
  }, [authStatus, isLoginRoute, normalizedPath, router, searchParams]);

  useEffect(() => {
    if (!user) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/events/stream");
      es.onopen = () => {
        window.dispatchEvent(new CustomEvent("sapa:sse-status", { detail: true }));
      };
      es.onerror = () => {
        window.dispatchEvent(new CustomEvent("sapa:sse-status", { detail: false }));
      };
      es.addEventListener("update", (ev) => {
        window.dispatchEvent(new CustomEvent("sapa:sse-status", { detail: true }));
        let parsed: Record<string, unknown> | undefined;
        try {
          parsed = JSON.parse((ev as MessageEvent<string>).data) as Record<
            string,
            unknown
          >;
        } catch {
          parsed = undefined;
        }
        window.dispatchEvent(
          new CustomEvent("sapa:sse-update", { detail: parsed })
        );
      });
    } catch {
      // Browser tidak mendukung EventSource
    }
    return () => {
      es?.close();
    };
  }, [user]);

  const contextValue = useMemo<HoAuthContextValue>(
    () => ({
      user,
      profile,
      authStatus,
      refreshAuth,
      logout,
    }),
    [user, profile, authStatus, refreshAuth, logout]
  );

  const activeAdminTab =
    normalizedPath === "/admin" ? (searchParams.get("tab") ?? "users") : undefined;

  if (isLoginRoute) {
    return (
      <HoAuthContext.Provider value={contextValue}>
        {children}
      </HoAuthContext.Provider>
    );
  }

  // Portal Executive BI ("Analytics & Laporan") menggunakan tema & topbar korporat tersendiri
  if (isAnalyticsRoute) {
    return (
      <HoAuthContext.Provider value={contextValue}>
        <div className="min-h-screen bg-[#F4F7FB]">
          {user ? children : <PageLoader variant="home" />}
        </div>
      </HoAuthContext.Provider>
    );
  }

  return (
    <HoAuthContext.Provider value={contextValue}>
      <div className="min-h-screen bg-[#FFFDF5]">
        {user ? (
          <>
            <AppHeader
              user={user}
              activePath={toActivePath(normalizedPath)}
              activeAdminTab={activeAdminTab}
              displayName={profile?.nama_panggilan || undefined}
              onLogout={logout}
            />
            {children}
            <TempadLiveNotifier />
          </>
        ) : (
          <PageLoader variant={getLoaderVariant(normalizedPath)} />
        )}
      </div>
    </HoAuthContext.Provider>
  );
}
