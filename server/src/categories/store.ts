import type { Collection, ObjectId } from "mongodb";
import type { DbAccess } from "../db.js";
import { RULES_COLLECTION } from "../categorization/rules-store.js";
import { memoizeAsync } from "../memoize-async.js";
import type { CategoryColor, CategoryType } from "./system.js";

export interface CategoryDocument {
  _id: ObjectId;
  userId: ObjectId;
  name: string;
  nameKey: string;
  type: CategoryType;
  color?: CategoryColor;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TransactionReference {
  userId: ObjectId;
  categoryId: string;
}

export interface RuleReference {
  userId: ObjectId;
  categoryId: string;
}

export interface CategoryCollections {
  categories: Collection<CategoryDocument>;
  transactions: Collection<TransactionReference>;
  rules: Collection<RuleReference>;
}

export interface CategoriesStore {
  collections(): Promise<CategoryCollections>;
}

export interface StoreLogger {
  error(details: object, message: string): void;
}

const DUPLICATE_KEY = 11000;

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (error as { code?: unknown }).code === DUPLICATE_KEY;

/**
 * Backs the service-level name check with a database rule (S1-29). When active duplicates already
 * exist the build fails: no data is changed, only a count is logged, and the app keeps running on
 * the service-level check (owner decision 2026-12-24). The build is retried on the next start.
 */
async function ensureNameIndex(
  categories: Collection<CategoryDocument>,
  logger: StoreLogger | undefined,
): Promise<void> {
  try {
    await categories.createIndex(
      { userId: 1, nameKey: 1 },
      { unique: true, partialFilterExpression: { archived: false } },
    );
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const duplicates = await categories
      .aggregate<{ count: number }>([
        { $match: { archived: false } },
        { $group: { _id: { userId: "$userId", nameKey: "$nameKey" }, count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        { $count: "count" },
      ])
      .toArray();
    logger?.error(
      { duplicateGroups: duplicates[0]?.count ?? 0 },
      "categories name index not created: active duplicate names exist; relying on the service check",
    );
  }
}

async function openCollections(
  database: DbAccess,
  logger: StoreLogger | undefined,
): Promise<CategoryCollections> {
  const db = await database.connect();
  const categories = db.collection<CategoryDocument>("categories");
  await categories.createIndex({ userId: 1 });
  await ensureNameIndex(categories, logger);
  return {
    categories,
    transactions: db.collection<TransactionReference>("transactions"),
    rules: db.collection<RuleReference>(RULES_COLLECTION),
  };
}

export function createCategoriesStore(database: DbAccess, logger?: StoreLogger): CategoriesStore {
  return { collections: memoizeAsync(() => openCollections(database, logger)) };
}
