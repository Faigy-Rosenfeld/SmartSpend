import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  clearToken,
  errorMessage,
  hasToken,
  onSessionExpired,
  request,
  setToken,
} from "../src/api/client";
import { he } from "../src/i18n/he";
import "../src/i18n";

const fetchMock = vi.fn();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sentHeaders(): Record<string, string> {
  const init = fetchMock.mock.calls.at(-1)?.[1] as RequestInit;
  return init.headers as Record<string, string>;
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  clearToken();
});
afterEach(() => vi.unstubAllGlobals());

describe("bearer token (AC-W8)", () => {
  it("sends Authorization only while a token is set, and no X-App-Version", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(200, { status: "ok" })));
    await request("GET", "/health");
    expect(sentHeaders().Authorization).toBeUndefined();
    setToken("synthetic-token");
    await request("GET", "/health");
    expect(sentHeaders().Authorization).toBe("Bearer synthetic-token");
    expect(sentHeaders()["X-App-Version"]).toBeUndefined();
    clearToken();
    await request("GET", "/health");
    expect(sentHeaders().Authorization).toBeUndefined();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/health");
  });
});

describe("token in memory only (AC-W9)", () => {
  it("never touches storage or cookies", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    fetchMock.mockImplementation(() => Promise.resolve(json(200, {})));
    setToken("synthetic-token");
    await request("GET", "/health");
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
    setItem.mockRestore();
  });
});

describe("error envelope (AC-W10, AC-W11, AC-W12)", () => {
  it("AC-W10: 409 EMAIL_ALREADY_REGISTERED", async () => {
    fetchMock.mockResolvedValue(
      json(409, { code: "EMAIL_ALREADY_REGISTERED", message: "Taken", details: [] }),
    );
    const error = await failure(request("POST", "/auth/register", {}));
    expect([error.status, error.code, error.details]).toEqual([
      409,
      "EMAIL_ALREADY_REGISTERED",
      [],
    ]);
  });

  it("AC-W10: 400 VALIDATION_FAILED keeps field details", async () => {
    const details = [{ field: "password", code: "TOO_SHORT" }];
    fetchMock.mockResolvedValue(json(400, { code: "VALIDATION_FAILED", message: "Bad", details }));
    const error = await failure(request("POST", "/auth/register", {}));
    expect([error.status, error.code, error.details]).toEqual([400, "VALIDATION_FAILED", details]);
    expect(errorMessage(error)).not.toBe("Bad");
  });

  it("AC-W11: unknown code gives an ApiError and the generic Hebrew text; known code too", async () => {
    fetchMock.mockResolvedValue(json(400, { code: "SOMETHING_NEW", message: "x", details: [] }));
    const error = await failure(request("GET", "/x"));
    expect(error.code).toBe("SOMETHING_NEW");
    expect(errorMessage(error)).toBe("אירעה שגיאה. נסו שוב");
    expect(errorMessage(error)).toBe(he.errorGeneric);
    expect(errorMessage(new ApiError(404, "NOT_FOUND", [], "m"))).toBe(he.errorGeneric);
  });

  it("AC-W12/AC-A4: HTML 502, empty 500 and a body without code are generic", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>Bad Gateway</html>", { status: 502 }));
    const html = await failure(request("GET", "/x"));
    expect(html.status).toBe(502);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    const empty = await failure(request("GET", "/x"));
    fetchMock.mockResolvedValueOnce(json(500, { message: "no code" }));
    const noCode = await failure(request("GET", "/x"));
    for (const error of [html, empty, noCode]) {
      expect(error.code).toBe("GENERIC");
      expect(errorMessage(error)).toBe(he.errorGeneric);
      expect(error.message).not.toContain("Bad Gateway");
    }
  });

  it("AC-A4: a network failure (status 0) maps to the network text, not the generic one", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const network = await failure(request("GET", "/x"));
    expect([network.status, network.code]).toEqual([0, "GENERIC"]);
    expect(errorMessage(network)).toBe(he.errorNetwork);
  });

  it("AC-W12: a 204 returns without a JSON error", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(request("POST", "/auth/logout")).resolves.toBeUndefined();
  });
});

