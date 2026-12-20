import type { ObjectId } from "mongodb";
import type { Clock } from "../auth/sessions.js";
import type { CategoryService } from "../categories/service.js";
import type { CategoryType } from "../categories/system.js";
import {
  buildChange,
  buildDashboardMonth,
  type DashboardChange,
  type DashboardMonth,
} from "./calculate.js";
import { currentMonth, previousMonth } from "./months.js";
import type { DashboardRepository } from "./repository.js";

export interface DashboardView {
  current: DashboardMonth;
  previous: DashboardMonth;
  change: DashboardChange;
  firstMonth: string | null;
}

export interface DashboardService {
  get(userId: ObjectId, month?: string): Promise<DashboardView>;
}

export interface DashboardServiceDependencies {
  repository: DashboardRepository;
  categories: Pick<CategoryService, "list">;
  clock: Clock;
}

export function createDashboardService({
  repository,
  categories,
  clock,
}: DashboardServiceDependencies): DashboardService {
  return {
    async get(userId, requestedMonth) {
      const month = requestedMonth ?? currentMonth(clock());
      const before = previousMonth(month);
      const types = new Map(
        (await categories.list(userId)).map((category) => [category.id, category.type]),
      );
      const typeOf = (categoryId: string): CategoryType => types.get(categoryId) ?? "expense";
      const [currentSums, previousSums, firstDate] = await Promise.all([
        repository.categorySums(userId, month),
        repository.categorySums(userId, before),
        repository.firstTransactionDate(userId),
      ]);
      const current = buildDashboardMonth(month, currentSums, typeOf);
      const previous = buildDashboardMonth(before, previousSums, typeOf);
      return {
        current,
        previous,
        change: buildChange(current, previous),
        firstMonth: firstDate === null ? null : firstDate.slice(0, 7),
      };
    },
  };
}
