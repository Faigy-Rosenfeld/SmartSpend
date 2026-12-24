import type { ObjectId } from "mongodb";
import { AppError } from "../errors.js";
import type { CategoriesStore, CategoryDocument } from "./store.js";

export interface CategoryChanges {
  name?: string;
  nameKey?: string;
  type?: CategoryDocument["type"];
  color?: CategoryDocument["color"];
  archived?: boolean;
  updatedAt: Date;
}

export interface CategoriesRepository {
  listByUser(userId: ObjectId): Promise<CategoryDocument[]>;
  countByUser(userId: ObjectId): Promise<number>;
  findOwned(userId: ObjectId, categoryId: ObjectId): Promise<CategoryDocument | null>;
  isNameTaken(userId: ObjectId, nameKey: string, exceptId?: ObjectId): Promise<boolean>;
  insert(category: CategoryDocument): Promise<void>;
  update(
    userId: ObjectId,
    categoryId: ObjectId,
    changes: CategoryChanges,
  ): Promise<CategoryDocument | null>;
  remove(userId: ObjectId, categoryId: ObjectId): Promise<void>;
  isUsedByTransactions(userId: ObjectId, categoryId: string): Promise<boolean>;
  removeRulesTargeting(userId: ObjectId, categoryId: string): Promise<void>;
}

const DUPLICATE_KEY = 11000;

// Only a duplicate-key error on the name index means the name is taken; anything else propagates.
async function mapDuplicateName<T>(operation: Promise<T>): Promise<T> {
  try {
    return await operation;
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === DUPLICATE_KEY) {
      throw new AppError({ status: 409, code: "CATEGORY_NAME_TAKEN" });
    }
    throw error;
  }
}

export function createCategoriesRepository(store: CategoriesStore): CategoriesRepository {
  return {
    async listByUser(userId) {
      const { categories } = await store.collections();
      return categories.find({ userId }).sort({ _id: 1 }).toArray();
    },

    async countByUser(userId) {
      const { categories } = await store.collections();
      return categories.countDocuments({ userId });
    },

    async findOwned(userId, categoryId) {
      const { categories } = await store.collections();
      return categories.findOne({ _id: categoryId, userId });
    },

    async isNameTaken(userId, nameKey, exceptId) {
      const { categories } = await store.collections();
      const match = await categories.findOne({
        userId,
        nameKey,
        archived: false,
        ...(exceptId === undefined ? {} : { _id: { $ne: exceptId } }),
      });
      return match !== null;
    },

    async insert(category) {
      const { categories } = await store.collections();
      await mapDuplicateName(categories.insertOne(category));
    },

    async update(userId, categoryId, changes) {
      const { categories } = await store.collections();
      return mapDuplicateName(
        categories.findOneAndUpdate(
          { _id: categoryId, userId },
          { $set: changes },
          { returnDocument: "after" },
        ),
      );
    },

    async remove(userId, categoryId) {
      const { categories } = await store.collections();
      await categories.deleteOne({ _id: categoryId, userId });
    },

    async isUsedByTransactions(userId, categoryId) {
      const { transactions } = await store.collections();
      return (await transactions.findOne({ userId, categoryId })) !== null;
    },

    async removeRulesTargeting(userId, categoryId) {
      const { rules } = await store.collections();
      await rules.deleteMany({ userId, categoryId });
    },
  };
}
