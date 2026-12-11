import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

interface Contract {
  components: unknown;
}

const contract = parse(
  readFileSync(new URL("../../../api/openapi.yaml", import.meta.url), "utf8"),
) as Contract;

const ajv = new Ajv2020({ strict: false, validateFormats: false });

export function validatesAgainst(schemaName: string, body: unknown): boolean {
  const validate = ajv.compile({
    components: contract.components,
    $ref: `#/components/schemas/${schemaName}`,
  });
  return validate(body);
}
