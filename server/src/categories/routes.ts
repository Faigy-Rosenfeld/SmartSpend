import type { FastifyRequest, RouteOptions } from "fastify";
import { requireAuth } from "../auth/authenticate.js";
import type { ContractRoute } from "../contract-route.js";
import type { CategoryService, CreateCategoryInput, UpdateCategoryInput } from "./service.js";

export interface CategoryRoutesDeps {
  service: CategoryService;
  contractRoute: ContractRoute;
}

const bodyOf = <T>(request: FastifyRequest): T => request.body as T;

const idOf = (request: FastifyRequest): string => (request.params as { id: string }).id;

const userIdOf = (request: FastifyRequest) => requireAuth(request).user._id;

export function categoryRoutes(deps: CategoryRoutesDeps): RouteOptions[] {
  const { service, contractRoute } = deps;

  return [
    {
      ...contractRoute("listCategories"),
      handler: async (request) => ({ items: await service.list(userIdOf(request)) }),
    },
    {
      ...contractRoute("createCategory"),
      handler: async (request, reply) =>
        reply
          .code(201)
          .send(await service.create(userIdOf(request), bodyOf<CreateCategoryInput>(request))),
    },
    {
      ...contractRoute("updateCategory"),
      handler: async (request) =>
        service.update(userIdOf(request), idOf(request), bodyOf<UpdateCategoryInput>(request)),
    },
    {
      ...contractRoute("deleteCategory"),
      handler: async (request, reply) => {
        await service.remove(userIdOf(request), idOf(request));
        return reply.code(204).send();
      },
    },
  ];
}
