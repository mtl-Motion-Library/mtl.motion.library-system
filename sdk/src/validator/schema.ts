import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";

const require = createRequire(import.meta.url);
// ajv-formats is CommonJS; load it through require to avoid default-export interop issues.
const addFormats = require("ajv-formats") as (ajv: Ajv2020) => Ajv2020;

/** Absolute path of a schema file shipped with the SDK. */
export function schemaPath(name: string): string {
  return fileURLToPath(new URL(`../../schema/${name}`, import.meta.url));
}

export function loadManifestSchema(): object {
  return JSON.parse(readFileSync(schemaPath("motion-package-1.0.schema.json"), "utf8")) as object;
}

let compiled: ValidateFunction | undefined;
function validator(): ValidateFunction {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
    addFormats(ajv);
    compiled = ajv.compile(loadManifestSchema());
  }
  return compiled;
}

export interface SchemaError {
  pointer: string;
  message: string;
}

function describe(e: ErrorObject): string {
  const at = e.instancePath || "(root)";
  if (e.keyword === "additionalProperties") return `${at}: unknown property "${String(e.params.additionalProperty)}"`;
  if (e.keyword === "enum") return `${at}: must be one of ${(e.params.allowedValues as unknown[]).map((v) => JSON.stringify(v)).join(", ")}`;
  return `${at}: ${e.message ?? e.keyword}`;
}

/** Validates a parsed manifest against MPF 1.0. Returns an empty array when valid. */
export function validateManifestSchema(manifest: unknown): SchemaError[] {
  const validate = validator();
  if (validate(manifest)) return [];
  // if/then failures repeat the underlying error; drop the wrapper noise
  return (validate.errors ?? [])
    .filter((e) => e.keyword !== "if")
    .map((e) => ({ pointer: e.instancePath, message: describe(e) }));
}
