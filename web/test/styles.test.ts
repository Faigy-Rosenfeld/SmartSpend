import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = resolve(process.cwd(), "src");

function filesUnder(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  });
}

const cssFiles = filesUnder(srcDir, /\.css$/).map((path) => ({
  path,
  text: readFileSync(path, "utf8"),
}));
const tsxFiles = filesUnder(srcDir, /\.tsx$/).map((path) => ({
  path,
  text: readFileSync(path, "utf8"),
}));
const global = cssFiles.find((f) => f.path.replace(/\\/g, "/").endsWith("src/global.css"))!.text;

// Material 3 baseline light scheme = lightColorScheme() of the Compose material3 library
// (ColorLightTokens, checked against the library jar).
const BASELINE: Record<string, string> = {
  primary: "#6750a4",
  "on-primary": "#ffffff",
  "primary-container": "#eaddff",
  "on-primary-container": "#21005d",
  secondary: "#625b71",
  error: "#b3261e",
  "on-error": "#ffffff",
  background: "#fef7ff",
  "on-background": "#1d1b20",
  surface: "#fef7ff",
  "on-surface": "#1d1b20",
  "surface-variant": "#e7e0ec",
  "on-surface-variant": "#49454f",
  outline: "#79747e",
  "outline-variant": "#cac4d0",
};

describe("web styling", () => {
  it("AC-1: global.css defines the Material 3 baseline light colors on :root", () => {
    for (const [name, hex] of Object.entries(BASELINE)) {
      expect(global.toLowerCase()).toContain(`--${name}: ${hex};`);
    }
    expect(global).toMatch(/body\s*{[^}]*var\(--background\)[^}]*var\(--on-background\)/);
  });

  it("AC-2: no dark mode rule", () => {
    for (const f of cssFiles) expect(f.text).not.toContain("prefers-color-scheme");
  });

  it("AC-3: the components import their CSS modules, main.tsx imports global.css once", () => {
    const text = (name: string) =>
      tsxFiles.find((f) => f.path.replace(/\\/g, "/").endsWith(name))!.text;
    expect(text("auth/AuthForm.tsx")).toContain('"./AuthForm.module.css"');
    expect(text("dashboard/DashboardScreen.tsx")).toContain('"./DashboardScreen.module.css"');
    expect(text("dashboard/CategoryChart.tsx")).toContain('"./CategoryChart.module.css"');
    expect(text("main.tsx").match(/global\.css/g)).toHaveLength(1);
  });

  it("AC-5: the chart color comes from the primary variable, no hex in tsx", () => {
    const chart = cssFiles.find((f) => f.path.endsWith("CategoryChart.module.css"))!.text;
    expect(chart).toContain("color: var(--primary)");
    for (const f of tsxFiles) expect(f.text).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("AC-6: no inline style attribute in the tsx files", () => {
    for (const f of tsxFiles) expect(f.text).not.toMatch(/\bstyle\s*=/);
  });

  it("AC-7: CSS uses logical properties only", () => {
    const physical =
      /(?:^|[\s;{])(?:(?:margin|padding|border)-(?:left|right|top|bottom)(?:-[a-z]+)*|(?:left|right|top|bottom)|float|(?:min-|max-)?(?:width|height)|border-(?:top|bottom)-(?:left|right)-radius)\s*:|text-align\s*:\s*(?:left|right)|\b(?:float|clear)\s*:\s*(?:left|right)/m;
    for (const f of cssFiles)
      expect({ path: f.path, hit: physical.exec(f.text)?.[0] }).toEqual({
        path: f.path,
        hit: undefined,
      });
  });
});
