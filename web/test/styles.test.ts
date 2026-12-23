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
const css = (name: string) => cssFiles.find((f) => f.path.replace(/\\/g, "/").endsWith(name))!.text;
const global = cssFiles.find((f) => f.path.replace(/\\/g, "/").endsWith("src/global.css"))!.text;

// ADR-0028 section 1, light column (the shared green palette), plus the chart and main-card tokens.
const BASELINE: Record<string, string> = {
  primary: "#1b4d3e",
  "on-primary": "#ffffff",
  "primary-container": "#b9f2a1",
  "on-primary-container": "#1b4d3e",
  secondary: "#0f6e55",
  error: "#b3261e",
  "on-error": "#ffffff",
  background: "#f7f8f7",
  "on-background": "#14201b",
  surface: "#f7f8f7",
  "on-surface": "#14201b",
  "surface-container-lowest": "#ffffff",
  "surface-container-low": "#eef2ef",
  "surface-variant": "#dde5e0",
  "on-surface-variant": "#43514a",
  outline: "#6f7c75",
  "outline-variant": "#c3cec7",
  accent: "#2dd4a7",
  "chart-bar-1": "#1b4d3e",
  "chart-bar-2": "#3b806b",
  "chart-track": "#b9f2a1",
  "main-card": "#1b4d3e",
  "main-card-shape": "#2d5b4d",
};

// The Material 3 baseline purple scheme that ADR-0028 replaced.
const OLD_PURPLE = [
  "#6750a4",
  "#eaddff",
  "#21005d",
  "#625b71",
  "#fef7ff",
  "#1d1b20",
  "#f7f2fa",
  "#e7e0ec",
  "#49454f",
  "#79747e",
  "#cac4d0",
];

