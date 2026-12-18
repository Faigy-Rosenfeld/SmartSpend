import type { ObjectId } from "mongodb";

export type CategorySource = "rule" | "system" | "none";

export interface StageContext {
  userId: ObjectId;
  normalized: string;
}

export interface StageSuggestion {
  categoryId: string;
  categorySource: Exclude<CategorySource, "none">;
}

export interface CategorizationStage {
  suggest(context: StageContext): Promise<StageSuggestion | undefined>;
}

export const aiStubStage: CategorizationStage = {
  suggest: () => Promise.resolve(undefined),
};
