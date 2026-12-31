// Collections of the imports API (ADR-0013 "What is stored", ADR-0018 §1 and §3). The raw file and
// its file name are never stored (AC-02.20); rejected rows hold only a row number and a reason.

import type { Collection, ObjectId } from "mongodb";
import type { DbAccess } from "../db.js";
import { memoizeAsync } from "../memoize-async.js";
import type { RowReason } from "./adapter.js";

export type ImportStatus = "previewed" | "completed" | "cancelled" | "expired";

export interface ImportSourceDocument {
  _id: ObjectId;
  userId: ObjectId;
  name: string;
  nameKey: string;
  provider: "isracard";
  createdAt: Date;
  updatedAt: Date;
}

export interface ImportCounts {
  totalRows: number;
  accepted: number;
  rejected: number;
  duplicates: number;
  imported: number;
}

export interface DateRange {
  from: string;
  to: string;
}

export interface StoredRejectedRow {
  rowNumber: number;
  reason: RowReason;
}

export interface ImportDocument {
  _id: ObjectId;
  userId: ObjectId;
  sourceId: ObjectId;
  status: ImportStatus;
  createdAt: Date;
  expiresAt: Date;
  committedAt?: Date;
  cancelledAt?: Date;
  dateRange: DateRange | null;
  counts: ImportCounts;
  rejectedRows: StoredRejectedRow[];
}

/** The normalized fields of one accepted row; shared by pending rows and transactions. */
export interface NormalizedRow {
  transactionDate: string;
  purchaseDate: string;
  description: string;
  amountMinor: number;
  currency: "ILS";
  reference?: string;
  originalAmountMinor?: number;
  originalCurrency?: string;
  installmentNumber: number | null;
  installmentCount: number | null;
  fingerprint: string;
}

export interface PendingRowDocument extends NormalizedRow {
  _id: ObjectId;
  importId: ObjectId;
  userId: ObjectId;
  rowNumber: number;
  isDuplicate: boolean;
  expiresAt: Date;
}

export interface ImportedTransactionDocument extends NormalizedRow {
  _id: ObjectId;
  userId: ObjectId;
  sourceId: ObjectId;
  importId: ObjectId;
  categoryId: string;
  categorySource: string;
  needsReview: boolean;
  note?: string;
  // Internal tokens of the last write of each editable part (ADR-0031); never returned by the API.
  categoryChange?: ObjectId;
  noteChange?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeletionDocument {
  _id: ObjectId;
  userId: ObjectId;
  fingerprint: string;
  importId: ObjectId;
}

export interface ImportCollections {
  sources: Collection<ImportSourceDocument>;
  imports: Collection<ImportDocument>;
  rows: Collection<PendingRowDocument>;
  transactions: Collection<ImportedTransactionDocument>;
  deletions: Collection<DeletionDocument>;
}

export interface ImportStore {
  collections(): Promise<ImportCollections>;
}

async function openCollections(database: DbAccess): Promise<ImportCollections> {
  const db = await database.connect();
  const collections: ImportCollections = {
    sources: db.collection("import_sources"),
    imports: db.collection("imports"),
    rows: db.collection("import_rows"),
    transactions: db.collection("transactions"),
    deletions: db.collection("transaction_deletions"),
  };
  await Promise.all([
    collections.sources.createIndex({ userId: 1, nameKey: 1 }, { unique: true }),
    collections.imports.createIndex({ userId: 1, createdAt: -1, _id: -1 }),
    collections.rows.createIndex({ importId: 1, rowNumber: 1 }),
    // Pending rows disappear 24 hours after upload (ADR-0013); lazy expiry deletes them earlier.
    collections.rows.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    // Race-safe commit: one transaction per fingerprint and user. Rows created elsewhere have none.
    collections.transactions.createIndex(
      { userId: 1, fingerprint: 1 },
      { unique: true, partialFilterExpression: { fingerprint: { $exists: true } } },
    ),
    collections.transactions.createIndex({ userId: 1, transactionDate: -1, _id: -1 }),
    collections.deletions.createIndex({ userId: 1, fingerprint: 1 }, { unique: true }),
  ]);
  return collections;
}

export function createImportStore(database: DbAccess): ImportStore {
  return { collections: memoizeAsync(() => openCollections(database)) };
}
