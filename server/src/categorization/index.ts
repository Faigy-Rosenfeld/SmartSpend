import type { Clock } from "../auth/sessions.js";
import type { CategoryService } from "../categories/service.js";
import type { DbAccess } from "../db.js";
import { createCategorizer, type Categorizer } from "./pipeline.js";
import { createRulesRepository, type RulesRepository } from "./rules-repository.js";
import { createRulesStore } from "./rules-store.js";

export interface Categorization {
  categorizer: Categorizer;
  rules: RulesRepository;
}

export function createCategorization(
  database: DbAccess,
  categories: Pick<CategoryService, "findVisible">,
  clock: Clock,
): Categorization {
  const rules = createRulesRepository(createRulesStore(database), clock);
  return { rules, categorizer: createCategorizer({ rules, categories }) };
}

export type { Categorizer, RowCategorization, RowToCategorize } from "./pipeline.js";
export type { RulesRepository } from "./rules-repository.js";
export { normalizeForCategorization } from "./normalize.js";