describe("per-code messages (AC-A4)", () => {
  const rows: [string, string][] = [
    ["VALIDATION_FAILED", he.errorValidation],
    ["AUTH_UNAUTHENTICATED", he.errorUnauthenticated],
    ["AUTH_INVALID_CREDENTIALS", he.errorInvalidCredentials],
    ["EMAIL_ALREADY_REGISTERED", he.errorEmailTaken],
    ["RATE_LIMITED", he.errorRateLimited],
    ["INTERNAL_ERROR", he.errorInternal],
    ["SERVICE_UNAVAILABLE", he.errorServiceUnavailable],
    ["APP_UPDATE_REQUIRED", he.errorAppUpdateRequired],
    ["FORBIDDEN", he.errorGeneric],
    ["SOMETHING_NEW", he.errorGeneric],
    ["GENERIC", he.errorGeneric],
  ];
  it.each(rows)("%s", (code, text) => {
    expect(errorMessage(new ApiError(400, code, [], "m"))).toBe(text);
  });

  it("RATE_LIMITED with Retry-After names the seconds; a non-ApiError is generic", () => {
    const error = new ApiError(429, "RATE_LIMITED", [], "m", 30);
    expect(errorMessage(error)).toBe("בוצעו יותר מדי ניסיונות. נסו שוב בעוד 30 שניות");
    expect(errorMessage(new Error("x"))).toBe(he.errorGeneric);
  });
});

describe("Retry-After (AC-A6)", () => {
  async function retryAfter(header: string | null): Promise<number | undefined> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (header !== null) headers["Retry-After"] = header;
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "RATE_LIMITED", message: "m", details: [] }), {
        status: 429,
        headers,
      }),
    );
    return (await failure(request("POST", "/auth/login", {}))).retryAfterSeconds;
  }

  it("is a positive integer, otherwise undefined", async () => {
    expect(await retryAfter("30")).toBe(30);
    expect(await retryAfter(null)).toBeUndefined();
    expect(await retryAfter("abc")).toBeUndefined();
    expect(await retryAfter("0")).toBeUndefined();
  });
});

describe("2xx bodies (AC-A15)", () => {
  it("a non-JSON 200 is a generic ApiError; 204 and an empty 200 return undefined", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    const error = await failure(request("GET", "/x"));
    expect([error.status, error.code]).toEqual([200, "GENERIC"]);
    expect(errorMessage(error)).toBe(he.errorGeneric);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(request("GET", "/x")).resolves.toBeUndefined();
    fetchMock.mockResolvedValueOnce(new Response("", { status: 200 }));
    await expect(request("GET", "/x")).resolves.toBeUndefined();
  });
});

describe("401 ends the session (AC-A9)", () => {
  const unauthenticated = () =>
    json(401, { code: "AUTH_UNAUTHENTICATED", message: "m", details: [] });

  it("clears the current token once and calls the listener", async () => {
    const listener = vi.fn();
    onSessionExpired(listener);
    setToken("synthetic-token");
    fetchMock.mockResolvedValueOnce(unauthenticated());
    await failure(request("GET", "/auth/me"));
    expect(hasToken()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    onSessionExpired(null);
  });

  it("does not for logout, for a call without a token, for another code, or for a late 401", async () => {
    const listener = vi.fn();
    onSessionExpired(listener);
    setToken("old");
    fetchMock.mockResolvedValueOnce(unauthenticated());
    await failure(request("POST", "/auth/logout"));
    expect(hasToken()).toBe(true);
    fetchMock.mockResolvedValueOnce(
      json(401, { code: "AUTH_INVALID_CREDENTIALS", message: "m", details: [] }),
    );
    await failure(request("POST", "/auth/login", {}));
    expect(hasToken()).toBe(true);
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
    const late = failure(request("GET", "/auth/me"));
    setToken("new");
    answer(unauthenticated());
    await late;
    expect(hasToken()).toBe(true);
    clearToken();
    fetchMock.mockResolvedValueOnce(unauthenticated());
    await failure(request("GET", "/auth/me"));
    expect(listener).not.toHaveBeenCalled();
    onSessionExpired(null);
  });
});
