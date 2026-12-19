// Reads the multipart body of POST /api/v1/imports (ADR-0026). The file part is limited to
// 5,000,000 bytes and the whole request to that plus 65,536 bytes. A request over a limit is read and
// discarded, up to 10,000,000 bytes or 10 seconds, before the 413 is sent, so the client receives the
// error instead of a connection reset (ADR-0026 item 5). The file is held in memory only.

import type { IncomingMessage } from "node:http";
import type { FastifyRequest } from "fastify";
import { AppError, type ErrorDetail } from "../errors.js";

export const MAX_FILE_BYTES = 5_000_000;
export const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 65_536;
export const DRAIN_MAX_BYTES = 10_000_000;
export const DRAIN_MAX_MS = 10_000;

const FILE_FIELD = "file";
const SOURCE_FIELD = "sourceId";

export interface UploadParts {
  file: Buffer;
  sourceId: string;
}

const tooLarge = (): AppError =>
  new AppError({ status: 413, code: "IMPORT_FILE_TOO_LARGE", closeConnection: true });

const invalid = (details: ErrorDetail[] = []): AppError =>
  new AppError({ status: 400, code: "VALIDATION_FAILED", details });

interface Meter {
  bytes(): number;
  /** Resolves when the request has passed MAX_REQUEST_BYTES. */
  over: Promise<void>;
}

// Counts the request bytes next to the multipart parser (both listen to the same stream).
function meterBytes(raw: IncomingMessage): Meter {
  let total = 0;
  let signal: () => void = () => undefined;
  const over = new Promise<void>((resolve) => {
    signal = resolve;
  });
  raw.on("data", (chunk: Buffer) => {
    total += chunk.length;
    if (total > MAX_REQUEST_BYTES) signal();
  });
  return { bytes: () => total, over };
}

// Reads and discards what is left of the request: stops at DRAIN_MAX_BYTES, at the end of the
// request, or after maxMs, whichever comes first.
function drain(raw: IncomingMessage, meter: Meter, maxMs: number): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      raw.off("data", check);
      raw.off("end", done);
      raw.off("close", done);
      resolve();
    };
    const check = (): void => {
      if (meter.bytes() >= DRAIN_MAX_BYTES) done();
    };
    const timer = setTimeout(done, maxMs);
    raw.on("data", check);
    raw.once("end", done);
    raw.once("close", done);
    raw.resume();
  });
}

interface Collected {
  file?: Buffer;
  sourceId?: string;
  oversized: boolean;
  unknown: ErrorDetail[];
  duplicated: boolean;
}

async function collect(request: FastifyRequest): Promise<Collected> {
  const collected: Collected = { oversized: false, unknown: [], duplicated: false };
  // throwFileSizeLimit is read by the plugin but missing from its request.parts() typing.
  const options = {
    limits: { fileSize: MAX_FILE_BYTES, files: 2, fields: 4, parts: 6, fieldSize: 1024 },
    throwFileSizeLimit: false,
  };
  const parts = request.parts(options);
  for await (const part of parts) {
    const known = part.fieldname === (part.type === "file" ? FILE_FIELD : SOURCE_FIELD);
    const unknown: ErrorDetail = {
      field: part.fieldname,
      code: [FILE_FIELD, SOURCE_FIELD].includes(part.fieldname) ? "INVALID_VALUE" : "UNKNOWN_FIELD",
    };
    if (part.type === "file") {
      const chunks: Buffer[] = [];
      for await (const chunk of part.file) chunks.push(chunk as Buffer);
      if (!known) collected.unknown.push(unknown);
      else if (collected.file || collected.oversized) collected.duplicated = true;
      else if (part.file.truncated) collected.oversized = true;
      else collected.file = Buffer.concat(chunks);
    } else if (!known) {
      collected.unknown.push(unknown);
    } else if (collected.sourceId !== undefined) {
      collected.duplicated = true;
    } else {
      collected.sourceId = String(part.value);
    }
  }
  return collected;
}

/**
 * Returns the file and the sourceId, or throws: 413 IMPORT_FILE_TOO_LARGE (with Connection: close)
 * for an oversized file or request, 400 VALIDATION_FAILED for a missing or malformed part.
 */
export async function readUpload(
  request: FastifyRequest,
  drainMaxMs: number,
): Promise<UploadParts> {
  if (!request.isMultipart()) {
    throw invalid([{ field: "Content-Type", code: "INVALID_VALUE" }]);
  }
  const raw = request.raw;
  const meter = meterBytes(raw);
  if (Number(request.headers["content-length"]) > MAX_REQUEST_BYTES) {
    await drain(raw, meter, drainMaxMs);
    throw tooLarge();
  }

  const reading = collect(request).catch((): never => {
    throw invalid();
  });
  const outcome = await Promise.race([reading, meter.over.then(() => "over" as const)]);
  if (outcome === "over") {
    reading.catch(() => undefined);
    await drain(raw, meter, drainMaxMs);
    throw tooLarge();
  }
  const collected = await reading;
  if (collected.oversized) throw tooLarge();
  if (collected.unknown.length > 0) throw invalid(collected.unknown);
  if (collected.duplicated) throw invalid();
  const missing: ErrorDetail[] = [];
  if (!collected.file) missing.push({ field: FILE_FIELD, code: "REQUIRED" });
  if (collected.sourceId === undefined) missing.push({ field: SOURCE_FIELD, code: "REQUIRED" });
  if (!collected.file || collected.sourceId === undefined) throw invalid(missing);
  return { file: collected.file, sourceId: collected.sourceId };
}
