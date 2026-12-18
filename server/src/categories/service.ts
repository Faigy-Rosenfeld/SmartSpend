import type { ObjectId } from "mongodb";
import type { CategoriesRepository } from "./repository.js";
import type { CategoryDocument } from "./store.js";
import {
  SYSTEM_CATEGORIES,
  type CategoryColor,
  type CategoryType,
  type SystemCategory,
} from "./system.js";

export const CUSTOM_ID_PREFIX = "c_";

export interface CategoryView {
  id: string;
  kind: "system" | "custom";
  type: CategoryType;
  name?: string;
  color?: CategoryColor;
  archived: boolean;
}

export interface CategoryService {
  list(userId: ObjectId): Promise<CategoryView[]>;
}

const toSystemView = (category: SystemCategory): CategoryView => ({
  id: category.id,
  kind: "system",
  type: category.type,
  color: category.color,
  archived: false,
});

export const toCustomView = (category: CategoryDocument): CategoryView => ({
  id: `${CUSTOM_ID_PREFIX}${category._id.toHexString()}`,
  kind: "custom",
  type: category.type,
  name: category.name,
  ...(category.color === undefined ? {} : { color: category.color }),
  archived: category.archived,
});

export function createCategoryService(repository: CategoriesRepository): CategoryService {
  return {
    async list(userId) {
      const custom = await repository.listByUser(userId);
      return [...SYSTEM_CATEGORIES.map(toSystemView), ...custom.map(toCustomView)];
    },
  };
}
