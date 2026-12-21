import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ImportDetail } from "../api/imports";
import { dashboardMonthOf } from "../format";
import styles from "./ImportScreen.module.css";

interface Props {
  result: ImportDetail;
  onAnother: () => void;
}

export function ImportResult({ result, onAnother }: Props) {
  const { t } = useTranslation();
  return (
    <section className={styles.card}>
      <h2 className={styles.sectionTitle}>{t("importCompleted")}</h2>
      <p role="status">{t("importResultImported", { count: result.counts.imported })}</p>
      <p>{t("importResultDuplicates", { count: result.counts.duplicates })}</p>
      <div className={styles.actions}>
        <Link
          className={styles.primary}
          to={`/dashboard?month=${dashboardMonthOf(result.dateRange)}`}
        >
          {t("importToDashboard")}
        </Link>
        <button type="button" onClick={onAnother}>
          {t("importAnother")}
        </button>
      </div>
    </section>
  );
}
