import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { errorMessage } from "../api/client";
import { formatMonth } from "../format";
import { useSession } from "../session";
import { CategoryChart } from "./CategoryChart";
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
          <span className={styles.badge}>{credit}</span>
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

function Section({ title, rows, credit }: { title: string; rows: CategoryRow[]; credit: string }) {
  if (rows.length === 0) return null;
  return (
    <section className={styles.card}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <ul className={styles.rows}>
        {rows.map((row, index) => (
          <li key={`${row.categoryId}-${index}`} className={styles.row}>
            <span>{row.label}</span>
            <Separator />
            <span className={styles.rowAmount}>
              <Amount amount={row.amount} credit={credit} />
            </span>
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
        <p className={styles.total}>
          <span className={styles.totalLabel}>{t("dashboardTotalIncome")}</span>
          <Separator />
          <span className={styles.totalAmount}>{figures.totalIncome}</span>
        </p>
        <p className={styles.total}>
          <span className={styles.totalLabel}>{t("dashboardTotalExpenses")}</span>
          <Separator />
          <span className={styles.totalAmount}>
            <Amount amount={figures.totalExpenses} credit={credit} />
          </span>
        </p>
        <p className={styles.total}>
          <span className={styles.totalLabel}>{t("dashboardNetCashFlow")}</span>
          <Separator />
          <span className={styles.totalAmount}>{figures.netCashFlow}</span>
        </p>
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
        <div className={styles.stateCard}>
          <p role="alert" className={styles.error}>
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
        <div className={styles.stateCard}>
          <p role="status">{t("loading")}</p>
        </div>
      </>
    );
  } else if (data.figures.isEmpty) {
    content = (
      <>
        {header(data.figures.month, false)}
        <div className={styles.stateCard}>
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

  return (
    <main dir="rtl" className={styles.shell}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <span className={styles.wordmark}>{t("appName")}</span>
          <div className={styles.topBarActions}>
            <Link to="/import">{t("importLink")}</Link>
            <button type="button" onClick={() => void logout()}>
              {t("logoutButton")}
            </button>
          </div>
        </div>
      </header>
      <div className={styles.page}>
        <h1 className={styles.title}>{t("dashboardTitle")}</h1>
        {content}
      </div>
    </main>
  );
}
