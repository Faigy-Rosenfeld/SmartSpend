import { ObjectId } from "mongodb";
import { AppError } from "../errors.js";
import type { Clock } from "../auth/sessions.js";
import type { CategoriesRepository, CategoryChanges } from "./repository.js";
import type { CategoryDocument } from "./store.js";
import {
  SYSTEM_CATEGORIES,
  isSystemCategoryId,
  type CategoryColor,
  type CategoryType,
  type SystemCategory,
} from "./system.js";

export const CUSTOM_ID_PREFIX = "c_";
export const MAX_CUSTOM_CATEGORIES = 50;

const CUSTOM_ID_PATTERN = /^c_([0-9a-f]{24})$/;

export interface CategoryView {
  id: string;
  kind: "system" | "custom";
  type: CategoryType;
  name?: string;
  color?: CategoryColor;
  archived: boolean;
}

export interface CreateCategoryInput {
  name: string;
  type: CategoryType;
  color?: CategoryColor;
}

export interface UpdateCategoryInput {
  name?: string;
  type?: CategoryType;
  color?: CategoryColor;
  archived?: boolean;
}

export interface CategoryService {
  list(userId: ObjectId): Promise<CategoryView[]>;
  create(userId: ObjectId, input: CreateCategoryInput): Promise<CategoryView>;
  update(userId: ObjectId, id: string, input: UpdateCategoryInput): Promise<CategoryView>;
  remove(userId: ObjectId, id: string): Promise<void>;
  findVisible(userId: ObjectId, id: string): Promise<CategoryView | undefined>;
  isUsed(userId: ObjectId, id: string): Promise<boolean>;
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

const parseCustomId = (id: string): ObjectId | undefined => {
  const hex = CUSTOM_ID_PATTERN.exec(id)?.[1];
  return hex === undefined ? undefined : ObjectId.createFromHexString(hex);
};

const notFound = (): AppError => new AppError({ status: 404, code: "CATEGORY_NOT_FOUND" });

const conflict = (code: "CATEGORY_NAME_TAKEN" | "CATEGORY_LIMIT_REACHED" | "CATEGORY_IN_USE") =>
  new AppError({ status: 409, code });

const nameKeyOf = (name: string): string => name.toLowerCase();

const definedOnly = <T extends object>(values: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;

export function createCategoryService(
  repository: CategoriesRepository,
  clock: Clock,
): CategoryService {
  const requireOwned = async (userId: ObjectId, id: string): Promise<CategoryDocument> => {
    if (isSystemCategoryId(id)) throw new AppError({ status: 403, code: "CATEGORY_READ_ONLY" });
    const categoryId = parseCustomId(id);
    const category = categoryId && (await repository.findOwned(userId, categoryId));
    if (!category) throw notFound();
    return category;
  };

  return {
    async list(userId) {
      const custom = await repository.listByUser(userId);
      return [...SYSTEM_CATEGORIES.map(toSystemView), ...custom.map(toCustomView)];
    },

    async create(userId, input) {
      if ((await repository.countByUser(userId)) >= MAX_CUSTOM_CATEGORIES) {
        throw conflict("CATEGORY_LIMIT_REACHED");
      }
      const nameKey = nameKeyOf(input.name);
      if (await repository.isNameTaken(userId, nameKey)) throw conflict("CATEGORY_NAME_TAKEN");
      const now = clock();
      const category: CategoryDocument = {
        _id: new ObjectId(),
        userId,
        name: input.name,
        nameKey,
        type: input.type,
        ...(input.color === undefined ? {} : { color: input.color }),
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await repository.insert(category);
      return toCustomView(category);
    },

    async update(userId, id, input) {
      const current = await requireOwned(userId, id);
      const archived = input.archived ?? current.archived;
      const nameKey = nameKeyOf(input.name ?? current.name);
      const checksName = input.name !== undefined || input.archived === false;
      if (checksName && !archived && (await repository.isNameTaken(userId, nameKey, current._id))) {
        throw conflict("CATEGORY_NAME_TAKEN");
      }
      const changes: CategoryChanges = {
        ...definedOnly({ ...input, ...(input.name === undefined ? {} : { nameKey }) }),
        updatedAt: clock(),
      };
      const updated = await repository.update(userId, current._id, changes);
      if (!updated) throw notFound();
      return toCustomView(updated);
    },

    async remove(userId, id) {
      const current = await requireOwned(userId, id);
      if (await repository.isUsedByTransactions(userId, id)) throw conflict("CATEGORY_IN_USE");
      await repository.remove(userId, current._id);
      await repository.removeRulesTargeting(userId, id);
    },

    async findVisible(userId, id) {
      const system = SYSTEM_CATEGORIES.find((category) => category.id === id);
      if (system) return toSystemView(system);
      const categoryId = parseCustomId(id);
      const custom = categoryId && (await repository.findOwned(userId, categoryId));
      return custom ? toCustomView(custom) : undefined;
    },

    isUsed: (userId, id) => repository.isUsedByTransactions(userId, id),
  };
}
