import type { FastifyInstance } from "fastify";

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export interface ApiResponse<T = Record<string, unknown>> {
  status: number;
  body: T;
  headers: Record<string, unknown>;
}

export interface CallOptions {
  body?: unknown;
  token?: string;
  headers?: Record<string, string>;
  ip?: string;
  rawBody?: string;
}

export interface ApiClient {
  call: <T = Record<string, unknown>>(
    method: HttpMethod,
    url: string,
    options?: CallOptions,
  ) => Promise<ApiResponse<T>>;
}

const uniqueIp = (sequence: number): string =>
  `10.${Math.floor(sequence / 62500) % 250}.${Math.floor(sequence / 250) % 250}.${(sequence % 250) + 1}`;

export function createClient(app: FastifyInstance): ApiClient {
  let sequence = 0;
  return {
    async call<T>(method: HttpMethod, url: string, options: CallOptions = {}) {
      sequence += 1;
      const headers: Record<string, string> = { ...options.headers };
      if (options.token !== undefined) headers["authorization"] = `Bearer ${options.token}`;
      const hasBody = options.body !== undefined || options.rawBody !== undefined;
      if (hasBody) headers["content-type"] = "application/json";
      const response = await app.inject({
        method,
        url,
        headers,
        remoteAddress: options.ip ?? uniqueIp(sequence),
        ...(hasBody ? { payload: options.rawBody ?? JSON.stringify(options.body) } : {}),
      });
      const text = response.body;
      return {
        status: response.statusCode,
        body: (text ? JSON.parse(text) : undefined) as T,
        headers: response.headers,
      };
    },
  };
}
