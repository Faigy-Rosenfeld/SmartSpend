import type { Collection, ObjectId } from "mongodb";
import type { DbAccess } from "../db.js";
import { memoizeAsync } from "../memoize-async.js";
import type { MatchType } from "./seed.js";

export const RULES_COLLECTION = "categorization_rules";

export interface RuleDocument {
  _id: ObjectId;
  userId: ObjectId;
  match: string;
  matchType: MatchType;
  categoryId: string;
  origin: "correction";
  createdAt: Date;
  updatedAt: Date;
}

export interface RulesStore {
  collection(): Promise<Collection<RuleDocument>>;
}

async function openCollection(database: DbAccess): Promise<Collection<RuleDocument>> {
  const db = await database.connect();
  const rules = db.collection<RuleDocument>(RULES_COLLECTION);
  await rules.createIndex({ userId: 1, match: 1, matchType: 1 }, { unique: true });
  return rules;
}

export function createRulesStore(database: DbAccess): RulesStore {
  return { collection: memoizeAsync(() => openCollection(database)) };
}
