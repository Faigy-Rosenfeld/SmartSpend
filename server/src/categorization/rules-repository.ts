import type { ObjectId } from "mongodb";
import type { Clock } from "../auth/sessions.js";
import { normalizeForCategorization } from "./normalize.js";
import type { RuleDocument, RulesStore } from "./rules-store.js";

// MongoDB limits a query to 16 MB, so the names of one lookup are split into batches well under it.
const MAX_QUERY_NAME_BYTES = 8_000_000;
// More than what BSON adds to each name inside an array (type, index, length and terminator).
const NAME_OVERHEAD_BYTES = 16;

// A name larger than the budget gets a batch of its own.
function toBatches(names: Iterable<string>, maxBytes: number): string[][] {
  const batches: string[][] = [];
  let free = 0;
  for (const name of names) {
    const size = Buffer.byteLength(name) + NAME_OVERHEAD_BYTES;
    if (size > free) {
      batches.push([]);
      free = maxBytes;
    }
    batches.at(-1)?.push(name);
    free -= size;
  }
  return batches;
}

export interface RulesRepository {
  findEqualsRules(userId: ObjectId, matches: string[]): Promise<RuleDocument[]>;
  saveRule(userId: ObjectId, description: string, categoryId: string): Promise<boolean>;
  deleteRule(userId: ObjectId, description: string): Promise<boolean>;
}

export function createRulesRepository(
  store: RulesStore,
  clock: Clock,
  maxQueryBytes = MAX_QUERY_NAME_BYTES,
): RulesRepository {
  return {
    async findEqualsRules(userId, matches) {
      if (matches.length === 0) return [];
      const rules = await store.collection();
      const found: RuleDocument[] = [];
      // Each name is asked once, so a rule cannot come back from two batches.
      for (const batch of toBatches(new Set(matches), maxQueryBytes)) {
        const query = { userId, matchType: "equals" as const, match: { $in: batch } };
        for (const rule of await rules.find(query).toArray()) found.push(rule);
      }
      return found;
    },

    async saveRule(userId, description, categoryId) {
      const match = normalizeForCategorization(description);
      if (match === "") return false;
      const rules = await store.collection();
      const now = clock();
      await rules.updateOne(
        { userId, match, matchType: "equals" },
        {
          $set: { categoryId, updatedAt: now },
          $setOnInsert: { origin: "correction", createdAt: now },
        },
        { upsert: true },
      );
      return true;
    },

    async deleteRule(userId, description) {
      const match = normalizeForCategorization(description);
      if (match === "") return false;
      const rules = await store.collection();
      const result = await rules.deleteOne({ userId, match, matchType: "equals" });
      return result.deletedCount > 0;
    },
  };
}
