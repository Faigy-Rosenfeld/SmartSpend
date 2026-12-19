// Opaque history cursor (ADR-0012 §Pagination): base64url of the sort key of the last item.

import type { ObjectId } from "mongodb";
import { AppError } from "../errors.js";
import { parseObjectId } from "./ids.js";

export interface HistoryCursor {
  createdAt: Date;
  id: ObjectId;
}

export const encodeCursor = ({ createdAt, id }: HistoryCursor): string =>
  Buffer.from(JSON.stringify([createdAt.getTime(), id.toHexString()])).toString("base64url");

const invalid = (): AppError =>
  new AppError({
    status: 400,
    code: "VALIDATION_FAILED",
    details: [{ field: "cursor", code: "INVALID_FORMAT" }],
  });

export function decodeCursor(cursor: string): HistoryCursor {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalid();
  }
  if (!Array.isArray(value) || value.length !== 2) throw invalid();
  const [time, hex] = value as unknown[];
  const id = typeof hex === "string" ? parseObjectId(hex) : undefined;
  if (typeof time !== "number" || !Number.isFinite(time) || id === undefined) throw invalid();
  const createdAt = new Date(time);
  if (Number.isNaN(createdAt.getTime())) throw invalid();
  return { createdAt, id };
}
