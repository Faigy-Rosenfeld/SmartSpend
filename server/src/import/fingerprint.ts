// Duplicate fingerprints (ADR-0007 §Duplicates as amended by ADR-0018 §1, AC-02.22). The same
// function runs at upload and at the commit re-check, so both see the same values. The encoding is an
// implementation detail fixed by the tests in server/test/imports/fingerprint.test.ts.

import { createHash } from "node:crypto";
import type { ObjectId } from "mongodb";
import type { ImportRow } from "./adapter.js";

/** The fixed "no installment" value of a regular row (installment numbers start at 1). */
export const NO_INSTALLMENT = 0;

const ENCODING_VERSION = "v1";

const normalizeDescription = (description: string): string =>
  description.trim().replace(/\s+/g, " ").toLowerCase();

const hash = (parts: readonly (string | number)[]): string =>
  createHash("sha256")
    .update(JSON.stringify([ENCODING_VERSION, ...parts]))
    .digest("hex");

/**
 * One fingerprint per row, in row order. With a voucher number: hash(userId, sourceId, reference,
 * installmentNumber). Without: hash(userId, sourceId, transactionDate, amountMinor,
 * normalizedDescription, installmentNumber, occurrenceIndex), where occurrenceIndex numbers identical
 * rows within the file so two genuine identical purchases stay two.
 */
export function fingerprintRows(
  userId: ObjectId,
  sourceId: ObjectId,
  rows: readonly ImportRow[],
): string[] {
  const owner = [userId.toHexString(), sourceId.toHexString()];
  const occurrences = new Map<string, number>();
  return rows.map((row) => {
    const installment = row.installmentNumber ?? NO_INSTALLMENT;
    if (row.reference !== undefined && row.reference !== "") {
      return hash(["voucher", ...owner, row.reference, installment]);
    }
    const identity = [
      row.transactionDate,
      row.amountMinor,
      normalizeDescription(row.description),
      installment,
    ] as const;
    const key = JSON.stringify(identity);
    const occurrenceIndex = occurrences.get(key) ?? 0;
    occurrences.set(key, occurrenceIndex + 1);
    return hash(["fallback", ...owner, ...identity, occurrenceIndex]);
  });
}
