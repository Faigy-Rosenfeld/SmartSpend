import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import shared from "../shared.module.css";
import { axisTick, chartData } from "./chartData";
import styles from "./CategoryChart.module.css";
import type { CategoryRow } from "./figures";

const HEIGHT = 240;
const MIN_WIDTH = 320;
const WIDTH_PER_BAR = 120;

export function CategoryChart({ rows }: { rows: CategoryRow[] }) {
  const { t } = useTranslation();
  // The zero rows are not drawn (chartData); every column shows the amount text of its row.
  const data = useMemo(() => {
    const shown = rows.filter((row) => row.amountMinor !== 0);
    return chartData(rows).map((point, index) => ({ ...point, text: shown[index]!.amount.text }));
  }, [rows]);
  if (data.length === 0) return null;
  return (
    <div className={shared.card}>
      <div role="img" aria-label={t("dashboardChartDescription")} className={styles.chart}>
        <BarChart
          data={data}
          width={Math.max(MIN_WIDTH, data.length * WIDTH_PER_BAR)}
          height={HEIGHT}
          margin={{ top: 24 }}
          barCategoryGap="12%"
        >
          <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
          <XAxis dataKey="label" reversed interval={0} />
          <YAxis orientation="right" tickFormatter={axisTick} />
          <Bar dataKey="value" fill="currentColor" radius={[8, 8, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="text" position="top" />
          </Bar>
        </BarChart>
      </div>
    </div>
  );
}
