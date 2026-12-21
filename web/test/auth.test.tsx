import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, hasToken, request, setToken } from "../src/api/client";
import { he } from "../src/i18n/he";
import {
  apiError,
  authResponse,
  currentPath,
  fetchMock,
  fillLogin,
  json,
  renderAt,
  sentBody,
  sentHeaders,
  submit,
  type,
} from "./helpers";

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  clearToken();
});

async function signIn() {
  fetchMock.mockResolvedValueOnce(authResponse());
  renderAt("/login");
  fillLogin();
  await submit(he.loginButton);
}

function fillRegister(displayName = "") {
  fillLogin("new@example.com", "synthetic-long-pass");
  type(he.displayNameLabel, displayName);
}

describe("screens (AC-A3)", () => {
  it("login has heading, labelled fields, button and a link to register", () => {
    renderAt("/login");
    expect(screen.getByRole("heading", { name: he.loginTitle })).toBeTruthy();
    expect(screen.getByLabelText(he.emailLabel)).toBeTruthy();
    expect(screen.getByLabelText(he.passwordLabel).getAttribute("type")).toBe("password");
    expect(screen.queryByLabelText(he.displayNameLabel)).toBeNull();
    expect(screen.getByRole("button", { name: he.loginButton })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: he.goToRegister }));
    expect(currentPath()).toBe("/register");
    expect(screen.getByRole("heading", { name: he.registerTitle })).toBeTruthy();
    expect(screen.getByLabelText(he.displayNameLabel)).toBeTruthy();
    expect(screen.getByRole("button", { name: he.registerButton })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: he.goToLogin }));
    expect(currentPath()).toBe("/login");
  });
});

describe("request bodies and success (AC-A1, AC-A2)", () => {
  it("register sends the exact keys, the trimmed name, and signs in", async () => {
    fetchMock.mockResolvedValueOnce(authResponse());
    renderAt("/register");
    fillLogin("  new@example.com ", " pass-with-space ");
    type(he.displayNameLabel, "  Sam  ");
    await submit(he.registerButton);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/register");
    expect(sentBody()).toEqual({
      email: "new@example.com",
      password: " pass-with-space ",
      client: "web",
      displayName: "Sam",
    });
    expect(currentPath()).toBe("/dashboard");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await act(() => request("GET", "/auth/me"));
    expect(sentHeaders().Authorization).toBe("Bearer synthetic-token");
  });

  it("a blank display name is absent; login sends exactly email, password, client", async () => {
    fetchMock.mockResolvedValueOnce(authResponse());
    renderAt("/register");
    fillRegister("   ");
    await submit(he.registerButton);
    expect(Object.keys(sentBody()).sort()).toEqual(["client", "email", "password"]);
    clearToken();
    fetchMock.mockReset();
    await signIn();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/auth/login");
    expect(sentBody()).toEqual({
      email: "a@example.com",
      password: "synthetic-pass",
      client: "web",
    });
    expect(currentPath()).toBe("/dashboard");
  });
});

