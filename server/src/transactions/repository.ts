// Data access of the transactions API. Every query is scoped by userId (AI guide §3).

import type { Filter, ObjectId } from "mongodb";
import type { ImportedTransactionDocument, ImportStore } from "../import/store.js";
import type { TransactionCursor } from "./cursor.js";

export interface TransactionFilter {
  month?: string;
  categoryId?: string;
  after?: TransactionCursor;
  limit: number;
}

export interface CategoryState {
  categoryId: string;
  categorySource: string;
  needsReview: boolean;
  updatedAt: Date;
}

export interface TransactionsRepository {
  list(userId: ObjectId, filter: TransactionFilter): Promise<ImportedTransactionDocument[]>;
  findOne(userId: ObjectId, id: ObjectId): Promise<ImportedTransactionDocument | null>;
  /**
   * Sets the category state; returns the updated document, or null when nothing matched: the
   * transaction is gone or, when expectedUpdatedAt is given, its stored updatedAt differs.
   */
  setCategory(
    userId: ObjectId,
    id: ObjectId,
    state: CategoryState,
    expectedUpdatedAt?: Date,
  ): Promise<ImportedTransactionDocument | null>;
}

// Dates are stored as YYYY-MM-DD, so a month is the string range of its first to its last possible day.
const monthRange = (month: string) => ({ $gte: `${month}-01`, $lte: `${month}-31` });

export function createTransactionsRepository(store: ImportStore): TransactionsRepository {
  return {
    async list(userId, { month, categoryId, after, limit }) {
      const { transactions } = await store.collections();
      const conditions: Filter<ImportedTransactionDocument>[] = [{ userId }];
      if (month) conditions.push({ transactionDate: monthRange(month) });
      if (categoryId) conditions.push({ categoryId });
      if (after) {
        conditions.push({
          $or: [
            { transactionDate: { $lt: after.transactionDate } },
            { transactionDate: after.transactionDate, _id: { $lt: after.id } },
          ],
        });
      }
      return transactions
        .find({ $and: conditions })
        .sort({ transactionDate: -1, _id: -1 })
        .limit(limit)
        .toArray();
    },

    async findOne(userId, id) {
      const { transactions } = await store.collections();
      return transactions.findOne({ _id: id, userId });
    },

    async setCategory(userId, id, state, expectedUpdatedAt) {
      const { transactions } = await store.collections();
      return transactions.findOneAndUpdate(
        { _id: id, userId, ...(expectedUpdatedAt ? { updatedAt: expectedUpdatedAt } : {}) },
        { $set: state },
        { returnDocument: "after" },
      );
    },
  };
}
