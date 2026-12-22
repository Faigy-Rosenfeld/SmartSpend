import { useTranslation } from "react-i18next";
import type { ImportDetail } from "../api/imports";
import { formatDateOnly } from "../format";
import { Counter } from "./Counter";
import { groupRejected, sampleAmount } from "./importFormat";
import shared from "../shared.module.css";
import styles from "./ImportScreen.module.css";

function Counters({ counts }: { counts: ImportDetail["counts"] }) {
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

function Sample({ rows }: { rows: NonNullable<ImportDetail["sample"]> }) {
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
                {amount.credit && <span className={shared.badge}>{t("dashboardCredit")}</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Rejected({ detail }: { detail: ImportDetail }) {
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

export function DateRangeText({ dateRange }: { dateRange: ImportDetail["dateRange"] }) {
  const { t } = useTranslation();
  return (
    <p>
      {dateRange
        ? t("importDateRange", {
            from: formatDateOnly(dateRange.from),
            to: formatDateOnly(dateRange.to),
          })
        : t("importNoAccepted")}
    </p>
  );
}

export function ImportFigures({ detail }: { detail: ImportDetail }) {
  return (
    <>
      <Counters counts={detail.counts} />
      <DateRangeText dateRange={detail.dateRange} />
      <Sample rows={detail.sample ?? []} />
      <Rejected detail={detail} />
    </>
  );
}
