import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useApolloClient, useQuery } from "@apollo/client";
import {
  SESSION_EXPIRED_EVENT,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from "../apollo/client";
import { ME_QUERY } from "../graphql/queries";

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = sessionStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    sessionStorage.removeItem(USER_STORAGE_KEY);
    return null;
  }
}

export function getDashboardPathForRole(role) {
  if (role === "ADMIN") {
    return "/admin/dashboard";
  }
  if (role === "END_USER") {
    return "/employee/dashboard";
  }
  return "/login";
}

export function AuthProvider({ children }) {
  const apolloClient = useApolloClient();
  const [token, setToken] = useState(() =>
    sessionStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState(() => readStoredUser());
  const [sessionNotice, setSessionNotice] = useState("");
  const [initializing, setInitializing] = useState(() =>
    Boolean(sessionStorage.getItem(TOKEN_STORAGE_KEY))
  );

  const clearSession = useCallback(
    (notice = "") => {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(USER_STORAGE_KEY);
      setToken(null);
      setUser(null);
      setSessionNotice(notice);
      setInitializing(false);
      apolloClient.clearStore().catch(() => {});
    },
    [apolloClient]
  );

  const { data, error, loading: meLoading } = useQuery(ME_QUERY, {
    skip: !token,
    fetchPolicy: "network-only",
  });

  useEffect(() => {
    const handleSessionExpired = () => {
      clearSession("Your session has expired. Please sign in again.");
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    };
  }, [clearSession]);

  useEffect(() => {
    if (!token) {
      setInitializing(false);
      return;
    }

    if (data?.me) {
      if (data.me.status !== "ACTIVE") {
        clearSession("Your account is inactive. Please contact an administrator.");
        return;
      }

      setUser(data.me);
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.me));
      setInitializing(false);
    } else if (error) {
      const hasAuthError = error.graphQLErrors?.some((gqlErr) => {
        const code = gqlErr.extensions?.code;
        return code === "UNAUTHENTICATED" || code === "FORBIDDEN";
      });

      if (hasAuthError) {
        clearSession("Your session has expired or is invalid. Please sign in again.");
      } else {
        setInitializing(false);
      }
    }
  }, [token, data, error, clearSession]);

  const login = useCallback((authToken, authUser) => {
    if (!authToken || !authUser || authUser.status !== "ACTIVE") {
      return;
    }

    sessionStorage.setItem(TOKEN_STORAGE_KEY, authToken);
    sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(authUser));
    setToken(authToken);
    setUser(authUser);
    setSessionNotice("");
    setInitializing(false);
  }, []);

  const logout = useCallback(() => {
    clearSession("");
  }, [clearSession]);

  const updateUser = useCallback((nextUser) => {
    if (!nextUser) {
      return;
    }
    setUser((prev) => {
      const merged = { ...(prev || {}), ...nextUser };
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(merged));
      return merged;
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      role: user?.role || null,
      isAuthenticated: Boolean(token && user && user.status === "ACTIVE"),
      loading: initializing || (Boolean(token) && !user && meLoading),
      sessionNotice,
      clearSessionNotice: () => setSessionNotice(""),
      login,
      logout,
      updateUser,
    }),
    [user, token, initializing, meLoading, sessionNotice, login, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