describe("web styling", () => {
  it("AC-1: global.css defines the ADR-0028 green light colors on :root", () => {
    for (const [name, hex] of Object.entries(BASELINE)) {
      expect(global.toLowerCase()).toContain(`--${name}: ${hex};`);
    }
    expect(global).toMatch(/body\s*{[^}]*var\(--background\)[^}]*var\(--on-background\)/);
  });

  it("AC-1: none of the old Material 3 purple colors remain in src, css or tsx", () => {
    const files = [
      ...cssFiles,
      ...tsxFiles,
      ...filesUnder(srcDir, /\.ts$/).map((path) => ({
        path,
        text: readFileSync(path, "utf8"),
      })),
    ];
    for (const f of files)
      expect({
        path: f.path,
        hits: OLD_PURPLE.filter((hex) => f.text.toLowerCase().includes(hex)),
      }).toEqual({
        path: f.path,
        hits: [],
      });
    expect(global).not.toContain("lightColorScheme");
  });

  it("AC-2: no dark mode rule", () => {
    for (const f of cssFiles) expect(f.text).not.toContain("prefers-color-scheme");
  });

  it("AC-3: the components import their CSS modules, main.tsx imports global.css once", () => {
    const text = (name: string) =>
      tsxFiles.find((f) => f.path.replace(/\\/g, "/").endsWith(name))!.text;
    expect(text("auth/AuthForm.tsx")).toContain('"./AuthForm.module.css"');
    expect(text("dashboard/DashboardScreen.tsx")).toContain('"./DashboardScreen.module.css"');
    expect(text("layout/Shell.tsx")).toContain('"./Shell.module.css"');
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

describe("web styling (owner request 2026-12-21)", () => {
  it("AC-12: global.css has the spacing, radius, shadow and type tokens", () => {
    for (const token of [
      "--space-1: 8px;",
      "--space-2: 16px;",
      "--space-3: 24px;",
      "--space-4: 32px;",
      "--radius-sm: 8px;",
      "--radius-md: 12px;",
      "--radius-lg: 16px;",
      "--font-size-sm:",
      "--font-size-xl:",
      "--font-weight-bold:",
    ]) {
      expect(global).toContain(token);
    }
    expect(/--shadow-card:\s*0 /.test(global)).toBe(true);
  });

  it("AC-12: the font is a system stack and nothing is loaded from the internet", () => {
    const stack = /--font-family:\s*([^;]+);/.exec(global)![1]!;
    expect(stack).toContain('"Segoe UI"');
    expect(stack).toContain("Heebo");
    expect(stack).toContain("system-ui");
    expect(global).toMatch(/font-family:\s*var\(--font-family\)/);
    for (const f of cssFiles) {
      expect({
        path: f.path,
        hit: /@font-face|@import|https?:|\/\/[a-z]|url\s*\(/i.exec(f.text),
      }).toEqual({
        path: f.path,
        hit: null,
      });
    }
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).not.toMatch(/<link|https?:\/\/|@import/i);
  });

  it("AC-12: module CSS uses the tokens, no hex, rgb(, rgba( or hsl( color", () => {
    for (const f of cssFiles.filter((c) => c.path.endsWith(".module.css")))
      expect({
        path: f.path,
        hit: /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\s*\(/i.exec(f.text)?.[0],
      }).toEqual({
        path: f.path,
        hit: undefined,
      });
  });

  it("AC-3: the auth card is centered, 420px, 16px radius, bordered, shadowed on a tinted page", () => {
    const auth = css("AuthForm.module.css");
    expect(auth).toMatch(/\.card\s*{[^}]*max-inline-size:\s*420px/);
    expect(auth).toMatch(/\.card\s*{[^}]*inline-size:\s*100%/);
    expect(auth).toMatch(/\.card\s*{[^}]*border:\s*1px solid var\(--outline-variant\)/);
    expect(auth).toMatch(/\.card\s*{[^}]*border-radius:\s*var\(--radius-lg\)/);
    expect(auth).toMatch(/\.card\s*{[^}]*box-shadow:\s*var\(--shadow-card\)/);
    expect(auth).toMatch(/\.card\s*{[^}]*background:\s*var\(--surface-container-lowest\)/);
    expect(auth).toMatch(/\.page\s*{[^}]*background:\s*var\(--surface-container-low\)/);
    expect(auth).toMatch(/\.page\s*{[^}]*justify-content:\s*center/);
  });

  it("AC-4: the dashboard content sits in a centered container of at most 960px", () => {
    const shell = css("Shell.module.css");
    const dashboard = css("DashboardScreen.module.css");
    expect(shell).toMatch(/\.page\s*{[^}]*max-inline-size:\s*960px/);
    expect(shell).toMatch(/\.page\s*{[^}]*margin-inline:\s*auto/);
    expect(dashboard).toMatch(/\.arrow\s*{[^}]*inline-size:\s*var\(--space-5\)/);
    expect(global).toContain("--space-5: 40px;");
  });

  it("AC-14: the password toggle sits inside the input at the inline end", () => {
    const auth = css("AuthForm.module.css");
    expect(auth).toMatch(/\.toggle\s*{[^}]*position:\s*absolute/);
    expect(auth).toMatch(/\.toggle\s*{[^}]*inset-inline-end:/);
    expect(auth).toMatch(/\.inputWrap input\s*{[^}]*padding-inline-end:/);
  });

  it("AC-15: buttons and inputs have hover, active, focus and disabled states", () => {
    const auth = css("AuthForm.module.css");
    for (const state of [":hover", ":active", ":focus-visible", ":disabled"])
      expect(auth).toContain(`.submit${state}`);
    for (const state of [":hover", ":active", ":focus-visible", ":disabled"])
      expect(global).toContain(`button${state}`);
    for (const state of [":hover", ":focus-visible", ":disabled"])
      expect(global).toContain(`input${state}`);
    expect(global).toContain('input[aria-invalid="true"]');
    for (const f of cssFiles) expect(f.text).not.toMatch(/outline:\s*(?:none|0)\b/);
  });

  it("AC-16: the credit badge is a subtle pill from the variant tokens", () => {
    const shared = css("shared.module.css");
    expect(shared).toMatch(/\.badge\s*{[^}]*background:\s*var\(--surface-variant\)/);
    expect(shared).toMatch(/\.badge\s*{[^}]*color:\s*var\(--on-surface-variant\)/);
    expect(shared).toMatch(/\.badge\s*{[^}]*border-radius:\s*var\(--radius-full\)/);
  });

  it("AC-17: the empty and error state card centers its content", () => {
    const dashboard = css("DashboardScreen.module.css");
    expect(dashboard).toMatch(/\.stateCard\s*{[^}]*text-align:\s*center/);
    expect(dashboard).toMatch(/\.stateCard\s*{[^}]*align-items:\s*center/);
  });
});

describe("web styling (S1-42 PR B round 2)", () => {
  it("radios and checkboxes are 20px, primary accent, and not the full-width text input", () => {
    expect(global).toMatch(
      /input\[type="radio"\],\s*input\[type="checkbox"\]\s*{[^}]*inline-size:\s*20px;[^}]*block-size:\s*20px;[^}]*accent-color:\s*var\(--primary\)/,
    );
    expect(global).toMatch(/input\[type="radio"\][^{]*{[^}]*min-block-size:\s*0/);
  });

  it("the source row is a clickable bordered row with hover, selected and focus states", () => {
    const imports = css("ImportScreen.module.css");
    expect(imports).toMatch(/\.option\s*{[^}]*cursor:\s*pointer/);
    expect(imports).toContain(".option:hover");
    expect(imports).toContain(".option:has(input:checked)");
    expect(imports).toContain(".option:has(input:focus-visible)");
  });

  it("the continue button is content width, and full width only in the 720px mobile query", () => {
    const imports = css("ImportScreen.module.css");
    expect(imports).toMatch(/\.next\s*{[^}]*align-self:\s*flex-start/);
    const mobile = /@media \(max-width: 720px\)\s*{([\s\S]*)$/.exec(imports)![1]!;
    expect(mobile).toMatch(/\.next\s*{[^}]*align-self:\s*stretch/);
    // The create form stacks to a single column on mobile.
    expect(mobile).toMatch(/\.form\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*;/);
  });
});

describe("web styling (S1-42 shared styles)", () => {
  const selectors = (text: string) =>
    [...text.matchAll(/^\.([A-Za-z]+)\s*{/gm)].map((match) => match[1]!);
  const SHARED = ["card", "badge", "error", "primary"];

  it("AC-13: the shared module defines the card, badge, error and primary button once", () => {
    const shared = selectors(css("shared.module.css"));
    for (const name of SHARED) expect(shared.filter((s) => s === name)).toHaveLength(1);
  });

  it("AC-13: the dashboard, chart, import and shell modules do not redefine them", () => {
    for (const name of [
      "DashboardScreen.module.css",
      "CategoryChart.module.css",
      "ImportScreen.module.css",
      "Shell.module.css",
    ])
      for (const shared of SHARED) expect(selectors(css(name))).not.toContain(shared);
  });

  it("AC-13: every screen uses the shared card from shared.module.css", () => {
    for (const name of [
      "dashboard/DashboardScreen.tsx",
      "dashboard/CategoryChart.tsx",
      "importing/SourceStep.tsx",
      "importing/UploadStep.tsx",
      "importing/PreviewStep.tsx",
      "importing/ImportResult.tsx",
      "importing/HistoryScreen.tsx",
      "importing/ImportDetailScreen.tsx",
    ]) {
      const file = tsxFiles.find((f) => f.path.replace(/\\/g, "/").endsWith(name))!;
      expect(file.text).toContain('"../shared.module.css"');
      expect(file.text).toContain("shared.card");
    }
  });

  it("AC-14: the main card is flat main-card with solid main-card-shape shapes and a light green label", () => {
    const dashboard = css("DashboardScreen.module.css");
    expect(dashboard).toMatch(/\.mainTotal\s*{[^}]*background:\s*var\(--main-card\)/);
    expect(dashboard).toMatch(
      /\.mainTotal::before,\s*\.mainTotal::after\s*{[^}]*background:\s*var\(--main-card-shape\);/,
    );
    expect(dashboard).toMatch(
      /\.mainTotal \.totalLabel\s*{[^}]*color:\s*var\(--primary-container\)/,
    );
    expect(dashboard).toMatch(
      /\.mainTotal \.totalHint\s*{[^}]*color:\s*var\(--primary-container\)/,
    );
  });

  it("ADR-0028: pill bars use chart-bar-2 on the chart-track, chart columns use the chart tokens", () => {
    const dashboard = css("DashboardScreen.module.css");
    expect(dashboard).toMatch(/\.pillTrack\s*{[^}]*fill:\s*var\(--chart-track\)/);
    expect(dashboard).toMatch(/\.pillFill\s*{[^}]*fill:\s*var\(--chart-bar-2\)/);
    const chart = tsxFiles.find((f) => f.path.endsWith("CategoryChart.tsx"))!.text;
    expect(chart).toContain("var(--chart-bar-1)");
    expect(chart).toContain("var(--chart-bar-2)");
    expect(chart).toContain("var(--chart-track)");
    expect(chart).toContain('fill="var(--on-surface)"');
    expect(chart).toContain('fill: "var(--on-surface-variant)"');
  });
});

describe("web styling (S1-44 auth branded layout)", () => {
  const auth = () => css("AuthForm.module.css");

  it("R2/R3: the panel is flat main-card with two main-card-shape pseudo-element shapes", () => {
    expect(auth()).toMatch(/\.panel\s*{[^}]*background:\s*var\(--main-card\)/);
    expect(auth()).toMatch(/\.panel\s*{[^}]*overflow:\s*hidden/);
    expect(auth()).toMatch(
      /\.panel::before,\s*\.panel::after\s*{[^}]*background:\s*var\(--main-card-shape\);[^}]*pointer-events:\s*none/,
    );
  });

  it("R2/R5: wordmark, subtitle and logo tile use the ADR-0028 tokens", () => {
    expect(auth()).toMatch(/\.wordmark\s*{[^}]*color:\s*var\(--on-primary\)/);
    expect(auth()).toMatch(/\.subtitle\s*{[^}]*color:\s*var\(--primary-container\)/);
    expect(auth()).toMatch(/\.logo\s*{[^}]*background:\s*var\(--primary-container\)/);
    expect(auth()).toMatch(/\.logo\s*{[^}]*color:\s*var\(--on-primary-container\)/);
  });

  it("R4: at 720px or less the panel becomes a header row", () => {
    const narrow = auth().slice(auth().indexOf("@media (max-width: 720px)"));
    expect(narrow).toMatch(/\.panel\s*{[^}]*flex-direction:\s*row/);
    expect(narrow).toMatch(/\.page\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(narrow).toMatch(/\.card\s*{[^}]*inline-size:\s*calc\(100% - 2 \* var\(--space-2\)\)/);
  });
});
