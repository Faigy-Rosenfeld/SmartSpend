import { useTranslation } from "react-i18next";
import { ApiError, errorMessage } from "../api/client";
import { useCancelImport, useCommitImport, type ImportDetail } from "../api/imports";
import { formatDateTime } from "../format";
import { ImportFigures } from "./ImportFigures";
import shared from "../shared.module.css";
import styles from "./ImportScreen.module.css";

interface Props {
  detail: ImportDetail;
  onConfirmed: (result: ImportDetail) => void;
  onCancelled: () => void;
  onRestart: () => void;
}

const RESTART_CODES = ["IMPORT_EXPIRED", "IMPORT_NOT_PENDING"];

export function PreviewStep({ detail, onConfirmed, onCancelled, onRestart }: Props) {
  const { t } = useTranslation();
  const commit = useCommitImport();
  const cancel = useCancelImport();
  const busy = commit.isPending || cancel.isPending;
  const failure = commit.error ?? cancel.error;
  const restartable = commit.error instanceof ApiError && RESTART_CODES.includes(commit.error.code);
  return (
    <section className={`${shared.card} ${styles.stack}`}>
      <h2 className={styles.sectionTitle}>{t("importPreviewTitle")}</h2>
      <ImportFigures detail={detail} />
      {detail.expiresAt && (
        <p>{t("importExpiresAt", { when: formatDateTime(detail.expiresAt) })}</p>
      )}
      {failure && (
        <p role="alert" className={shared.error}>
          {errorMessage(failure)}
        </p>
      )}
      <div className={styles.actions}>
        {restartable && (
          <button type="button" className={shared.primary} onClick={onRestart}>
            {t("importUploadAgain")}
          </button>
        )}
        <button
          type="button"
          className={shared.primary}
          disabled={busy || restartable}
          onClick={() => commit.mutate(detail.id, { onSuccess: onConfirmed })}
        >
          {t("importConfirm")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => cancel.mutate(detail.id, { onSuccess: onCancelled })}
        >
          {t("importCancel")}
        </button>
      </div>
    </section>
  );
}
