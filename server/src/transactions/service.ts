import type { FastifyBaseLogger } from "fastify";
import type { ObjectId } from "mongodb";
import { AppError } from "../errors.js";
import type { Clock } from "../auth/sessions.js";
import type { CategoryService } from "../categories/service.js";
import type { RulesRepository } from "../categorization/index.js";
import { parseObjectId } from "../import/ids.js";
import type { ImportedTransactionDocument } from "../import/store.js";
import {
  decodeTransactionCursor,
  encodeTransactionCursor,
  type TransactionCursor,
} from "./cursor.js";
import type { TransactionsRepository } from "./repository.js";

export interface TransactionQuery {
  month?: string;
  categoryId?: string;
  cursor?: string;
  limit: number;
}

export interface TransactionView {
  id: string;
  transactionDate: string;
  description: string;
  amountMinor: number;
  currency: string;
  originalAmountMinor?: number;
  originalCurrency?: string;
  categoryId: string;
  categorySource: string;
  needsReview: boolean;
  note?: string;
  sourceId: string;
  importId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionPage {
  items: TransactionView[];
  nextCursor: string | null;
}

/** At least one is present (the contract); a null note removes the note. */
export interface TransactionCorrection {
  categoryId?: string;
  note?: string | null;
}

export interface TransactionService {
  list(userId: ObjectId, query: TransactionQuery): Promise<TransactionPage>;
  correct(
    userId: ObjectId,
    id: string,
    correction: TransactionCorrection,
  ): Promise<TransactionView>;
  remove(userId: ObjectId, id: string): Promise<void>;
}

export interface TransactionServiceDependencies {
  repository: TransactionsRepository;
  categories: Pick<CategoryService, "findVisible">;
  rules: Pick<RulesRepository, "saveRule" | "deleteRule">;
  clock: Clock;
  logger: Pick<FastifyBaseLogger, "error">;
}

const UNCATEGORIZED = "uncategorized";

export const toTransactionView = (doc: ImportedTransactionDocument): TransactionView => ({
  id: doc._id.toHexString(),
  transactionDate: doc.transactionDate,
  description: doc.description,
  amountMinor: doc.amountMinor,
  currency: doc.currency,
  ...(doc.originalAmountMinor === undefined
    ? {}
    : { originalAmountMinor: doc.originalAmountMinor }),
  ...(doc.originalCurrency === undefined ? {} : { originalCurrency: doc.originalCurrency }),
  categoryId: doc.categoryId,
  categorySource: doc.categorySource,
  needsReview: doc.needsReview,
  ...(doc.note === undefined ? {} : { note: doc.note }),
  sourceId: doc.sourceId.toHexString(),
  importId: doc.importId.toHexString(),
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
});

const categoryNotFound = (): AppError => new AppError({ status: 404, code: "CATEGORY_NOT_FOUND" });

const transactionNotFound = (): AppError =>
  new AppError({ status: 404, code: "TRANSACTION_NOT_FOUND" });

// Only the transaction id and the error class and code are logged: never the description,
// category, note, user or stack (AC-09.4, AC-09.5).
const rollbackFailureFields = (id: ObjectId, error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return {
    transactionId: id.toHexString(),
    errorClass: error instanceof Error ? error.constructor.name : typeof error,
    ...(typeof code === "string" || typeof code === "number" ? { errorCode: code } : {}),
  };
};

export function createTransactionService(deps: TransactionServiceDependencies): TransactionService {
  const { repository, categories, rules, clock, logger } = deps;

  const requireVisible = async (userId: ObjectId, categoryId: string) => {
    const category = await categories.findVisible(userId, categoryId);
    if (!category) throw categoryNotFound();
    return category;
  };

  const requireOwned = async (userId: ObjectId, rawId: string) => {
    const id = parseObjectId(rawId);
    const found = id && (await repository.findOne(userId, id));
    if (!found) throw transactionNotFound();
    return found;
  };

  const requireUsable = async (userId: ObjectId, categoryId: string) => {
    const category = await requireVisible(userId, categoryId);
    if (category.archived) throw new AppError({ status: 409, code: "CATEGORY_ARCHIVED" });
  };

  const syncRule = (userId: ObjectId, description: string, categoryId: string) =>
    categoryId === UNCATEGORIZED
      ? rules.deleteRule(userId, description)
      : rules.saveRule(userId, description, categoryId);

  return {
    async list(userId, query) {
      if (query.categoryId !== undefined) await requireVisible(userId, query.categoryId);
      const after: TransactionCursor | undefined = query.cursor
        ? decodeTransactionCursor(query.cursor)
        : undefined;
      const found = await repository.list(userId, {
        ...(query.month === undefined ? {} : { month: query.month }),
        ...(query.categoryId === undefined ? {} : { categoryId: query.categoryId }),
        ...(after ? { after } : {}),
        limit: query.limit + 1,
      });
      const page = found.slice(0, query.limit);
      const last = page[page.length - 1];
      return {
        items: page.map(toTransactionView),
        nextCursor:
          found.length > query.limit && last
            ? encodeTransactionCursor({ transactionDate: last.transactionDate, id: last._id })
            : null,
      };
    },

    async correct(userId, rawId, { categoryId, note }) {
      const current = await requireOwned(userId, rawId);
      const id = current._id;
      if (categoryId !== undefined) await requireUsable(userId, categoryId);

      const applied = await repository.edit(
        userId,
        id,
        {
          ...(categoryId === undefined
            ? {}
            : { category: { categoryId, categorySource: "user", needsReview: false } }),
          ...(note === undefined ? {} : { note }),
        },
        clock(),
      );
      if (!applied) throw transactionNotFound();
      if (categoryId !== undefined) {
        try {
          await syncRule(userId, current.description, categoryId);
        } catch (error) {
          // The rule is the second write; put the transaction back so neither change stays alone.
          await applied.revert().catch((rollbackError: unknown) => {
            logger.error(rollbackFailureFields(id, rollbackError), "correction rollback failed");
          });
          throw error;
        }
      }
      return toTransactionView(applied.transaction);
    },

    async remove(userId, rawId) {
      const current = await requireOwned(userId, rawId);
      if (!(await repository.remove(userId, current))) throw transactionNotFound();
    },
  };
}
