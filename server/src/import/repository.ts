// Data access of the imports API. Every query is scoped by userId (AI guide §3).

import { MongoBulkWriteError, type Filter, type ObjectId } from "mongodb";
import type {
  DateRange,
  ImportCounts,
  ImportDocument,
  ImportedTransactionDocument,
  ImportSourceDocument,
  ImportStatus,
  ImportStore,
  PendingRowDocument,
} from "./store.js";

export interface ListQuery {
  sourceId?: ObjectId;
  status?: ImportStatus;
  now: Date;
  after?: { createdAt: Date; id: ObjectId };
  limit: number;
}

export interface Completion {
  committedAt: Date;
  counts: ImportCounts;
  dateRange: DateRange | null;
}

export interface ImportsRepository {
  listSources(userId: ObjectId): Promise<ImportSourceDocument[]>;
  countSources(userId: ObjectId): Promise<number>;
  findSource(userId: ObjectId, id: ObjectId): Promise<ImportSourceDocument | null>;
  /** False when the user already has a source with this name key (unique index). */
  insertSource(source: ImportSourceDocument): Promise<boolean>;
  insertImport(record: ImportDocument, rows: PendingRowDocument[]): Promise<void>;
  findImport(userId: ObjectId, id: ObjectId): Promise<ImportDocument | null>;
  listImports(userId: ObjectId, query: ListQuery): Promise<ImportDocument[]>;
  expire(userId: ObjectId, id: ObjectId): Promise<void>;
  cancel(userId: ObjectId, id: ObjectId, at: Date): Promise<boolean>;
  complete(userId: ObjectId, id: ObjectId, completion: Completion): Promise<boolean>;
  sampleRows(userId: ObjectId, importId: ObjectId, limit: number): Promise<PendingRowDocument[]>;
  newRows(userId: ObjectId, importId: ObjectId): Promise<PendingRowDocument[]>;
  existingFingerprints(userId: ObjectId, fingerprints: string[]): Promise<Set<string>>;
  /** Inserts the transactions; returns how many were new (a clash with a unique fingerprint is skipped). */
  insertTransactions(transactions: ImportedTransactionDocument[]): Promise<number>;
  /** The transactions stored under this import (its own rows), with their dates. */
  importTransactions(userId: ObjectId, importId: ObjectId): Promise<{ transactionDate: string }[]>;
  deleteRows(userId: ObjectId, importId: ObjectId): Promise<void>;
}

const DUPLICATE_KEY = 11000;
const CHUNK = 1000;

export const isDuplicateKey = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (error as { code?: unknown }).code === DUPLICATE_KEY;

const chunks = <T>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) =>
    items.slice(i * CHUNK, (i + 1) * CHUNK),
  );

// A previewed import whose expiresAt has passed counts as expired (ADR-0013 lazy expiry).
function statusFilter(status: ImportStatus, now: Date): Filter<ImportDocument> {
  if (status === "previewed") return { status, expiresAt: { $gt: now } };
  if (status === "expired") {
    return { $or: [{ status }, { status: "previewed", expiresAt: { $lte: now } }] };
  }
  return { status };
}

export function createImportsRepository(store: ImportStore): ImportsRepository {
  return {
    async listSources(userId) {
      const { sources } = await store.collections();
      return sources.find({ userId }).sort({ createdAt: 1, _id: 1 }).toArray();
    },

    async countSources(userId) {
      const { sources } = await store.collections();
      return sources.countDocuments({ userId });
    },

    async findSource(userId, id) {
      const { sources } = await store.collections();
      return sources.findOne({ _id: id, userId });
    },

    async insertSource(source) {
      const { sources } = await store.collections();
      try {
        await sources.insertOne(source);
        return true;
      } catch (error) {
        if (isDuplicateKey(error)) return false;
        throw error;
      }
    },

    async insertImport(record, rows) {
      const { imports, rows: pending } = await store.collections();
      // Rows first: a record exists only if all its rows do. Orphan rows expire by their TTL index.
      for (const chunk of chunks(rows)) await pending.insertMany(chunk);
      await imports.insertOne(record);
    },

    async findImport(userId, id) {
      const { imports } = await store.collections();
      return imports.findOne({ _id: id, userId });
    },

    async listImports(userId, query) {
      const { imports } = await store.collections();
      const conditions: Filter<ImportDocument>[] = [{ userId }];
      if (query.sourceId) conditions.push({ sourceId: query.sourceId });
      if (query.status) conditions.push(statusFilter(query.status, query.now));
      if (query.after) {
        const { createdAt, id } = query.after;
        conditions.push({
          $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: id } }],
        });
      }
      return imports
        .find({ $and: conditions })
        .sort({ createdAt: -1, _id: -1 })
        .limit(query.limit)
        .toArray();
    },

    async expire(userId, id) {
      const { imports, rows } = await store.collections();
      await imports.updateOne(
        { _id: id, userId, status: "previewed" },
        { $set: { status: "expired" } },
      );
      await rows.deleteMany({ importId: id, userId });
    },

    async cancel(userId, id, at) {
      const { imports, rows } = await store.collections();
      const result = await imports.updateOne(
        { _id: id, userId, status: "previewed" },
        { $set: { status: "cancelled", cancelledAt: at } },
      );
      if (result.modifiedCount === 0) return false;
      await rows.deleteMany({ importId: id, userId });
      return true;
    },

    async complete(userId, id, completion) {
      const { imports, rows } = await store.collections();
      const result = await imports.updateOne(
        { _id: id, userId, status: "previewed" },
        { $set: { status: "completed", ...completion } },
      );
      if (result.modifiedCount === 0) return false;
      await rows.deleteMany({ importId: id, userId });
      return true;
    },

    async sampleRows(userId, importId, limit) {
      const { rows } = await store.collections();
      return rows
        .find({ importId, userId, isDuplicate: false })
        .sort({ rowNumber: 1 })
        .limit(limit)
        .toArray();
    },

    async newRows(userId, importId) {
      const { rows } = await store.collections();
      return rows.find({ importId, userId, isDuplicate: false }).sort({ rowNumber: 1 }).toArray();
    },

    async existingFingerprints(userId, fingerprints) {
      const { transactions, deletions } = await store.collections();
      const found = new Set<string>();
      const options = { projection: { fingerprint: 1 } };
      for (const chunk of chunks(fingerprints)) {
        const filter = { userId, fingerprint: { $in: chunk } };
        const stored = await transactions.find(filter, options).toArray();
        const deleted = await deletions.find(filter, options).toArray();
        for (const hit of [...stored, ...deleted]) found.add(hit.fingerprint);
      }
      return found;
    },

    async insertTransactions(transactions) {
      const { transactions: collection } = await store.collections();
      let inserted = 0;
      for (const chunk of chunks(transactions)) {
        try {
          inserted += (await collection.insertMany(chunk, { ordered: false })).insertedCount;
        } catch (error) {
          const clash =
            error instanceof MongoBulkWriteError &&
            [error.writeErrors].flat().every((failure) => failure.code === DUPLICATE_KEY);
          if (!clash) throw error;
          inserted += error.insertedCount;
        }
      }
      return inserted;
    },

    async importTransactions(userId, importId) {
      const { transactions } = await store.collections();
      return transactions
        .find({ userId, importId }, { projection: { _id: 0, transactionDate: 1 } })
        .toArray();
    },

    async deleteRows(userId, importId) {
      const { rows } = await store.collections();
      await rows.deleteMany({ importId, userId });
    },
  };
}
