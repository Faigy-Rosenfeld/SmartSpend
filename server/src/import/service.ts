// Imports API logic (ADR-0007 §Flow, ADR-0013, ADR-0018): upload -> preview, commit, cancel, history.
// Nothing here logs: descriptions, file content and file names never leave this module (AC-02.17/.20).

import { ObjectId } from "mongodb";
import type { Clock } from "../auth/sessions.js";
import type { Categorizer } from "../categorization/index.js";
import { AppError } from "../errors.js";
import { ImportFileError, type FileParser, type ImportRow, type ParseResult } from "./adapter.js";
import { answerWithinLimit } from "./answer-limit.js";
import { decodeCursor, encodeCursor } from "./cursor.js";
import { fingerprintRows } from "./fingerprint.js";
import { parseObjectId } from "./ids.js";
import { createParseQueue } from "./parse-queue.js";
import type { ImportsRepository } from "./repository.js";
import type { SourceService } from "./sources.js";
import type {
  DateRange,
  ImportCounts,
  ImportDocument,
  ImportedTransactionDocument,
  ImportStatus,
  NormalizedRow,
  PendingRowDocument,
  StoredRejectedRow,
} from "./store.js";

export const MAX_ROWS = 10_000;
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
export const SAMPLE_SIZE = 20;
export const MAX_REJECTED_ROWS = 100;

export interface SampleRowView {
  transactionDate: string;
  description: string;
  amountMinor: number;
  currency: "ILS";
  originalAmountMinor?: number;
  originalCurrency?: string;
  isDuplicate: false;
}

export interface ImportSummaryView {
  id: string;
  sourceId: string;
  status: ImportStatus;
  createdAt: Date;
  expiresAt?: Date;
  committedAt?: Date;
  dateRange: DateRange | null;
  counts: ImportCounts;
}

export interface ImportDetailView extends ImportSummaryView {
  rejectedRows: StoredRejectedRow[];
  sample?: SampleRowView[];
}

export interface HistoryQuery {
  sourceId?: string;
  status?: ImportStatus;
  cursor?: string;
  limit: number;
}

export interface ImportService {
  /** `signal` aborts when the client disconnects: an upload still waiting for its turn is dropped. */
  upload(
    userId: ObjectId,
    sourceId: string,
    file: Buffer,
    signal?: AbortSignal,
  ): Promise<ImportDetailView>;
  get(userId: ObjectId, id: string): Promise<ImportDetailView>;
  list(
    userId: ObjectId,
    query: HistoryQuery,
  ): Promise<{ items: ImportSummaryView[]; nextCursor: string | null }>;
  cancel(userId: ObjectId, id: string): Promise<ImportDetailView>;
  commit(userId: ObjectId, id: string): Promise<ImportDetailView>;
}

export interface ImportServiceDeps {
  repository: ImportsRepository;
  sources: SourceService;
  parser: FileParser;
  categorizer: Categorizer;
  clock: Clock;
}

const notFound = (): AppError => new AppError({ status: 404, code: "IMPORT_NOT_FOUND" });

const normalized = (
  row: Omit<NormalizedRow, "fingerprint">,
  fingerprint: string,
): NormalizedRow => ({
  transactionDate: row.transactionDate,
  purchaseDate: row.purchaseDate,
  description: row.description,
  amountMinor: row.amountMinor,
  currency: row.currency,
  ...(row.reference === undefined ? {} : { reference: row.reference }),
  ...(row.originalAmountMinor === undefined
    ? {}
    : { originalAmountMinor: row.originalAmountMinor }),
  ...(row.originalCurrency === undefined ? {} : { originalCurrency: row.originalCurrency }),
  installmentNumber: row.installmentNumber,
  installmentCount: row.installmentCount,
  fingerprint,
});

const sampleOf = (row: NormalizedRow): SampleRowView => ({
  transactionDate: row.transactionDate,
  description: row.description,
  amountMinor: row.amountMinor,
  currency: row.currency,
  ...(row.originalAmountMinor === undefined
    ? {}
    : { originalAmountMinor: row.originalAmountMinor }),
  ...(row.originalCurrency === undefined ? {} : { originalCurrency: row.originalCurrency }),
  isDuplicate: false,
});

