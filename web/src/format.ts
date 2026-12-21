export const LOCALE = "he-IL";

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(LOCALE).format(value);
}

export function formatDate(value: Date): string {
  return new Intl.DateTimeFormat(LOCALE).format(value);
}

export const LRM = "\u200E";

export function formatIls(amountMinor: number): string {
  const sign = amountMinor < 0 ? "-" : "";
  const absolute = Math.abs(amountMinor);
  const agorot = String(absolute % 100).padStart(2, "0");
  return `${LRM}${sign}₪${Math.floor(absolute / 100)}.${agorot}`;
}

export function formatMonth(month: string): string {
  const [year, number] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(LOCALE, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, number! - 1, 1)));
}

export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year!, number! - 1 + delta, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function formatDateOnly(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC" }).format(
    new Date(Date.UTC(year!, month! - 1, day)),
  );
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: "short", timeStyle: "short" }).format(
    new Date(value),
  );
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function currentMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}`;
}

export function pastOrCurrentMonth(value: string | null): string | undefined {
  return value !== null && MONTH_PATTERN.test(value) && value <= currentMonth() ? value : undefined;
}

export function dashboardMonthOf(dateRange: { to: string } | null): string {
  const current = currentMonth();
  const month = dateRange?.to.slice(0, 7) ?? current;
  return month > current ? current : month;
}
