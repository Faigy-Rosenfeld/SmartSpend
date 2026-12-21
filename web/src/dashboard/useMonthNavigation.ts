import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMonthFigures } from "../api/dashboard";
import { currentMonth, pastOrCurrentMonth, shiftMonth } from "../format";

export interface MonthNav {
  month: string;
  canPrevious: boolean;
  canNext: boolean;
}

export function useMonthNavigation() {
  const [params] = useSearchParams();
  const [initial] = useState(() => pastOrCurrentMonth(params.get("month")));
  const [requested, setRequested] = useState<string | undefined>(initial);
  const [latest, setLatest] = useState<string | null>(initial ? currentMonth() : null);
  const [lastNav, setLastNav] = useState<MonthNav | null>(null);
  const query = useMonthFigures(requested);
  const { data } = query;

  const dataNav = useMemo<MonthNav | null>(() => {
    if (!data) return null;
    const month = data.figures.month;
    const limit = requested === undefined ? month : latest;
    return {
      month,
      canPrevious: data.firstMonth !== null && month > data.firstMonth,
      canNext: limit !== null && month < limit,
    };
  }, [data, requested, latest]);
  const nav = dataNav ?? lastNav;

  useEffect(() => {
    if (!data || !dataNav) return;
    const first = data.firstMonth;
    const beforeFirst =
      requested !== undefined &&
      (first === null ? requested !== currentMonth() : requested < first);
    if (beforeFirst) {
      setRequested(undefined);
      return;
    }
    if (requested === undefined) setLatest(data.figures.month);
    setLastNav(dataNav);
  }, [data, dataNav, requested]);

  const go = (delta: number) => {
    if (nav) setRequested(shiftMonth(nav.month, delta));
  };

  return {
    query,
    nav,
    shownMonth: requested ?? nav?.month ?? null,
    previous: () => go(-1),
    next: () => go(1),
  };
}
