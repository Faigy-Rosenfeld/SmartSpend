// Amount conversion (ADR-0018 §6, Spec 02 AC-02.28): a numeric or plain-decimal-text cell becomes
// integer agorot, rounded to 2 decimals half away from zero, on the shortest decimal text
// (String(n)); never Math.round(n * 100). Returns the value before the ADR-0006 sign flip.

const PLAIN_DECIMAL = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;

function decimalTextToAgorot(text: string): number | null {
  const negative = text.startsWith("-");
  const [whole = "", fraction = ""] = text.replace(/^-/, "").replace(/,/g, "").split(".");
  if (whole.length > 13) return null;
  const digits = `${fraction}00`;
  const agorot =
    Number(whole) * 100 + Number(digits.slice(0, 2)) + (digits.charAt(2) >= "5" ? 1 : 0);
  return negative && agorot !== 0 ? -agorot : agorot;
}

export interface AmountCell {
  t: string;
  v?: unknown;
}

/** Integer agorot of an amount cell, or null when it is not a number or plain decimal text. */
export function convertAmount(cell: AmountCell): number | null {
  if (cell.t === "n" && typeof cell.v === "number") {
    if (!Number.isFinite(cell.v) || Math.abs(cell.v) >= 1e13) return null;
    const text = String(cell.v);
    return text.includes("e") ? 0 : decimalTextToAgorot(text);
  }
  if (cell.t === "s" && typeof cell.v === "string") {
    const text = cell.v.trim();
    return PLAIN_DECIMAL.test(text) ? decimalTextToAgorot(text) : null;
  }
  return null;
}

/** ADR-0006 sign flip: a charge (positive in the file) is negative; never -0. */
export function flipSign(agorot: number): number {
  return agorot === 0 ? 0 : -agorot;
}