describe("error messages (AC-A4, AC-A5)", () => {
  const rows: [string, () => Response | Error, string][] = [
    ["network", () => new TypeError("x"), he.errorNetwork],
    ["no details", () => apiError(400, "VALIDATION_FAILED"), he.errorValidation],
    [
      "unrelated detail",
      () => apiError(400, "VALIDATION_FAILED", [{ field: "x", code: "A" }]),
      he.errorValidation,
    ],
    ["unauthenticated", () => apiError(401, "AUTH_UNAUTHENTICATED"), he.errorUnauthenticated],
    ["credentials", () => apiError(401, "AUTH_INVALID_CREDENTIALS"), he.errorInvalidCredentials],
    ["rate limited", () => apiError(429, "RATE_LIMITED"), he.errorRateLimited],
    [
      "rate limited seconds",
      () => json(429, { code: "RATE_LIMITED", message: "m", details: [] }, { "Retry-After": "30" }),
      "בוצעו יותר מדי ניסיונות. נסו שוב בעוד 30 שניות",
    ],
    ["internal", () => apiError(500, "INTERNAL_ERROR"), he.errorInternal],
    ["unavailable", () => apiError(503, "SERVICE_UNAVAILABLE"), he.errorServiceUnavailable],
    ["update", () => apiError(426, "APP_UPDATE_REQUIRED"), he.errorAppUpdateRequired],
    ["unknown", () => apiError(400, "SOMETHING_NEW"), he.errorGeneric],
    ["proxy 502", () => new Response("<html>", { status: 502 }), he.errorGeneric],
  ];
  it.each(rows)("login: %s", async (_name, response, text) => {
    const next = response();
    if (next instanceof Error) fetchMock.mockRejectedValueOnce(next);
    else fetchMock.mockResolvedValueOnce(next);
    renderAt("/login");
    fillLogin();
    await submit(he.loginButton);
    expect(screen.getByRole("alert").textContent).toBe(text);
    expect(currentPath()).toBe("/login");
    expect(hasToken()).toBe(false);
  });

  it("register: EMAIL_ALREADY_REGISTERED shows under the email field", async () => {
    fetchMock.mockResolvedValueOnce(apiError(409, "EMAIL_ALREADY_REGISTERED"));
    renderAt("/register");
    fillRegister();
    await submit(he.registerButton);
    expect(screen.getByLabelText(he.emailLabel).getAttribute("aria-describedby")).toBe(
      "email-error",
    );
    expect(screen.getByText(he.errorEmailTaken).id).toBe("email-error");
  });

  const fields: [string, string, string][] = [
    ["email", "REQUIRED", he.fieldEmailRequired],
    ["email", "INVALID_FORMAT", he.fieldEmailInvalid],
    ["email", "TOO_LONG", he.fieldEmailTooLong],
    ["password", "REQUIRED", he.fieldPasswordRequired],
    ["password", "TOO_SHORT", he.fieldPasswordTooShort],
    ["password", "TOO_LONG", he.fieldPasswordTooLong],
    ["password", "PASSWORD_TOO_COMMON", he.fieldPasswordTooCommon],
    ["displayName", "TOO_LONG", he.fieldDisplayNameTooLong],
    ["displayName", "OTHER", he.fieldInvalid],
  ];
  it.each(fields)("register 400 %s %s", async (field, code, text) => {
    fetchMock.mockResolvedValueOnce(apiError(400, "VALIDATION_FAILED", [{ field, code }]));
    renderAt("/register");
    fillRegister();
    await submit(he.registerButton);
    expect(screen.getByText(text).id).toBe(`${field}-error`);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("client-side validation (AC-A7)", () => {
  const long = (n: number) => "a".repeat(n);
  const rows: [string, string, string, string, string[]][] = [
    ["register", "", "synthetic-long-pass", "", [he.fieldEmailRequired]],
    ["register", `${long(250)}@b.co`, "synthetic-long-pass", "", [he.fieldEmailTooLong]],
    ["register", "a@@b.co", "synthetic-long-pass", "", [he.fieldEmailInvalid]],
    ["register", "@b.co", "synthetic-long-pass", "", [he.fieldEmailInvalid]],
    ["register", "a@bco", "synthetic-long-pass", "", [he.fieldEmailInvalid]],
    ["register", "a b@c.co", "synthetic-long-pass", "", [he.fieldEmailInvalid]],
    ["register", "a@b.co", "", "", [he.fieldPasswordRequired]],
    ["register", "a@b.co", "123456789", "", [he.fieldPasswordTooShort]],
    ["register", "a@b.co", long(129), "", [he.fieldPasswordTooLong]],
    ["register", "a@b.co", "synthetic-long-pass", long(51), [he.fieldDisplayNameTooLong]],
    [
      "register",
      "",
      "short",
      long(51),
      [he.fieldEmailRequired, he.fieldPasswordTooShort, he.fieldDisplayNameTooLong],
    ],
    ["login", "a@b.co", "", "", [he.fieldPasswordRequired]],
    ["login", "x", "p", "", [he.fieldEmailInvalid]],
  ];
  it.each(rows)("%s %j / %j / %j", async (mode, email, password, name, messages) => {
    renderAt(`/${mode}`);
    type(he.emailLabel, email);
    type(he.passwordLabel, password);
    if (mode === "register") type(he.displayNameLabel, name);
    await submit(mode === "register" ? he.registerButton : he.loginButton);
    for (const message of messages) expect(screen.getByText(message)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("login accepts a 1-character password and a 254-character email", async () => {
    fetchMock.mockResolvedValueOnce(authResponse());
    renderAt("/login");
    fillLogin(`${long(248)}@b.co`, "p");
    await submit(he.loginButton);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("token handling (AC-A8, AC-A14, AC-A15)", () => {
  it("never touches storage or cookies and shows no password or token", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const cookie = vi.spyOn(document, "cookie", "set");
    fetchMock.mockResolvedValueOnce(apiError(401, "AUTH_INVALID_CREDENTIALS"));
    renderAt("/login");
    fillLogin();
    await submit(he.loginButton);
    const rendered = () => {
      for (const element of document.querySelectorAll("*")) {
        for (const attribute of Array.from(element.attributes)) {
          if (attribute.name === "value") continue;
          expect(attribute.value).not.toContain("synthetic-pass");
          expect(attribute.value).not.toContain("synthetic-token");
        }
      }
      expect(document.body.textContent).not.toContain("synthetic-pass");
      expect(document.body.textContent).not.toContain("synthetic-token");
      expect(window.location.search + window.location.hash).toBe("");
    };
    rendered();
    fetchMock.mockResolvedValueOnce(authResponse());
    await submit(he.loginButton);
    rendered();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: he.logoutButton })));
    expect(setItem).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
    expect(localStorage.length + sessionStorage.length).toBe(0);
    setItem.mockRestore();
    cookie.mockRestore();
  });

  it("the form is submitted by a handler that prevents the default", async () => {
    renderAt("/login");
    const form = document.querySelector("form")!;
    expect(fireEvent.submit(form)).toBe(false);
  });

  it.each([
    ["non-JSON 200", () => new Response("<html>", { status: 200 })],
    ["200 without a token", () => json(200, {})],
  ])("%s gives the generic error and signs nobody in", async (_name, response) => {
    fetchMock.mockResolvedValueOnce(response());
    renderAt("/login");
    fillLogin();
    await submit(he.loginButton);
    expect(screen.getByRole("alert").textContent).toBe(he.errorGeneric);
    expect(hasToken()).toBe(false);
    expect(currentPath()).toBe("/login");
  });
});

describe("session end (AC-A9, AC-A10)", () => {
  it("a 401 on a protected call returns to login with the notice and clears the token", async () => {
    await signIn();
    fetchMock.mockResolvedValueOnce(apiError(401, "AUTH_UNAUTHENTICATED"));
    await act(() => request("GET", "/auth/me").catch(() => undefined));
    expect(currentPath()).toBe("/login");
    expect(screen.getByRole("status").textContent).toBe(he.sessionExpired);
    expect(hasToken()).toBe(false);
  });

  const logouts: [string, Response | Error, string | null][] = [
    ["204", new Response(null, { status: 204 }), null],
    ["401", apiError(401, "AUTH_UNAUTHENTICATED"), null],
    ["500", apiError(500, "INTERNAL_ERROR"), he.logoutServerFailed],
    ["network", new TypeError("x"), he.logoutServerFailed],
  ];
  it.each(logouts)(
    "logout after %s clears the token and goes to login",
    async (_n, response, notice) => {
      await signIn();
      if (response instanceof Error) fetchMock.mockRejectedValueOnce(response);
      else fetchMock.mockResolvedValueOnce(response);
      await act(async () => fireEvent.click(screen.getByRole("button", { name: he.logoutButton })));
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe("/api/v1/auth/logout");
      expect(sentHeaders().Authorization).toBe("Bearer synthetic-token");
      expect(hasToken()).toBe(false);
      expect(currentPath()).toBe("/login");
      expect(screen.queryByRole("status")?.textContent ?? null).toBe(notice);
    },
  );
});

describe("loading and double submit (AC-A13)", () => {
  it("disables the controls while pending, sends one request, keeps the values after an error", async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
    renderAt("/login");
    fillLogin();
    await submit(he.loginButton);
    fireEvent.submit(document.querySelector("form")!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe(he.loading);
    expect((screen.getByLabelText(he.emailLabel) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(he.passwordLabel) as HTMLInputElement).disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: he.loginButton }) as HTMLButtonElement).disabled,
    ).toBe(true);
    await act(async () => answer(apiError(401, "AUTH_INVALID_CREDENTIALS")));
    expect((screen.getByLabelText(he.emailLabel) as HTMLInputElement).value).toBe("a@example.com");
    expect((screen.getByLabelText(he.passwordLabel) as HTMLInputElement).value).toBe(
      "synthetic-pass",
    );
    expect(
      (screen.getByRole("button", { name: he.loginButton }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(screen.queryByText(he.loading)).toBeNull();
  });
});

describe("password show/hide (AC-A19)", () => {
  it.each(["/login", "/register"])("%s toggles the type and keeps the value", (path) => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    renderAt(path);
    type(he.passwordLabel, "synthetic-pass");
    const input = screen.getByLabelText(he.passwordLabel) as HTMLInputElement;
    expect(input.type).toBe("password");
    fireEvent.click(screen.getByLabelText(he.showPasswordLabel));
    expect([input.type, input.value]).toEqual(["text", "synthetic-pass"]);
    fireEvent.click(screen.getByLabelText(he.hidePasswordLabel));
    expect([input.type, input.value]).toEqual(["password", "synthetic-pass"]);
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it("resets to hidden on a fresh render", () => {
    const first = renderAt("/login");
    fireEvent.click(screen.getByLabelText(he.showPasswordLabel));
    first.unmount();
    renderAt("/login");
    expect((screen.getByLabelText(he.passwordLabel) as HTMLInputElement).type).toBe("password");
  });
});

describe("late 401 (AC-A9)", () => {
  it("does not sign out a newer login", async () => {
    setToken("old");
    renderAt("/dashboard");
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
    const late = request("GET", "/auth/me").catch(() => undefined);
    setToken("new");
    await act(async () => {
      answer(apiError(401, "AUTH_UNAUTHENTICATED"));
      await late;
    });
    expect(hasToken()).toBe(true);
    expect(currentPath()).toBe("/dashboard");
  });
});
