import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

interface PackageJson {
  engines: { node: string };
  scripts: Record<string, string>;
}

const readJson = (relativeToTest: string) =>
  JSON.parse(readFileSync(new URL(relativeToTest, import.meta.url), "utf8")) as PackageJson;
const serverPackage = readJson("../package.json");

describe("AC-1 Node engines", () => {
  it("is >=22.13 and equal to the root package.json", () => {
    expect(serverPackage.engines.node).toBe(">=22.13");
    expect(serverPackage.engines.node).toBe(readJson("../../package.json").engines.node);
  });
});

describe("AC-2 scripts and sources", () => {
  it("has the start script and no dev or watch script", () => {
    expect(serverPackage.scripts["start"]).toBe("node --env-file-if-exists=.env dist/main.js");
    expect(Object.keys(serverPackage.scripts)).not.toContain("dev");
    expect(Object.keys(serverPackage.scripts)).not.toContain("watch");
  });

  it("has only TypeScript sources", () => {
    const files = readdirSync(new URL("../src", import.meta.url), {
      recursive: true,
      encoding: "utf8",
    });
    expect(files.filter((file) => /\.(js|mjs|cjs)$/.test(join(file)))).toEqual([]);
  });
});
