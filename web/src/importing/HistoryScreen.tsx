import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useImportHistory, type ImportSummary } from "../api/imports";
import { formatDateOnly } from "../format";
import { Shell } from "../layout/Shell";
import { DateRangeText } from "./ImportFigures";
import shared from "../shared.module.css";
import styles from "./ImportScreen.module.css";

function Item({ item }: { item: ImportSummary }) {
  const { t } = useTranslation();
  const { counts, dateRange } = item;
  return (
    <li className={`${shared.card} ${styles.stack} ${styles.historyItem}`}>
      <strong>
        {t("historyItemTitle", { date: formatDateOnly(item.createdAt.slice(0, 10)) })}
      </strong>
      <span className={shared.badge}>{t(`importStatus.${item.status}`)}</span>
      <DateRangeText dateRange={dateRange} />
      <p>
        {t("historyItemCounts", {
          total: counts.totalRows,
          accepted: counts.accepted,
          rejected: counts.rejected,
          duplicates: counts.duplicates,
        })}
      </p>
      <Link to={`/import/history/${encodeURIComponent(item.id)}`}>{t("historyOpen")}</Link>
    </li>
  );
}

export function HistoryScreen() {
  const { t } = useTranslation();
  const { data, error, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } =
    useImportHistory();
  const items = data?.pages.flatMap((page) => page.items) ?? [];

  let body;
  if (error) {
    body = (
      <>
        <p role="alert" className={shared.error}>
          {errorMessage(error)}
        </p>
        <button type="button" onClick={() => void refetch()}>
          {t("retryButton")}
        </button>
      </>
    );
  } else if (isLoading) {
    body = <p role="status">{t("loading")}</p>;
  } else if (items.length === 0) {
    body = <p>{t("historyEmpty")}</p>;
  } else {
    body = (
      <>
        <ul className={styles.list}>
          {items.map((item) => (
            <Item key={item.id} item={item} />
          ))}
        </ul>
        {hasNextPage && (
          <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
            {t("historyLoadMore")}
          </button>
        )}
      </>
    );
  }

  return (
    <Shell title={t("historyTitle")} back={{ to: "/import", label: t("backButton") }}>
      {body}
    </Shell>
  );
}
