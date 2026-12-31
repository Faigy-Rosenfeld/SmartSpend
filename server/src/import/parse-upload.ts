// The whole work on one uploaded file (ADR-0029 §2, §4): input rules, library, Isracard parsing, then
// the row limit and the limit on the answer. It runs inside the parser process.

import { ImportFileError, type ParseResult } from "./adapter.js";
import { answerWithinLimit } from "./answer-limit.js";
import { isracardAdapter } from "./templates/isracard/index.js";

export const MAX_ROWS = 10_000;

export function parseUpload(file: Buffer): ParseResult {
  const parsed = isracardAdapter.parse(file);
  if (parsed.counts.totalRows > MAX_ROWS) throw new ImportFileError("IMPORT_TOO_MANY_ROWS");
  // After the row limit, so a file over both gets IMPORT_TOO_MANY_ROWS (ADR-0029 §6).
  if (!answerWithinLimit(parsed)) throw new ImportFileError("IMPORT_FILE_UNREADABLE");
  return parsed;
}
