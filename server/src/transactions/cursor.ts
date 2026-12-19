// Opaque transaction-list cursor (ADR-0012 §Pagination): base64url of the sort key of the last item.

import type { ObjectId } from "mongodb";
import { AppError } from "../errors.js";
import { parseObjectId } from "../import/ids.js";

export interface TransactionCursor {
  transactionDate: string;
  id: ObjectId;
}

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const encodeTransactionCursor = ({ transactionDate, id }: TransactionCursor): string =>
  Buffer.from(JSON.stringify([transactionDate, id.toHexString()])).toString("base64url");

const invalid = (): AppError =>
  new AppError({
    status: 400,
    code: "VALIDATION_FAILED",
    details: [{ field: "cursor", code: "INVALID_FORMAT" }],
  });

export function decodeTransactionCursor(cursor: string): TransactionCursor {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalid();
  }
  if (!Array.isArray(value) || value.length !== 2) throw invalid();
  const [transactionDate, hex] = value as unknown[];
  const id = typeof hex === "string" ? parseObjectId(hex) : undefined;
  if (typeof transactionDate !== "string" || !DATE.test(transactionDate) || id === undefined) {
    throw invalid();
  }
  return { transactionDate, id };
}
