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

async function openCollections(database: DbAccess): Promise<CategoryCollections> {
  const db = await database.connect();
  const categories = db.collection<CategoryDocument>("categories");
  await categories.createIndex({ userId: 1 });
  return {
    categories,
    transactions: db.collection<TransactionReference>("transactions"),
    rules: db.collection<RuleReference>(RULES_COLLECTION),
  };
}

export function createCategoriesStore(database: DbAccess): CategoriesStore {
  return { collections: memoizeAsync(() => openCollections(database)) };
}
