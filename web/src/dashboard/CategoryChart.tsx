import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import { axisTick, chartData } from "./chartData";
import styles from "./CategoryChart.module.css";
import type { CategoryRow } from "./figures";

const HEIGHT = 240;
const MIN_WIDTH = 320;
const WIDTH_PER_BAR = 96;

export function CategoryChart({ rows }: { rows: CategoryRow[] }) {
  const { t } = useTranslation();
  const data = useMemo(() => chartData(rows), [rows]);
  if (data.length === 0) return null;
  return (
    <div className={styles.card}>
      <div role="img" aria-label={t("dashboardChartDescription")} className={styles.chart}>
        <BarChart
          data={data}
          width={Math.max(MIN_WIDTH, data.length * WIDTH_PER_BAR)}
          height={HEIGHT}
        >
          <XAxis dataKey="label" reversed interval={0} />
          <YAxis orientation="right" tickFormatter={axisTick} />
          <Bar dataKey="value" fill="currentColor" isAnimationActive={false} />
        </BarChart>
      </div>
    </div>
  );
}
