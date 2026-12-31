// Builds the server once before the tests, so that the parser process has its JavaScript entry:
// it cannot run from the TypeScript sources. Always a fresh build, in a git-ignored folder of its own
// (never dist), inside server/ so that node_modules and "type": "module" apply.
// One test run at a time per worktree: each run removes and rebuilds that folder.

import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    buildUrl: string;
  }
}

export default function setup(project: TestProject) {
  const server = fileURLToPath(new URL("../../", import.meta.url));
  const output = join(server, "build");
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  rmSync(output, { recursive: true, force: true });
  execFileSync(process.execPath, [tsc, "-p", "tsconfig.build.json", "--outDir", output], {
    cwd: server,
    stdio: "inherit",
  });
  project.provide("buildUrl", `${pathToFileURL(output).href}/`);
}
