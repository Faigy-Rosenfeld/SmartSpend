// Import sources (ADR-0013 §Import sources, AC-02.15): create and list only; no rename or delete.

import { ObjectId } from "mongodb";
import type { Clock } from "../auth/sessions.js";
import { AppError } from "../errors.js";
import { parseObjectId } from "./ids.js";
import type { ImportsRepository } from "./repository.js";
import type { ImportSourceDocument } from "./store.js";

export const MAX_SOURCES = 20;

export interface SourceView {
  id: string;
  name: string;
  provider: "isracard";
  createdAt: Date;
}

export interface SourceService {
  list(userId: ObjectId): Promise<SourceView[]>;
  create(userId: ObjectId, name: string): Promise<SourceView>;
  /** The caller's source, or 404 IMPORT_SOURCE_NOT_FOUND for a malformed, unknown or foreign id. */
  requireOwned(userId: ObjectId, rawId: string): Promise<ImportSourceDocument>;
}

const toView = (source: ImportSourceDocument): SourceView => ({
  id: source._id.toHexString(),
  name: source.name,
  provider: source.provider,
  createdAt: source.createdAt,
});

const conflict = (code: "IMPORT_SOURCE_NAME_TAKEN" | "IMPORT_SOURCE_LIMIT_REACHED"): AppError =>
  new AppError({ status: 409, code });

export function createSourceService(repository: ImportsRepository, clock: Clock): SourceService {
  return {
    async list(userId) {
      return (await repository.listSources(userId)).map(toView);
    },

    async create(userId, name) {
      if ((await repository.countSources(userId)) >= MAX_SOURCES) {
        throw conflict("IMPORT_SOURCE_LIMIT_REACHED");
      }
      const now = clock();
      const source: ImportSourceDocument = {
        _id: new ObjectId(),
        userId,
        name,
        nameKey: name.toLowerCase(),
        provider: "isracard",
        createdAt: now,
        updatedAt: now,
      };
      if (!(await repository.insertSource(source))) throw conflict("IMPORT_SOURCE_NAME_TAKEN");
      return toView(source);
    },

    async requireOwned(userId, rawId) {
      const id = parseObjectId(rawId);
      const source = id && (await repository.findSource(userId, id));
      if (!source) throw new AppError({ status: 404, code: "IMPORT_SOURCE_NOT_FOUND" });
      return source;
    },
  };
}
