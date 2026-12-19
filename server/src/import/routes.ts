import type { FastifyInstance, FastifyRequest, RouteOptions } from "fastify";
import { requireAuth } from "../auth/authenticate.js";
import type { ContractRoute } from "../contract-route.js";
import { createRateLimiter, type LimitRule } from "../rate-limit.js";
import type { HistoryQuery, ImportService } from "./service.js";
import type { SourceService } from "./sources.js";
import { DRAIN_MAX_MS, readUpload } from "./upload.js";

export interface ImportRoutesDeps {
  app: FastifyInstance;
  sources: SourceService;
  imports: ImportService;
  contractRoute: ContractRoute;
  drainMaxMs?: number;
}

const HOUR_MS = 60 * 60 * 1000;
export const UPLOADS_PER_HOUR = 20;

// Every authenticated upload attempt counts, rejected files included (pm recommendation, AC-02.11).
const UPLOAD_RULES: readonly LimitRule[] = [
  {
    max: UPLOADS_PER_HOUR,
    windowMs: HOUR_MS,
    key: (request) => `import-upload:user:${requireAuth(request).user._id.toHexString()}`,
  },
];

const userIdOf = (request: FastifyRequest) => requireAuth(request).user._id;

const idOf = (request: FastifyRequest): string => (request.params as { id: string }).id;

export function importRoutes(deps: ImportRoutesDeps): RouteOptions[] {
  const { app, sources, imports, contractRoute } = deps;
  const limitUploads = createRateLimiter(app, UPLOAD_RULES);

  return [
    {
      ...contractRoute("listImportSources"),
      handler: async (request) => ({ items: await sources.list(userIdOf(request)) }),
    },
    {
      ...contractRoute("createImportSource"),
      handler: async (request, reply) =>
        reply
          .code(201)
          .send(await sources.create(userIdOf(request), (request.body as { name: string }).name)),
    },
    {
      ...contractRoute("uploadImport"),
      preHandler: limitUploads,
      handler: async (request, reply) => {
        const { file, sourceId } = await readUpload(request, deps.drainMaxMs ?? DRAIN_MAX_MS);
        return reply.code(201).send(await imports.upload(userIdOf(request), sourceId, file));
      },
    },
    {
      ...contractRoute("listImports"),
      handler: (request) => imports.list(userIdOf(request), request.query as HistoryQuery),
    },
    {
      ...contractRoute("getImport"),
      handler: (request) => imports.get(userIdOf(request), idOf(request)),
    },
    {
      ...contractRoute("cancelImport"),
      handler: (request) => imports.cancel(userIdOf(request), idOf(request)),
    },
    {
      ...contractRoute("commitImport"),
      handler: (request) => imports.commit(userIdOf(request), idOf(request)),
    },
  ];
}
