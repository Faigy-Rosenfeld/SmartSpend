export const CATEGORY_COLORS = [
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "indigo",
  "purple",
  "pink",
  "grey",
] as const;

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export type CategoryType = "expense" | "income";

export interface SystemCategory {
  id: string;
  type: CategoryType;
  color: CategoryColor;
}

const system = (
  id: string,
  color: CategoryColor,
  type: CategoryType = "expense",
): SystemCategory => ({
  id,
  type,
  color,
});

export const SYSTEM_CATEGORIES: readonly SystemCategory[] = [
  system("housing_utilities", "indigo"),
  system("groceries", "green"),
  system("restaurants", "orange"),
  system("shopping", "pink"),
  system("transportation", "blue"),
  system("health", "red"),
  system("education", "purple"),
  system("insurance", "indigo"),
  system("entertainment", "amber"),
  system("travel", "teal"),
  system("income", "green", "income"),
  system("transfers", "grey"),
  system("fees", "red"),
  system("savings", "purple"),
  system("other", "grey"),
  system("uncategorized", "grey"),
];

const SYSTEM_CATEGORY_IDS: ReadonlySet<string> = new Set(
  SYSTEM_CATEGORIES.map((category) => category.id),
);

export const isSystemCategoryId = (id: string): boolean => SYSTEM_CATEGORY_IDS.has(id);
