import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { clearToken, setToken } from "../src/api/client";
import { he } from "../src/i18n/he";
import { currentPath, fetchMock, renderAt } from "./helpers";

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  clearToken();
});

describe("app shell", () => {
  it("AC-W2: sets lang he and dir rtl on the document, and index.html has both", () => {
    render(<App />);
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("he");
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).toMatch(/<html[^>]*lang="he"/);
    expect(html).toMatch(/<html[^>]*dir="rtl"/);
  });
});

describe("routes (AC-A11, AC-A12)", () => {
  it.each(["/", "/dashboard", "/unknown", "/login", "/register"])(
    "signed out: %s lands on the login screen, no notice, no request (also a reload)",
    (path) => {
      renderAt(path);
      expect(currentPath()).toBe(path === "/register" ? "/register" : "/login");
      expect(screen.queryByRole("status")).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each(["/", "/unknown", "/login", "/register", "/dashboard"])(
    "signed in: %s lands on the dashboard placeholder with exactly three elements",
    (path) => {
      setToken("synthetic-token");
      renderAt(path);
      expect(currentPath()).toBe("/dashboard");
      const main = screen.getByRole("main");
      expect(main.children).toHaveLength(3);
      expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe(he.appName);
      expect(within(main).getByText(he.signedInMessage)).toBeTruthy();
      expect(within(main).getByRole("button", { name: he.logoutButton })).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});
