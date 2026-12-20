// Data access of the dashboard. Every query is scoped by userId (AI guide §3).

import type { ObjectId } from "mongodb";
import type { ImportStore } from "../import/store.js";
import type { CategorySum } from "./calculate.js";

export interface DashboardRepository {
  categorySums(userId: ObjectId, month: string): Promise<CategorySum[]>;
  /** The earliest transactionDate (YYYY-MM-DD) of the user, or null without transactions. */
  firstTransactionDate(userId: ObjectId): Promise<string | null>;
}

// Dates are stored as YYYY-MM-DD, so a month is the string range of its first to its last possible day.
const monthRange = (month: string) => ({ $gte: `${month}-01`, $lte: `${month}-31` });

export function createDashboardRepository(store: ImportStore): DashboardRepository {
  return {
    async categorySums(userId, month) {
      const { transactions } = await store.collections();
      const groups = await transactions
        .aggregate<{ _id: { categoryId: string; positive: boolean }; sumMinor: number }>([
          { $match: { userId, transactionDate: monthRange(month) } },
          {
            $group: {
              _id: { categoryId: "$categoryId", positive: { $gt: ["$amountMinor", 0] } },
              sumMinor: { $sum: "$amountMinor" },
            },
          },
        ])
        .toArray();
      return groups.map((group) => ({
        categoryId: group._id.categoryId,
        positive: group._id.positive,
        sumMinor: group.sumMinor,
      }));
    },

    async firstTransactionDate(userId) {
      const { transactions } = await store.collections();
      const first = await transactions.findOne(
        { userId },
        { sort: { transactionDate: 1 }, projection: { transactionDate: 1 } },
      );
      return first?.transactionDate ?? null;
    },
  };
}
