import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthForm } from "./auth/AuthForm";
import { SessionProvider, useSession } from "./session";

// Placeholder until S1-39 replaces it with the dashboard; it makes no API call.
function Dashboard() {
  const { t } = useTranslation();
  const { logout } = useSession();
  return (
    <main>
      <h1>{t("appName")}</h1>
      <p>{t("signedInMessage")}</p>
      <button type="button" onClick={() => void logout()}>
        {t("logoutButton")}
      </button>
    </main>
  );
}

function Protected({ children }: { children: ReactNode }) {
  return useSession().signedIn ? children : <Navigate to="/login" replace />;
}

function SignedOutOnly({ children }: { children: ReactNode }) {
  return useSession().signedIn ? <Navigate to="/dashboard" replace /> : children;
}

function Fallback() {
  return <Navigate to={useSession().signedIn ? "/dashboard" : "/login"} replace />;
}

export function AppRoutes() {
  useEffect(() => {
    document.documentElement.lang = "he";
    document.documentElement.dir = "rtl";
  }, []);
  return (
    <SessionProvider>
      <Routes>
        <Route
          path="/login"
          element={
            <SignedOutOnly>
              <AuthForm mode="login" />
            </SignedOutOnly>
          }
        />
        <Route
          path="/register"
          element={
            <SignedOutOnly>
              <AuthForm mode="register" />
            </SignedOutOnly>
          }
        />
        <Route
          path="/dashboard"
          element={
            <Protected>
              <Dashboard />
            </Protected>
          }
        />
        <Route path="*" element={<Fallback />} />
      </Routes>
    </SessionProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
