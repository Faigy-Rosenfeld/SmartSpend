const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

const jerusalemMonth = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jerusalem",
  year: "numeric",
  month: "2-digit",
});

export const currentMonth = (now: Date): string => {
  const parts = jerusalemMonth.formatToParts(now);
  const part = (type: string) => parts.find((candidate) => candidate.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}`;
};

export const previousMonth = (month: string): string => {
  const match = MONTH_PATTERN.exec(month);
  const year = Number(match?.[1]);
  const index = Number(match?.[2]);
  return index === 1
    ? `${String(year - 1).padStart(4, "0")}-12`
    : `${String(year).padStart(4, "0")}-${String(index - 1).padStart(2, "0")}`;
};
