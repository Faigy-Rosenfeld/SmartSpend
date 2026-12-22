import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router-dom";
import { LogoIcon } from "../icons";
import { useSession } from "../session";
import styles from "./Shell.module.css";

interface Props {
  title: string;
  back?: { to: string; label: string };
  children: ReactNode;
}

export function Shell({ title, back, children }: Props) {
  const { t } = useTranslation();
  const { logout } = useSession();
  return (
    <main dir="rtl" className={styles.shell}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <span className={styles.brand}>
            <span className={styles.logo}>
              <LogoIcon />
            </span>
            <span className={styles.wordmark}>{t("appName")}</span>
          </span>
          <nav className={styles.topBarActions}>
            <NavLink to="/dashboard" className={styles.navLink}>
              {t("dashboardTitle")}
            </NavLink>
            <NavLink to="/import" end className={styles.navLink}>
              {t("importLink")}
            </NavLink>
            <NavLink to="/import/history" className={styles.navLink}>
              {t("historyButton")}
            </NavLink>
            <button type="button" onClick={() => void logout()}>
              {t("logoutButton")}
            </button>
          </nav>
        </div>
      </header>
      <div className={styles.page}>
        {back && <Link to={back.to}>{back.label}</Link>}
        <h1 className={styles.title}>{title}</h1>
        {children}
      </div>
    </main>
  );
}
