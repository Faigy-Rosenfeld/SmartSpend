import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Rectangle, XAxis, YAxis } from "recharts";
import shared from "../shared.module.css";
import { axisTick, chartData } from "./chartData";
import styles from "./CategoryChart.module.css";
import type { CategoryRow } from "./figures";
import { wrapLabel } from "./wrapLabel";

const HEIGHT = 260;
const MIN_WIDTH = 320;
const WIDTH_PER_BAR = 120;

const LINE_HEIGHT = 16;
// The track is the ADR-0028 chart-track token, softened with opacity so the columns stand out.
const TRACK_OPACITY = 0.35;

interface TickProps {
  x?: number;
  y?: number;
  payload?: { value: string };
}

// X axis label wrapped into lines (SVG tspans), centered under its column.
function WrappedTick({ x = 0, y = 0, payload }: TickProps) {
  const lines = wrapLabel(String(payload?.value ?? ""));
  return (
    <text x={x} y={y} textAnchor="middle" fill="var(--on-surface-variant)">
      {lines.map((line, index) => (
        <tspan key={index} x={x} dy={LINE_HEIGHT}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export function CategoryChart({ rows }: { rows: CategoryRow[] }) {
  const { t } = useTranslation();
  // The zero rows are not drawn (chartData); every column shows the amount text of its row.
  const data = useMemo(() => {
    const shown = rows.filter((row) => row.amountMinor !== 0);
    return chartData(rows).map((point, index) => ({ ...point, text: shown[index]!.amount.text }));
  }, [rows]);
  if (data.length === 0) return null;
  // ADR-0028: the highest column is chart-bar-1, all others chart-bar-2, on a chart-track behind them.
  // When every value is a credit, the least negative column is the highest by value; kept on purpose.
  const highest = data.reduce(
    (best, point, index) => (point.value > data[best]!.value ? index : best),
    0,
  );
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
          <XAxis dataKey="label" reversed interval={0} height={72} tick={<WrappedTick />} />
          <YAxis
            orientation="right"
            tickFormatter={axisTick}
            tick={{ fill: "var(--on-surface-variant)" }}
          />
          <Bar
            dataKey="value"
            fill="var(--chart-bar-2)"
            background={(props) => (
              <Rectangle
                {...props}
                fill="var(--chart-track)"
                fillOpacity={TRACK_OPACITY}
                radius={[8, 8, 0, 0]}
              />
            )}
            radius={[8, 8, 0, 0]}
            isAnimationActive={false}
          >
            {data.map((point, index) => (
              <Cell
                key={point.label}
                fill={index === highest ? "var(--chart-bar-1)" : "var(--chart-bar-2)"}
              />
            ))}
            <LabelList dataKey="text" position="top" fill="var(--on-surface)" />
          </Bar>
        </BarChart>
      </div>
    </div>
  );
}
