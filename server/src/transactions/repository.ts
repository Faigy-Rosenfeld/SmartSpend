// Data access of the transactions API. Every query is scoped by userId (AI guide §3).

import { ObjectId, type Filter, type UpdateFilter } from "mongodb";
import { isDuplicateKey } from "../import/repository.js";
import type { ImportedTransactionDocument, ImportStore } from "../import/store.js";
import type { TransactionCursor } from "./cursor.js";

export interface TransactionFilter {
  month?: string;
  categoryId?: string;
  after?: TransactionCursor;
  limit: number;
}

export type CategoryFields = Pick<
  ImportedTransactionDocument,
  "categoryId" | "categorySource" | "needsReview"
>;

/** An absent part stays as it is; a null note removes the note. */
export interface TransactionEdit {
  category?: CategoryFields;
  note?: string | null;
}

export interface AppliedEdit {
  transaction: ImportedTransactionDocument;
  /**
   * Puts back each edited part that no later write has changed (ADR-0031), and updatedAt only when
   * nothing changed since this edit.
   */
  revert(): Promise<void>;
}

export interface TransactionsRepository {
  list(userId: ObjectId, filter: TransactionFilter): Promise<ImportedTransactionDocument[]>;
  findOne(userId: ObjectId, id: ObjectId): Promise<ImportedTransactionDocument | null>;
  /** Null when the user has no such transaction. */
  edit(
    userId: ObjectId,
    id: ObjectId,
    edit: TransactionEdit,
    updatedAt: Date,
  ): Promise<AppliedEdit | null>;
  /**
   * Writes the deletion record, then removes the transaction (ADR-0030 §8). False when this call
   * removed nothing.
   */
  remove(userId: ObjectId, transaction: ImportedTransactionDocument): Promise<boolean>;
}

// Dates are stored as YYYY-MM-DD, so a month is the string range of its first to its last possible day.
const monthRange = (month: string) => ({ $gte: `${month}-01`, $lte: `${month}-31` });

// A field given as undefined is removed from the document.
const toUpdate = (fields: object): UpdateFilter<ImportedTransactionDocument> => {
  const entries = Object.entries(fields);
  const set = entries.filter(([, value]) => value !== undefined);
  const unset = entries.filter(([, value]) => value === undefined);
  return {
    ...(set.length > 0 ? { $set: Object.fromEntries(set) } : {}),
    ...(unset.length > 0 ? { $unset: Object.fromEntries(unset.map(([key]) => [key, ""])) } : {}),
  };
};

const valuesOf = (document: ImportedTransactionDocument, fields: object): object =>
  Object.fromEntries(
    Object.keys(fields).map((key) => [key, document[key as keyof ImportedTransactionDocument]]),
  );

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

    async edit(userId, id, { category, note }, updatedAt) {
      const { transactions } = await store.collections();
      const categoryPart = category && { ...category, categoryChange: new ObjectId() };
      const notePart =
        note === undefined ? undefined : { note: note ?? undefined, noteChange: new ObjectId() };
      const written = { ...categoryPart, ...notePart, updatedAt };
      const before = await transactions.findOneAndUpdate({ _id: id, userId }, toUpdate(written), {
        returnDocument: "before",
      });
      if (!before) return null;

      const restore = async (filter: Filter<ImportedTransactionDocument>, fields: object) => {
        const previous = toUpdate(valuesOf(before, fields));
        const result = await transactions.updateOne({ _id: id, userId, ...filter }, previous);
        return result.matchedCount === 1;
      };

      return {
        transaction: { ...before, ...written },
        async revert() {
          // null also matches a document that has no token yet.
          const untouched = {
            categoryChange: categoryPart?.categoryChange ?? before.categoryChange ?? null,
            noteChange: notePart?.noteChange ?? before.noteChange ?? null,
          } as Filter<ImportedTransactionDocument>;
          if (await restore(untouched, written)) return;
          if (categoryPart) {
            await restore({ categoryChange: categoryPart.categoryChange }, categoryPart);
          }
          if (notePart) await restore({ noteChange: notePart.noteChange }, notePart);
        },
      };
    },

    async remove(userId, { _id, fingerprint, importId }) {
      const { transactions, deletions } = await store.collections();
      if (fingerprint !== undefined) {
        try {
          await deletions.insertOne({ _id: new ObjectId(), userId, fingerprint, importId });
        } catch (error) {
          if (!isDuplicateKey(error)) throw error;
        }
      }
      return (await transactions.deleteOne({ _id, userId })).deletedCount === 1;
    },
  };
}
