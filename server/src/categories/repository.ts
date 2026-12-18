import type { ObjectId } from "mongodb";
import type { CategoriesStore, CategoryDocument } from "./store.js";

export interface CategoriesRepository {
  listByUser(userId: ObjectId): Promise<CategoryDocument[]>;
}

export function createCategoriesRepository(store: CategoriesStore): CategoriesRepository {
  return {
    async listByUser(userId) {
      const { categories } = await store.collections();
      return categories.find({ userId }).sort({ _id: 1 }).toArray();
    },
  };
}
