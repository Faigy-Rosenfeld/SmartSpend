import type { ObjectId } from "mongodb";
import type { Clock } from "../auth/sessions.js";
import { normalizeForCategorization } from "./normalize.js";
import type { RuleDocument, RulesStore } from "./rules-store.js";

export interface RulesRepository {
  findEqualsRules(userId: ObjectId, matches: string[]): Promise<RuleDocument[]>;
  saveRule(userId: ObjectId, description: string, categoryId: string): Promise<boolean>;
  deleteRule(userId: ObjectId, description: string): Promise<boolean>;
}

export function createRulesRepository(store: RulesStore, clock: Clock): RulesRepository {
  return {
    async findEqualsRules(userId, matches) {
      if (matches.length === 0) return [];
      const rules = await store.collection();
      return rules.find({ userId, matchType: "equals", match: { $in: matches } }).toArray();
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
