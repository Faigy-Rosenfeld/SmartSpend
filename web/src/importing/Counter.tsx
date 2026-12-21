import { useEffect, useState } from "react";
import { formatNumber } from "../format";

const DURATION_MS = 400;

function prefersStill(): boolean {
  return (
    typeof requestAnimationFrame !== "function" ||
    (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}

export function Counter({ value }: { value: number }) {
  const [shown, setShown] = useState(() => (prefersStill() ? value : 0));

  useEffect(() => {
    if (prefersStill()) {
      setShown(value);
      return;
    }
    let start: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min((now - start) / DURATION_MS, 1);
      setShown(Math.round(value * progress));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{formatNumber(shown)}</>;
}
