import { useTranslation } from "react-i18next";
import { ApiError, errorMessage } from "../api/client";
import { useCancelImport, useCommitImport, type ImportDetail } from "../api/imports";
import { Counter } from "./Counter";
import { formatDateOnly, formatDateTime } from "../format";
import { groupRejected, sampleAmount } from "./importFormat";
import styles from "./ImportScreen.module.css";

interface Props {
  detail: ImportDetail;
  onConfirmed: (result: ImportDetail) => void;
  onCancelled: () => void;
  onRestart: () => void;
}

const RESTART_CODES = ["IMPORT_EXPIRED", "IMPORT_NOT_PENDING"];

export function Counters({ counts }: { counts: ImportDetail["counts"] }) {
  const { t } = useTranslation();
  const entries = [
    ["importCountTotal", counts.totalRows],
    ["importCountAccepted", counts.accepted],
    ["importCountDuplicates", counts.duplicates],
    ["importCountRejected", counts.rejected],
  ] as const;
  return (
    <dl className={styles.counters}>
      {entries.map(([key, value]) => (
        <div key={key} className={styles.counter}>
          <dt>{t(key)}</dt>
          <dd>
            <Counter value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Sample({ rows }: { rows: NonNullable<ImportDetail["sample"]> }) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;
  return (
    <table className={styles.table}>
      <caption>{t("importSampleTitle")}</caption>
      <thead>
        <tr>
          <th scope="col">{t("importColumnDate")}</th>
          <th scope="col">{t("importColumnDescription")}</th>
          <th scope="col">{t("importColumnAmount")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const amount = sampleAmount(row);
          return (
            <tr key={index}>
              <td>{formatDateOnly(row.transactionDate)}</td>
              <td>{row.description}</td>
              <td>
                {amount.text}
                {amount.credit && <span className={styles.badge}>{t("dashboardCredit")}</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Rejected({ detail }: { detail: ImportDetail }) {
  const { t } = useTranslation();
  if (detail.rejectedRows.length === 0) return null;
  const shown = detail.rejectedRows.length;
  return (
    <section>
      <h3 className={styles.sectionTitle}>{t("importRejectedTitle")}</h3>
      <ul className={styles.list}>
        {groupRejected(detail.rejectedRows).map((group) => (
          <li key={group.reason}>
            <strong>{group.label}</strong>
            {": "}
            {t("importRejectedRows", { rows: group.rowNumbers.join(", ") })}
          </li>
        ))}
      </ul>
      {detail.counts.rejected > shown && (
        <p>{t("importRejectedTruncated", { shown, total: detail.counts.rejected })}</p>
      )}
    </section>
  );
}

export function PreviewStep({ detail, onConfirmed, onCancelled, onRestart }: Props) {
  const { t } = useTranslation();
  const commit = useCommitImport();
  const cancel = useCancelImport();
  const busy = commit.isPending || cancel.isPending;
  const failure = commit.error ?? cancel.error;
  const restartable = commit.error instanceof ApiError && RESTART_CODES.includes(commit.error.code);
  return (
    <section className={styles.card}>
      <h2 className={styles.sectionTitle}>{t("importPreviewTitle")}</h2>
      <Counters counts={detail.counts} />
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
      {detail.expiresAt && (
        <p>{t("importExpiresAt", { when: formatDateTime(detail.expiresAt) })}</p>
      )}
      {failure && (
        <p role="alert" className={styles.error}>
          {errorMessage(failure)}
        </p>
      )}
      <div className={styles.actions}>
        {restartable && (
          <button type="button" className={styles.primary} onClick={onRestart}>
            {t("importUploadAgain")}
          </button>
        )}
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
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
