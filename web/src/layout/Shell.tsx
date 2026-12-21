import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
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
          <span className={styles.wordmark}>{t("appName")}</span>
          <div className={styles.topBarActions}>
            <Link to="/import/history">{t("historyButton")}</Link>
            <Link to="/import">{t("importLink")}</Link>
            <button type="button" onClick={() => void logout()}>
              {t("logoutButton")}
            </button>
          </div>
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
