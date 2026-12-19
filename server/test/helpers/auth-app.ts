import type { FastifyInstance } from "fastify";
import { MongoClient } from "mongodb";
import { afterEach } from "vitest";
import type { UserView } from "../../src/auth/service.js";
import { API_PREFIX } from "../../src/app.js";
import { ARGON2_OPTIONS, createPasswordService } from "../../src/auth/passwords.js";
import { appRegistry, type TestAppOptions } from "./app.js";
import { createClient, type ApiClient, type ApiResponse, type CallOptions } from "./http.js";
import { sharedMongo } from "./mongo.js";

export const TEST_ARGON2_OPTIONS = { ...ARGON2_OPTIONS, memoryCost: 8, timeCost: 1 } as const;

export interface AuthAppOptions extends TestAppOptions {
  productionHashing?: boolean;
}

export const PASSWORD = "SYNTHETIC_PASSWORD";
export const AUTH = `${API_PREFIX}/auth`;

export interface AuthBody {
  token: string;
  user: UserView;
}

export type AuthResponseBody = AuthBody & Record<string, unknown>;

export const credentials = (index: number, overrides: Record<string, unknown> = {}) => ({
  email: `user${index}@example.test`,
  password: PASSWORD,
  client: "android",
  ...overrides,
});

export interface AuthHarness {
  app: FastifyInstance;
  client: ApiClient;
  mongoClient: MongoClient;
  dbName: string;
  register: (
    overrides?: Record<string, unknown>,
    options?: CallOptions,
  ) => Promise<ApiResponse<AuthResponseBody>>;
  login: (
    overrides?: Record<string, unknown>,
    options?: CallOptions,
  ) => Promise<ApiResponse<AuthResponseBody>>;
  me: (token: string) => Promise<ApiResponse<UserView>>;
}

export function useAuthApp() {
  const registry = appRegistry();
  const mongo = sharedMongo();

  afterEach(registry.closeAll);

  return async ({
    productionHashing = false,
    ...options
  }: AuthAppOptions = {}): Promise<AuthHarness> => {
    const dbName = mongo.database("auth_test");
    const mongoClient = new MongoClient(mongo.uri, { serverSelectionTimeoutMS: 2000 });
    const passwords = productionHashing
      ? {}
      : { passwords: createPasswordService(TEST_ARGON2_OPTIONS) };
    const app = await registry.ready({ mongoClient, dbName, ...passwords, ...options });
    const client = createClient(app);
    const defaults = credentials(1);
    return {
      app,
      client,
      mongoClient,
      dbName,
      register: (overrides, callOptions) =>
        client.call<AuthResponseBody>("POST", `${AUTH}/register`, {
          body: { ...defaults, ...overrides },
          ...callOptions,
        }),
      login: (overrides, callOptions) =>
        client.call<AuthResponseBody>("POST", `${AUTH}/login`, {
          body: { email: defaults.email, password: PASSWORD, client: "android", ...overrides },
          ...callOptions,
        }),
      me: (token) => client.call<UserView>("GET", `${AUTH}/me`, { token }),
    };
  };
}
