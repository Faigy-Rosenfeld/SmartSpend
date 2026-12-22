import { useTranslation } from "react-i18next";
import { errorMessage } from "../api/client";
import { formatMonth } from "../format";
import { IncomeIcon, NetIcon } from "../icons";
import { Shell } from "../layout/Shell";
import shared from "../shared.module.css";
import { CategoryChart } from "./CategoryChart";
import { barPercent } from "./chartData";
import styles from "./DashboardScreen.module.css";
import type { AmountText, CategoryRow, MonthFigures } from "./figures";
import { useMonthNavigation, type MonthNav } from "./useMonthNavigation";

const PREVIOUS_ARROW = "→";
const NEXT_ARROW = "←";

// The amount, then a space and the credit badge when it is a credit (Spec 04 AC-04.20 / 04.21).
function Amount({ amount, credit }: { amount: AmountText; credit: string }) {
  return (
    <>
      {amount.text}
      {amount.credit && (
        <>
          {" "}
          <span className={shared.badge}>{credit}</span>
        </>
      )}
    </>
  );
}

// "label: amount" stays the text of the element; the ": " is only hidden from the eye.
function Separator() {
  return <span className={styles.visuallyHidden}>{": "}</span>;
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
        className={styles.arrow}
        aria-label={t("dashboardPreviousMonth")}
        disabled={disabled || !nav?.canPrevious}
        onClick={onPrevious}
      >
        {PREVIOUS_ARROW}
      </button>
      <h2>{formatMonth(month)}</h2>
      <button
        type="button"
        className={styles.arrow}
        aria-label={t("dashboardNextMonth")}
        disabled={disabled || !nav?.canNext}
        onClick={onNext}
      >
        {NEXT_ARROW}
      </button>
    </div>
  );
}

// Decorative: the amount is already in the text. The fill starts at the inline start (right in RTL).
function PillBar({ percent }: { percent: number }) {
  return (
    <svg className={styles.pill} aria-hidden="true" focusable="false">
      <rect className={styles.pillTrack} width="100%" height="100%" rx="4" />
      <rect
        className={styles.pillFill}
        x={`${100 - percent}%`}
        width={`${percent}%`}
        height="100%"
        rx="4"
      />
    </svg>
  );
}

interface SectionProps {
  title: string;
  rows: CategoryRow[];
  credit: string;
  bars?: boolean;
}

// With bars, each row gets a slim pill bar proportional to its amount relative to the largest one.
function Section({ title, rows, credit, bars = false }: SectionProps) {
  if (rows.length === 0) return null;
  const largest = Math.max(...rows.map((row) => Math.abs(row.amountMinor)));
  return (
    <section className={shared.card}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <ul className={styles.rows}>
        {rows.map((row, index) => (
          <li key={`${row.categoryId}-${index}`} className={styles.row}>
            <span>{row.label}</span>
            <Separator />
            <span className={styles.rowAmount}>
              <Amount amount={row.amount} credit={credit} />
            </span>
            {bars && <PillBar percent={barPercent(row.amountMinor, largest)} />}
          </li>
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
        <div className={`${styles.total} ${styles.mainTotal}`}>
          <p className={styles.netInner}>
            <span className={styles.totalLabel}>{t("dashboardTotalExpenses")}</span>
            <Separator />
            <span className={styles.totalAmount}>
              <Amount amount={figures.totalExpenses} credit={credit} />
            </span>
          </p>
          <span className={styles.totalHint}>{t("dashboardTotalExpensesHint")}</span>
        </div>
        <p className={`${shared.card} ${styles.total}`}>
          <span className={styles.totalLabel}>
            <span className={styles.icon} aria-hidden="true">
              <IncomeIcon />
            </span>
            {t("dashboardTotalIncome")}
          </span>
          <Separator />
          <span className={styles.totalAmount}>{figures.totalIncome}</span>
        </p>
        <div className={`${shared.card} ${styles.total} ${styles.netTotal}`}>
          <p className={styles.netInner}>
            <span className={styles.totalLabel}>
              <span className={styles.icon} aria-hidden="true">
                <NetIcon />
              </span>
              {t("dashboardNetCashFlow")}
            </span>
            <Separator />
            <span className={styles.totalAmount}>{figures.netCashFlow}</span>
          </p>
          <span className={styles.totalHint}>{t("dashboardNetCashFlowHint")}</span>
        </div>
      </div>
      <CategoryChart rows={figures.spending} />
      <div className={styles.sections}>
        <Section title={t("dashboardSpendingTitle")} rows={figures.spending} credit={credit} />
        <Section title={t("dashboardIncomeTitle")} rows={figures.income} credit={credit} bars />
      </div>
    </>
  );
}

export function DashboardScreen() {
  const { t } = useTranslation();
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
        <div className={`${shared.card} ${styles.stateCard}`}>
          <p role="alert" className={shared.error}>
            {errorMessage(error)}
          </p>
          <button type="button" onClick={() => void refetch()}>
            {t("retryButton")}
          </button>
        </div>
      </>
    );
  } else if (isLoading || !data) {
    content = (
      <>
        {header(shownMonth, true)}
        <div className={`${shared.card} ${styles.stateCard}`}>
          <p role="status">{t("loading")}</p>
        </div>
      </>
    );
  } else if (data.figures.isEmpty) {
    content = (
      <>
        {header(data.figures.month, false)}
        <div className={`${shared.card} ${styles.stateCard}`}>
          <p>{t("dashboardEmpty")}</p>
        </div>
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

  return <Shell title={t("dashboardTitle")}>{content}</Shell>;
}
