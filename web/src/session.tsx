import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, clearToken, hasToken, onSessionExpired, request, setToken } from "./api/client";

// The notice shown on the sign-in screen after the session ended (a key in the `he` file).
export type Notice = "sessionExpired" | "logoutServerFailed" | null;

interface Session {
  signedIn: boolean;
  notice: Notice;
  signIn: (token: string) => void;
  clearNotice: () => void;
  logout: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

// Only a flag lives in React state; the token itself stays in the client module (ADR-0027 §2).
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [signedIn, setSignedIn] = useState(hasToken);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    onSessionExpired(() => {
      queryClient.clear();
      setSignedIn(false);
      setNotice("sessionExpired");
    });
    return () => onSessionExpired(null);
  }, [queryClient]);

  const signIn = useCallback((token: string) => {
    setToken(token);
    setNotice(null);
    setSignedIn(true);
  }, []);

  const clearNotice = useCallback(() => setNotice(null), []);

  // The device is always signed out; the notice only tells that the server call failed (AC-A10).
  const logout = useCallback(async () => {
    let serverFailed = false;
    try {
      await request("POST", "/auth/logout");
    } catch (error) {
      serverFailed = !(error instanceof ApiError && error.status === 401);
    }
    clearToken();
    queryClient.clear();
    setSignedIn(false);
    setNotice(serverFailed ? "logoutServerFailed" : null);
  }, [queryClient]);

  const value = useMemo(
    () => ({ signedIn, notice, signIn, clearNotice, logout }),
    [signedIn, notice, signIn, clearNotice, logout],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (session === null) throw new Error("SessionProvider is missing");
  return session;
}
