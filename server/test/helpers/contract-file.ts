import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll } from "vitest";
import { stringify } from "yaml";
import { contract } from "./contract.js";

type Document = Record<string, unknown>;

export function useContractFiles() {
  const directory = mkdtempSync(join(tmpdir(), "smartspend-contract-"));
  let counter = 0;
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  const writeText = (text: string): URL => {
    counter += 1;
    const file = join(directory, `openapi-${counter}.yaml`);
    writeFileSync(file, text);
    return pathToFileURL(file);
  };

  return {
    writeText,
    missing: () => pathToFileURL(join(directory, "missing.yaml")),
    write(change: (document: Document) => void): URL {
      const document = structuredClone<Document>(contract.document);
      change(document);
      return writeText(stringify(document));
    },
  };
}

export const at = (node: unknown, ...path: string[]): Document =>
  path.reduce<unknown>((current, key) => (current as Document)[key], node) as Document;
