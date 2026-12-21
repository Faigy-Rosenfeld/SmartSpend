import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useImportDetail, type ImportDetail } from "../api/imports";
import { formatDateOnly, formatDateTime } from "../format";
import { Shell } from "../layout/Shell";
import { Counters, Rejected, Sample } from "./PreviewStep";
import styles from "./ImportScreen.module.css";

function Detail({ detail }: { detail: ImportDetail }) {
  const { t } = useTranslation();
  return (
    <section className={styles.card}>
      <p>
        <span className={styles.badge}>{t(`importStatus.${detail.status}`)}</span>
      </p>
      <p>{t("detailCreated", { date: formatDateTime(detail.createdAt) })}</p>
      <Counters counts={detail.counts} />
      {detail.status === "completed" && (
        <p>{t("importResultImported", { count: detail.counts.imported })}</p>
      )}
      <p>
        {detail.dateRange
          ? t("importDateRange", {
              from: formatDateOnly(detail.dateRange.from),
              to: formatDateOnly(detail.dateRange.to),
            })
          : t("importNoAccepted")}
      </p>
      <Sample rows={detail.sample ?? []} />
      <Rejected detail={detail} />
    </section>
  );
}

export function ImportDetailScreen() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const { data, error, isLoading } = useImportDetail(id);
  let body;
  if (error) {
    body = (
      <p role="alert" className={styles.error}>
        {errorMessage(error)}
      </p>
    );
  } else if (isLoading || !data) {
    body = <p role="status">{t("loading")}</p>;
  } else {
    body = <Detail detail={data} />;
  }
  return (
    <Shell title={t("detailTitle")} back={{ to: "/import/history", label: t("historyBack") }}>
      {body}
    </Shell>
  );
}
