export const LOCALE = "he-IL";

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(LOCALE).format(value);
}

export function formatDate(value: Date): string {
  return new Intl.DateTimeFormat(LOCALE).format(value);
}
