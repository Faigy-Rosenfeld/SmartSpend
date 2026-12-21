import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App, { AppRoutes } from "../src/App";
import { he } from "../src/i18n/he";
import "../src/i18n";

afterEach(() => vi.unstubAllGlobals());

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe("app shell", () => {
  it("AC-W2: sets lang he and dir rtl on the document, and index.html has both", () => {
    render(<App />);
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("he");
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).toMatch(/<html[^>]*lang="he"/);
    expect(html).toMatch(/<html[^>]*dir="rtl"/);
  });

  it("AC-W4/W5: Home at / shows the resource heading; unknown path shows the same Home", () => {
    const first = renderAt("/");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(he.appName);
    first.unmount();
    renderAt("/unknown");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(he.appName);
  });

  it("AC-W16: Home makes no fetch call on render", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
