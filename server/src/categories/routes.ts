import type { RouteOptions } from "fastify";
import { requireAuth } from "../auth/authenticate.js";
import type { ContractRoute } from "../contract-route.js";
import type { CategoryService } from "./service.js";

export interface CategoryRoutesDeps {
  service: CategoryService;
  contractRoute: ContractRoute;
}

export function categoryRoutes(deps: CategoryRoutesDeps): RouteOptions[] {
  const { service, contractRoute } = deps;

  return [
    {
      ...contractRoute("listCategories"),
      handler: async (request) => ({ items: await service.list(requireAuth(request).user._id) }),
    },
  ];
}
