import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

import { fetchMe, login } from "@/api/auth";
import { ApiError } from "@/api/client";
import {
  deleteStoredToken,
  getStoredToken,
  setStoredToken,
} from "@/auth/storage";
import type { AuthUser, LoginInput } from "@/types/auth";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  token: string | null;
  /** Pesan informatif bila pemulihan sesi gagal karena jaringan. */
  sessionNotice: string | null;
  signIn: (input: LoginInput) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<AuthUser | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Ref menjaga token terbaru tetap tersedia untuk callback yang stabil.
  const tokenRef = useRef<string | null>(null);

  const applySession = useCallback((nextToken: string, nextUser: AuthUser) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    setUser(nextUser);
    setStatus("authenticated");
    setSessionNotice(null);
  }, []);

  const clearSession = useCallback(async () => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setStatus("unauthenticated");
    setSessionNotice(null);

    try {
      await deleteStoredToken();
    } catch {
      // Gagal menghapus token lokal tidak boleh menghalangi logout.
    }
  }, []);

  // Pulihkan sesi tersimpan sekali saat aplikasi dibuka.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      let storedToken: string | null = null;

      try {
        storedToken = await getStoredToken();
      } catch {
        storedToken = null;
      }

      if (cancelled) {
        return;
      }

      if (!storedToken) {
        setStatus("unauthenticated");
        return;
      }

      try {
        const profile = await fetchMe(storedToken);

        if (!cancelled) {
          applySession(storedToken, profile);
        }
      } catch (error) {
        if (cancelled) {
          return;
        }

        const invalidSession =
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403);

        if (invalidSession) {
          try {
            await deleteStoredToken();
          } catch {
            // Abaikan kegagalan pembersihan token.
          }
        } else if (error instanceof ApiError) {
          setSessionNotice(
            "Sesi tersimpan belum dapat diverifikasi karena koneksi ke server gagal. Silakan login kembali.",
          );
        }

        tokenRef.current = null;
        setToken(null);
        setUser(null);
        setStatus("unauthenticated");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const signIn = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      const result = await login(input);

      try {
        await setStoredToken(result.token);
      } catch {
        throw new ApiError(
          0,
          "STORAGE_ERROR",
          "Sesi tidak dapat disimpan di perangkat. Silakan coba lagi.",
        );
      }

      applySession(result.token, result.user);
      return result.user;
    },
    [applySession],
  );

  const signOut = useCallback(async (): Promise<void> => {
    await clearSession();
  }, [clearSession]);

  const refreshProfile = useCallback(async (): Promise<AuthUser | null> => {
    const currentToken = tokenRef.current;

    if (!currentToken) {
      return null;
    }

    try {
      const profile = await fetchMe(currentToken);

      if (tokenRef.current === currentToken) {
        setUser(profile);
      }

      return profile;
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        await clearSession();
      }

      throw error;
    }
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      token,
      sessionNotice,
      signIn,
      signOut,
      refreshProfile,
    }),
    [status, user, token, sessionNotice, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error("useAuth harus dipakai di dalam <AuthProvider />.");
  }

  return value;
}
