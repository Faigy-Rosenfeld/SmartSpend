import Fastify, { type FastifyInstance, type RouteHandlerMethod } from "fastify";
import { API_PREFIX } from "../../src/api-prefix.js";
import { createContractRoute } from "../../src/contract-route.js";
import { loadContract } from "../../src/contract.js";
import { registerErrorHandlers } from "../../src/errors.js";
import { createRequestValidation } from "../../src/request-validation.js";

export function buildContractApp(
  handlers: Record<string, RouteHandlerMethod>,
  contractUrl?: URL,
): FastifyInstance {
  const contract = loadContract(contractUrl);
  const validation = createRequestValidation(contract);
  const contractRoute = createContractRoute(contract, validation, async () => {});
  const app = Fastify({ logger: false });
  app.setValidatorCompiler(validation.validatorCompiler);
  registerErrorHandlers(app);
  app.register(
    (api, _options, done) => {
      for (const [operationId, handler] of Object.entries(handlers)) {
        api.route({ ...contractRoute(operationId), handler });
      }
      done();
    },
    { prefix: API_PREFIX },
  );
  return app;
}
