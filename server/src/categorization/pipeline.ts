import type { ObjectId } from "mongodb";
import type { CategoryService } from "../categories/service.js";
import { findMerchantMatch, isTransferKeyword } from "./matching.js";
import { normalizeForCategorization } from "./normalize.js";
import type { RulesRepository } from "./rules-repository.js";
import {
  MERCHANT_ENTRIES,
  TRANSFER_KEYWORDS,
  type MerchantEntry,
  type TransferKeyword,
} from "./seed.js";
import {
  aiStubStage,
  type CategorizationStage,
  type CategorySource,
  type StageContext,
  type StageSuggestion,
} from "./stages.js";

export interface RowToCategorize {
  description: string;
  amount: number | string;
}

export interface RowCategorization {
  categoryId: string;
  categorySource: CategorySource;
  needsReview: boolean;
}

export interface Categorizer {
  categorizeRows(userId: ObjectId, rows: readonly RowToCategorize[]): Promise<RowCategorization[]>;
}

export interface CategorizerDependencies {
  rules: RulesRepository;
  categories: Pick<CategoryService, "findVisible">;
  merchants?: readonly MerchantEntry[];
  transferKeywords?: readonly TransferKeyword["match"][];
  ai?: CategorizationStage;
}

const UNCATEGORIZED: RowCategorization = {
  categoryId: "uncategorized",
  categorySource: "none",
  needsReview: true,
};

export function createCategorizer(deps: CategorizerDependencies): Categorizer {
  const merchants = deps.merchants ?? MERCHANT_ENTRIES;
  const transferKeywords = deps.transferKeywords ?? TRANSFER_KEYWORDS;
  const ai = deps.ai ?? aiStubStage;

  const usableRuleTargets = async (userId: ObjectId, categoryIds: string[]) => {
    const usable = new Set<string>();
    for (const categoryId of new Set(categoryIds)) {
      const category = await deps.categories.findVisible(userId, categoryId);
      if (category && !category.archived) usable.add(categoryId);
    }
    return usable;
  };

  const ruleStage = async (userId: ObjectId, normalized: string[]) => {
    const rules = await deps.rules.findEqualsRules(userId, [...new Set(normalized)]);
    const usable = await usableRuleTargets(
      userId,
      rules.map((rule) => rule.categoryId),
    );
    return new Map(
      rules.filter((rule) => usable.has(rule.categoryId)).map((rule) => [rule.match, rule]),
    );
  };

  const systemStage: CategorizationStage = {
    suggest({ normalized }: StageContext) {
      let suggestion: StageSuggestion | undefined;
      if (isTransferKeyword(normalized, transferKeywords)) {
        suggestion = { categoryId: "transfers", categorySource: "system" };
      } else {
        const merchant = findMerchantMatch(normalized, merchants);
        if (merchant) suggestion = { categoryId: merchant.category, categorySource: "system" };
      }
      return Promise.resolve(suggestion);
    },
  };

  return {
    async categorizeRows(userId, rows) {
      const normalized = rows.map((row) => normalizeForCategorization(row.description));
      const rules = await ruleStage(userId, normalized);
      const results: RowCategorization[] = [];
      for (const value of normalized) {
        const rule = rules.get(value);
        const suggestion: StageSuggestion | undefined = rule
          ? { categoryId: rule.categoryId, categorySource: "rule" }
          : value === ""
            ? undefined
            : ((await systemStage.suggest({ userId, normalized: value })) ??
              (await ai.suggest({ userId, normalized: value })));
        results.push(suggestion ? { ...suggestion, needsReview: false } : UNCATEGORIZED);
      }
      return results;
    },
  };
}
