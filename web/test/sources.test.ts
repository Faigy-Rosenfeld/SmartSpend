import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = resolve(process.cwd(), "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && entry.name !== "schema.d.ts" ? [path] : [];
  });
}

const files = sourceFiles(srcDir).map((path) => ({
  path,
  text: readFileSync(path, "utf8"),
}));

describe("source scans", () => {
  it("AC-W5: no Hebrew literal outside the resource file", () => {
    const offenders = files.filter(
      (f) => /[\u0590-\u05FF]/.test(f.text) && !f.path.replace(/\\/g, "/").endsWith("i18n/he.ts"),
    );
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it("AC-W5: the i18n setup has one namespace, no detector", () => {
    const text = files.find((f) => f.path.replace(/\\/g, "/").endsWith("i18n/index.ts"))!.text;
    expect(text).toContain('ns: ["he"]');
    expect(text).not.toMatch(/LanguageDetector|changeLanguage/);
  });

  it("AC-W9: no storage, cookie or console use in app code", () => {
    const offenders = files.filter((f) =>
      /localStorage|sessionStorage|document\.cookie|console\./.test(f.text),
    );
    expect(offenders.map((f) => f.path)).toEqual([]);
  });
});