const rangeOf = (rows: readonly { transactionDate: string }[]): DateRange | null => {
  const dates = rows.map((row) => row.transactionDate).sort();
  const from = dates[0];
  const to = dates[dates.length - 1];
  return from === undefined || to === undefined ? null : { from, to };
};

const summaryOf = (record: ImportDocument): ImportSummaryView => ({
  id: record._id.toHexString(),
  sourceId: record.sourceId.toHexString(),
  status: record.status,
  createdAt: record.createdAt,
  ...(record.status === "previewed" ? { expiresAt: record.expiresAt } : {}),
  ...(record.status === "completed" && record.committedAt
    ? { committedAt: record.committedAt }
    : {}),
  dateRange: record.dateRange,
  counts: record.counts,
});

const detailOf = (record: ImportDocument, sample?: SampleRowView[]): ImportDetailView => ({
  ...summaryOf(record),
  rejectedRows: record.rejectedRows,
  ...(record.status === "previewed" && sample ? { sample } : {}),
});

async function parseFile(parser: FileParser, file: Buffer): Promise<ParseResult> {
  let parsed: ParseResult;
  try {
    parsed = await parser(file);
  } catch (error) {
    if (error instanceof ImportFileError) throw new AppError({ status: 422, code: error.code });
    throw error;
  }
  if (parsed.counts.totalRows > MAX_ROWS) {
    throw new AppError({ status: 422, code: "IMPORT_TOO_MANY_ROWS" });
  }
  // After the row limit, so a file over both gets IMPORT_TOO_MANY_ROWS (ADR-0029 §6).
  if (!answerWithinLimit(parsed)) {
    throw new AppError({ status: 422, code: "IMPORT_FILE_UNREADABLE" });
  }
  return parsed;
}

