import { useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthForm } from "./auth/AuthForm";
import { DashboardScreen } from "./dashboard/DashboardScreen";
import { HistoryScreen } from "./importing/HistoryScreen";
import { ImportDetailScreen } from "./importing/ImportDetailScreen";
import { ImportScreen } from "./importing/ImportScreen";
import { SessionProvider, useSession } from "./session";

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
              <DashboardScreen />
            </Protected>
          }
        />
        <Route
          path="/import"
          element={
            <Protected>
              <ImportScreen />
            </Protected>
          }
        />
        <Route
          path="/import/history"
          element={
            <Protected>
              <HistoryScreen />
            </Protected>
          }
        />
        <Route
          path="/import/history/:id"
          element={
            <Protected>
              <ImportDetailScreen />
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
