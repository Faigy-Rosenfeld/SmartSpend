import type { FastifyRequest, RouteOptions } from "fastify";
import { requireAuth } from "../auth/authenticate.js";
import type { ContractRoute } from "../contract-route.js";
import type { TransactionQuery, TransactionService } from "./service.js";

export interface TransactionRoutesDeps {
  service: TransactionService;
  contractRoute: ContractRoute;
}

const userIdOf = (request: FastifyRequest) => requireAuth(request).user._id;

const idOf = (request: FastifyRequest): string => (request.params as { id: string }).id;

export function transactionRoutes({
  service,
  contractRoute,
}: TransactionRoutesDeps): RouteOptions[] {
  return [
    {
      ...contractRoute("listTransactions"),
      handler: (request) => service.list(userIdOf(request), request.query as TransactionQuery),
    },
    {
      ...contractRoute("correctTransactionCategory"),
      handler: (request) =>
        service.correct(
          userIdOf(request),
          idOf(request),
          (request.body as { categoryId: string }).categoryId,
        ),
    },
    {
      ...contractRoute("deleteTransaction"),
      handler: async (request, reply) => {
        await service.remove(userIdOf(request), idOf(request));
        return reply.code(204).send();
      },
    },
  ];
}
