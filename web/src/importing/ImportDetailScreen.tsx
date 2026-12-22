import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useImportDetail, type ImportDetail } from "../api/imports";
import { formatDateTime } from "../format";
import { Shell } from "../layout/Shell";
import { ImportFigures } from "./ImportFigures";
import shared from "../shared.module.css";
import styles from "./ImportScreen.module.css";

function Detail({ detail }: { detail: ImportDetail }) {
  const { t } = useTranslation();
  return (
    <section className={`${shared.card} ${styles.stack}`}>
      <p>
        <span className={shared.badge}>{t(`importStatus.${detail.status}`)}</span>
      </p>
      <p>{t("detailCreated", { date: formatDateTime(detail.createdAt) })}</p>
      <ImportFigures detail={detail} />
      {detail.status === "completed" && (
        <p>{t("importResultImported", { count: detail.counts.imported })}</p>
      )}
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
      <p role="alert" className={shared.error}>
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