export function createImportService(deps: ImportServiceDeps): ImportService {
  const { repository, sources, parser, categorizer, clock } = deps;
  const inTurn = createParseQueue();

  // Lazy expiry (ADR-0013): a previewed import past expiresAt is expired when it is read or acted on.
  const settle = async (record: ImportDocument): Promise<ImportDocument> => {
    if (record.status !== "previewed" || clock() < record.expiresAt) return record;
    await repository.expire(record.userId, record._id);
    return { ...record, status: "expired" };
  };

  const load = async (userId: ObjectId, rawId: string): Promise<ImportDocument> => {
    const id = parseObjectId(rawId);
    const record = id && (await repository.findImport(userId, id));
    if (!record) throw notFound();
    return settle(record);
  };

  const detailWithSample = async (record: ImportDocument): Promise<ImportDetailView> =>
    detailOf(
      record,
      record.status === "previewed"
        ? (await repository.sampleRows(record.userId, record._id, SAMPLE_SIZE)).map(sampleOf)
        : undefined,
    );

  const notPending = (record: ImportDocument): AppError =>
    new AppError({
      status: 409,
      code: record.status === "expired" ? "IMPORT_EXPIRED" : "IMPORT_NOT_PENDING",
    });

  async function commit(userId: ObjectId, rawId: string): Promise<ImportDetailView> {
    const record = await load(userId, rawId);
    if (record.status === "completed") return detailOf(record);
    if (record.status !== "previewed") throw notPending(record);

    const pending = await repository.newRows(userId, record._id);
    const known = await repository.existingFingerprints(
      userId,
      pending.map((row) => row.fingerprint),
    );
    const fresh = pending.filter((row) => !known.has(row.fingerprint));
    const categories = await categorizer.categorizeRows(
      userId,
      fresh.map((row) => ({ description: row.description, amount: row.amountMinor })),
    );
    const now = clock();
    const transactions = fresh.map((row, index): ImportedTransactionDocument => ({
      ...normalized(row, row.fingerprint),
      _id: new ObjectId(),
      userId,
      sourceId: record.sourceId,
      importId: record._id,
      categoryId: categories[index]?.categoryId ?? "uncategorized",
      categorySource: categories[index]?.categorySource ?? "none",
      needsReview: categories[index]?.needsReview ?? true,
      createdAt: now,
      updatedAt: now,
    }));
    await repository.insertTransactions(transactions);
    // Rows stored for this import by an earlier attempt or a concurrent commit are its own rows, not
    // duplicates: the counts come from what is stored under this importId.
    const own = await repository.importTransactions(userId, record._id);
    const imported = own.length;
    // Rows that became duplicates since the upload move from accepted to duplicates (AC-02.19 holds).
    const moved = pending.length - imported;
    const completed = await repository.complete(userId, record._id, {
      committedAt: now,
      counts: {
        ...record.counts,
        accepted: record.counts.accepted - moved,
        duplicates: record.counts.duplicates + moved,
        imported,
      },
      dateRange: rangeOf(own),
    });
    // A concurrent cancel, expiry or commit changed the import first: answer from its current state.
    if (!completed) return commit(userId, rawId);
    return detailOf((await repository.findImport(userId, record._id)) ?? record);
  }

  async function cancel(userId: ObjectId, rawId: string): Promise<ImportDetailView> {
    const record = await load(userId, rawId);
    if (record.status !== "previewed") throw notPending(record);
    if (!(await repository.cancel(userId, record._id, clock()))) return cancel(userId, rawId);
    return detailOf((await repository.findImport(userId, record._id)) ?? record);
  }

  return {
    async upload(userId, sourceId, file, signal) {
      const source = await sources.requireOwned(userId, sourceId);
      const parsed = await inTurn(() => parseFile(parser, file), signal);
      const fingerprints = fingerprintRows(userId, source._id, parsed.rows);
      const known = await repository.existingFingerprints(userId, [...new Set(fingerprints)]);
      const seen = new Set<string>();
      const rows = parsed.rows.map((row: ImportRow, index) => {
        const fingerprint = fingerprints[index] ?? "";
        const isDuplicate = known.has(fingerprint) || seen.has(fingerprint);
        seen.add(fingerprint);
        return { row, fingerprint, isDuplicate };
      });
      const fresh = rows.filter((entry) => !entry.isDuplicate);
      const now = clock();
      const expiresAt = new Date(now.getTime() + PENDING_TTL_MS);
      const record: ImportDocument = {
        _id: new ObjectId(),
        userId,
        sourceId: source._id,
        status: "previewed",
        createdAt: now,
        expiresAt,
        dateRange: rangeOf(fresh.map((entry) => entry.row)),
        counts: {
          totalRows: parsed.counts.totalRows,
          accepted: fresh.length,
          rejected: parsed.counts.rejected,
          duplicates: rows.length - fresh.length,
          imported: 0,
        },
        rejectedRows: parsed.rejectedRows
          .slice(0, MAX_REJECTED_ROWS)
          .map(({ rowNumber, reason }) => ({ rowNumber, reason })),
      };
      const pending = rows.map(({ row, fingerprint, isDuplicate }): PendingRowDocument => ({
        ...normalized(row, fingerprint),
        _id: new ObjectId(),
        importId: record._id,
        userId,
        rowNumber: row.rowNumber,
        isDuplicate,
        expiresAt,
      }));
      await repository.insertImport(record, pending);
      return detailOf(
        record,
        fresh
          .slice(0, SAMPLE_SIZE)
          .map((entry) => sampleOf(normalized(entry.row, entry.fingerprint))),
      );
    },

    async get(userId, id) {
      return detailWithSample(await load(userId, id));
    },

    async list(userId, query) {
      const source = query.sourceId
        ? await sources.requireOwned(userId, query.sourceId)
        : undefined;
      const after = query.cursor ? decodeCursor(query.cursor) : undefined;
      const found = await repository.listImports(userId, {
        ...(source ? { sourceId: source._id } : {}),
        ...(query.status ? { status: query.status } : {}),
        now: clock(),
        ...(after ? { after: { createdAt: after.createdAt, id: after.id } } : {}),
        limit: query.limit + 1,
      });
      const page = found.slice(0, query.limit);
      const last = page[page.length - 1];
      const items = await Promise.all(page.map(async (record) => summaryOf(await settle(record))));
      return {
        items,
        nextCursor:
          found.length > query.limit && last
            ? encodeCursor({ createdAt: last.createdAt, id: last._id })
            : null,
      };
    },

    cancel,

    commit,
  };
}
