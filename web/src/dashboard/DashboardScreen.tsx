import { useTranslation } from "react-i18next";
import { errorMessage } from "../api/client";
import { formatMonth } from "../format";
import { useSession } from "../session";
import { CategoryChart } from "./CategoryChart";
import styles from "./DashboardScreen.module.css";
import type { AmountText, CategoryRow, MonthFigures } from "./figures";
import { useMonthNavigation, type MonthNav } from "./useMonthNavigation";

const PREVIOUS_ARROW = "→";
const NEXT_ARROW = "←";

function display(amount: AmountText, credit: string): string {
  return amount.credit ? `${amount.text} ${credit}` : amount.text;
}

interface HeaderProps {
  month: string;
  nav: MonthNav | null;
  disabled: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

function MonthHeader({ month, nav, disabled, onPrevious, onNext }: HeaderProps) {
  const { t } = useTranslation();
  return (
    <div className={styles.monthHeader}>
      <button
        type="button"
        aria-label={t("dashboardPreviousMonth")}
        disabled={disabled || !nav?.canPrevious}
        onClick={onPrevious}
      >
        {PREVIOUS_ARROW}
      </button>
      <h2>{formatMonth(month)}</h2>
      <button
        type="button"
        aria-label={t("dashboardNextMonth")}
        disabled={disabled || !nav?.canNext}
        onClick={onNext}
      >
        {NEXT_ARROW}
      </button>
    </div>
  );
}

function Section({ title, rows, credit }: { title: string; rows: CategoryRow[]; credit: string }) {
  if (rows.length === 0) return null;
  return (
    <section className={styles.section}>
      <h3>{title}</h3>
      <ul>
        {rows.map((row, index) => (
          <li
            key={`${row.categoryId}-${index}`}
          >{`${row.label}: ${display(row.amount, credit)}`}</li>
        ))}
      </ul>
    </section>
  );
}

function Body({ figures }: { figures: MonthFigures }) {
  const { t } = useTranslation();
  const credit = t("dashboardCredit");
  return (
    <>
      <div className={styles.totals}>
        <p className={styles.total}>{`${t("dashboardTotalIncome")}: ${figures.totalIncome}`}</p>
        <p className={styles.total}>
          {`${t("dashboardTotalExpenses")}: ${display(figures.totalExpenses, credit)}`}
        </p>
        <p className={styles.total}>{`${t("dashboardNetCashFlow")}: ${figures.netCashFlow}`}</p>
      </div>
      <CategoryChart rows={figures.spending} />
      <Section title={t("dashboardSpendingTitle")} rows={figures.spending} credit={credit} />
      <Section title={t("dashboardIncomeTitle")} rows={figures.income} credit={credit} />
    </>
  );
}

export function DashboardScreen() {
  const { t } = useTranslation();
  const { logout } = useSession();
  const { query, nav, shownMonth, previous, next } = useMonthNavigation();
  const { data, error, isLoading, refetch } = query;
  const header = (month: string | null, disabled: boolean) =>
    month === null ? null : (
      <MonthHeader
        month={month}
        nav={nav}
        disabled={disabled}
        onPrevious={previous}
        onNext={next}
      />
    );

  let content;
  if (error !== null) {
    content = (
      <>
        {header(nav?.month ?? null, false)}
        <p role="alert" className={styles.error}>
          {errorMessage(error)}
        </p>
        <button type="button" onClick={() => void refetch()}>
          {t("retryButton")}
        </button>
      </>
    );
  } else if (isLoading || !data) {
    content = (
      <>
        {header(shownMonth, true)}
        <p role="status">{t("loading")}</p>
      </>
    );
  } else if (data.figures.isEmpty) {
    content = (
      <>
        {header(data.figures.month, false)}
        <p>{t("dashboardEmpty")}</p>
      </>
    );
  } else {
    content = (
      <>
        {header(data.figures.month, false)}
        <Body figures={data.figures} />
      </>
    );
  }

  return (
    <main dir="rtl" className={styles.page}>
      <div className={styles.top}>
        <h1>{t("dashboardTitle")}</h1>
        <button type="button" onClick={() => void logout()}>
          {t("logoutButton")}
        </button>
      </div>
      {content}
    </main>
  );
}
