import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { checkApiWorkflow, checkUiWorkflow } from "../adapters/comfyui/workflow-validator.js";
import { compareVersions } from "../adapters/comfyui/compatibility.js";
import { MANIFEST_FILENAME, type FileRole, type Manifest } from "../core/manifest.js";
import { parseMotionDefinition, sampleFrames } from "../core/motion-definition.js";
import { SDK_VERSION } from "../version.js";
import { validateManifestSchema } from "./schema.js";

export type IssueLevel = "error" | "warning";

export interface Issue {
  level: IssueLevel;
  /** Stable machine-readable code, e.g. "files.missing". */
  code: string;
  message: string;
  /** Package-relative file or JSON pointer the issue is about. */
  location?: string;
}

export interface ValidationReport {
  packageDir: string;
  id?: string;
  version?: string;
  valid: boolean;
  issues: Issue[];
}

const EXECUTABLE_EXTENSIONS = new Set([
  ".py", ".pyc", ".pyd", ".js", ".mjs", ".cjs", ".ts", ".exe", ".dll", ".so", ".dylib",
  ".bat", ".cmd", ".ps1", ".sh", ".vbs", ".msi", ".jar", ".scr",
]);
const IMAGE_EXTENSIONS = new Set([".webp", ".png", ".jpg", ".jpeg"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".webp"]);
const ABSOLUTE_PATH_PATTERNS: RegExp[] = [
  /^[A-Za-z]:[\\/]/, // C:\ or C:/
  /^\\\\[^\\]/, // UNC \\server\share
  /^\/(home|Users|root|mnt|media|opt|tmp|var|private|Volumes)\//,
  /^~[\\/]/,
];

export function sha256(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/** True when `p` is a safe, normalised, forward-slash path inside the package. */
export function isSafeRelativePath(p: string): boolean {
  if (p === "" || p.includes("\\") || p.includes("\0")) return false;
  if (p.startsWith("/") || /^[A-Za-z]:/.test(p)) return false;
  const parts = p.split("/");
  return parts.every((s) => s !== "" && s !== "." && s !== "..");
}

async function listFilesRecursive(root: string, rel = ""): Promise<{ files: string[]; symlinks: string[] }> {
  const files: string[] = [];
  const symlinks: string[] = [];
  for (const entry of await readdir(path.join(root, rel), { withFileTypes: true })) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) symlinks.push(childRel);
    else if (entry.isDirectory()) {
      const sub = await listFilesRecursive(root, childRel);
      files.push(...sub.files);
      symlinks.push(...sub.symlinks);
    } else if (entry.isFile()) files.push(childRel);
  }
  return { files, symlinks };
}

function findAbsolutePaths(value: unknown, pointer: string, out: string[]): void {
  if (typeof value === "string") {
    if (ABSOLUTE_PATH_PATTERNS.some((re) => re.test(value))) out.push(`${pointer}: "${value}"`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => findAbsolutePaths(v, `${pointer}/${i}`, out));
  } else if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) findAbsolutePaths(v, `${pointer}/${k}`, out);
  }
}

/**
 * Validates an MPF package directory: schema, file references, checksums,
 * ComfyUI workflow structure, dependency declarations and basic security rules.
 * Never executes anything from the package.
 */
export async function validatePackage(packageDir: string): Promise<ValidationReport> {
  const issues: Issue[] = [];
  const error = (code: string, message: string, location?: string) =>
    issues.push({ level: "error", code, message, ...(location !== undefined && { location }) });
  const warning = (code: string, message: string, location?: string) =>
    issues.push({ level: "warning", code, message, ...(location !== undefined && { location }) });
  const report = (m?: Manifest): ValidationReport => ({
    packageDir,
    ...(m?.id !== undefined && { id: m.id }),
    ...(m?.version !== undefined && { version: m.version }),
    valid: !issues.some((i) => i.level === "error"),
    issues,
  });

  // 1. manifest + schema --------------------------------------------------
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path.join(packageDir, MANIFEST_FILENAME), "utf8"));
  } catch (e) {
    error("manifest.unreadable", `cannot read ${MANIFEST_FILENAME}: ${(e as Error).message}`, MANIFEST_FILENAME);
    return report();
  }
  const schemaErrors = validateManifestSchema(raw);
  for (const e of schemaErrors) error("manifest.schema", e.message, `${MANIFEST_FILENAME}#${e.pointer}`);
  if (schemaErrors.length > 0) return report();
  const m = raw as Manifest;

  if (compareVersions(m.sdk.minimum_version, SDK_VERSION) > 0) {
    error("manifest.sdk-too-old", `package needs SDK ${m.sdk.minimum_version}; this validator is ${SDK_VERSION}`);
  }
  if (path.basename(packageDir) !== m.id.split(".")[1]) {
    warning("manifest.dir-name", `directory "${path.basename(packageDir)}" does not match package slug "${m.id.split(".")[1]}"`);
  }
  if (m.id.split(".")[0] !== m.publisher.id) {
    error("manifest.id-publisher", `id "${m.id}" must start with publisher id "${m.publisher.id}."`);
  }

  // 2. uniqueness + parameter semantics -----------------------------------
  const dupes = (ids: string[]) => ids.filter((id, i) => ids.indexOf(id) !== i);
  for (const id of dupes(m.motion.inputs.map((x) => x.id))) error("motion.duplicate-input", `duplicate input id "${id}"`);
  for (const id of dupes(m.motion.outputs.map((x) => x.id))) error("motion.duplicate-output", `duplicate output id "${id}"`);
  for (const id of dupes(m.parameters.map((x) => x.id))) error("parameters.duplicate", `duplicate parameter id "${id}"`);
  for (const id of dupes(m.dependencies.map((x) => x.id))) error("dependencies.duplicate", `duplicate dependency id "${id}"`);

  for (const p of m.parameters) {
    const where = `parameters/${p.id}`;
    if (p.type === "number" || p.type === "integer") {
      const { min, max, step } = p as { min: number; max: number; step: number };
      const d = p.default as number;
      if (min > max) error("parameters.range", `min ${min} > max ${max}`, where);
      if (d < min || d > max) error("parameters.default-range", `default ${d} is outside [${min}, ${max}]`, where);
      const steps = (d - min) / step;
      if (Math.abs(steps - Math.round(steps)) > 1e-6) warning("parameters.default-step", `default ${d} is not on the step grid from min`, where);
    } else if (p.min !== undefined || p.max !== undefined || p.step !== undefined) {
      warning("parameters.unused-range", "min/max/step only apply to number and integer parameters", where);
    }
    if (p.type === "enum") {
      if (!p.options!.some((o) => o.value === p.default)) error("parameters.default-option", `default ${JSON.stringify(p.default)} is not one of the options`, where);
    } else if (p.options !== undefined) {
      warning("parameters.unused-options", "options only apply to enum parameters", where);
    }
    if (p.scope === "build" && p.bindings?.length) {
      warning("parameters.build-bindings", "build-scope parameters are baked in; bindings are ignored", where);
    }
  }

  // 3. files: declared vs on disk, paths, checksums -----------------------
  const declared = new Map<string, FileRole>();
  for (const f of m.files) {
    if (!isSafeRelativePath(f.path)) error("files.unsafe-path", `"${f.path}" is not a safe relative path`, "files");
    if (f.path === MANIFEST_FILENAME) error("files.manifest-listed", "manifest.json must not list itself", "files");
    if (declared.has(f.path)) error("files.duplicate", `"${f.path}" is listed twice`, "files");
    declared.set(f.path, f.role);
  }

  let onDisk: string[] = [];
  try {
    const listing = await listFilesRecursive(packageDir);
    onDisk = listing.files;
    for (const s of listing.symlinks) error("files.symlink", "symbolic links are not allowed in packages", s);
  } catch (e) {
    error("files.unreadable", `cannot list package directory: ${(e as Error).message}`);
  }
  const diskSet = new Set(onDisk);
  for (const f of onDisk) {
    if (f !== MANIFEST_FILENAME && !declared.has(f)) error("files.undeclared", "file exists but is not listed in manifest.files", f);
  }

  const fileData = new Map<string, Buffer>();
  for (const f of m.files) {
    if (!isSafeRelativePath(f.path)) continue;
    if (!diskSet.has(f.path)) {
      error("files.missing", "listed in manifest.files but not found", f.path);
      continue;
    }
    const data = await readFile(path.join(packageDir, f.path));
    fileData.set(f.path, data);
    if (f.sha256 !== undefined && sha256(data) !== f.sha256) error("files.checksum", "SHA-256 does not match manifest", f.path);
    if (f.size !== undefined && data.length !== f.size) error("files.size", `size is ${data.length} bytes, manifest says ${f.size}`, f.path);
    if (f.sha256 === undefined) warning("files.no-checksum", "no sha256 recorded (run `mpf checksum --write`)", f.path);
    const ext = path.extname(f.path).toLowerCase();
    if (EXECUTABLE_EXTENSIONS.has(ext)) {
      const workflowOnly = m.hosts.every((h) => h.support_type === "workflow-only");
      if (workflowOnly) error("security.executable", "workflow-only packages must not contain executable code", f.path);
      else warning("security.executable-review", "executable code requires manual security review before approval", f.path);
    }
  }

  /** Checks a manifest path reference: safe, declared with the right role, present. */
  const ref = (p: string | undefined, roles: FileRole[], where: string): Buffer | undefined => {
    if (p === undefined) return undefined;
    if (!isSafeRelativePath(p)) {
      error("paths.unsafe", `"${p}" is not a safe relative path`, where);
      return undefined;
    }
    const role = declared.get(p);
    if (role === undefined) error("paths.undeclared", `"${p}" is referenced but not listed in manifest.files`, where);
    else if (!roles.includes(role)) error("paths.role", `"${p}" has role "${role}", expected ${roles.join(" or ")}`, where);
    return fileData.get(p);
  };
  const checkExt = (p: string | undefined, allowed: Set<string>, where: string) => {
    if (p !== undefined && !allowed.has(path.extname(p).toLowerCase())) {
      error("preview.format", `"${p}" should be one of ${[...allowed].join(", ")}`, where);
    }
  };

  ref(m.license.file, ["license"], "license.file");
  ref(m.preview.thumbnail, ["preview-thumbnail"], "preview.thumbnail");
  ref(m.preview.poster, ["preview-poster"], "preview.poster");
  ref(m.preview.video, ["preview-video"], "preview.video");
  checkExt(m.preview.thumbnail, IMAGE_EXTENSIONS, "preview.thumbnail");
  checkExt(m.preview.poster, IMAGE_EXTENSIONS, "preview.poster");
  checkExt(m.preview.video, VIDEO_EXTENSIONS, "preview.video");
  if (!m.files.some((f) => f.role === "readme")) warning("files.no-readme", "package has no README");
  if (!m.files.some((f) => f.role === "changelog")) warning("files.no-changelog", "package has no CHANGELOG");

  // 4. JSON files: parse + no machine-specific absolute paths -------------
  const parsedJson = new Map<string, unknown>();
  for (const [p, data] of fileData) {
    if (path.extname(p).toLowerCase() !== ".json") continue;
    try {
      const value: unknown = JSON.parse(data.toString("utf8"));
      parsedJson.set(p, value);
      const found: string[] = [];
      findAbsolutePaths(value, "", found);
      for (const hit of found.slice(0, 10)) error("paths.absolute", `machine-specific absolute path ${hit}`, p);
    } catch (e) {
      error("json.invalid", `invalid JSON: ${(e as Error).message}`, p);
    }
  }
  const manifestHits: string[] = [];
  findAbsolutePaths(raw, "", manifestHits);
  for (const hit of manifestHits) error("paths.absolute", `machine-specific absolute path ${hit}`, MANIFEST_FILENAME);

  // 5. motion definition ---------------------------------------------------
  if (m.motion.definition !== undefined) {
    ref(m.motion.definition, ["motion-definition"], "motion.definition");
    const defRaw = parsedJson.get(m.motion.definition);
    if (defRaw !== undefined) {
      try {
        const def = parseMotionDefinition(defRaw);
        if (Math.abs(def.duration_seconds - m.motion.duration_seconds) > 1e-9 || def.fps !== m.motion.fps) {
          error("motion.definition-mismatch", "definition duration/fps differ from manifest.motion", m.motion.definition);
        }
        const inputIds = new Set(m.motion.inputs.map((i) => i.id));
        for (const layer of def.layers) {
          if (!inputIds.has(layer.input)) error("motion.definition-input", `layer uses undeclared input "${layer.input}"`, m.motion.definition);
        }
        if (def.definition_version !== "1.0") {
          if (compareVersions(m.format_version, "1.1.0") < 0) {
            error("motion.definition-version", `definition_version ${def.definition_version} needs format_version 1.1.0 or later`, m.motion.definition);
          }
          if (compareVersions(m.sdk.minimum_version, "0.2.0") < 0) {
            error("motion.definition-version", `definition_version ${def.definition_version} needs sdk.minimum_version 0.2.0 or later`, m.motion.definition);
          }
        }
        sampleFrames(def);
      } catch (e) {
        error("motion.definition-invalid", (e as Error).message, m.motion.definition);
      }
    }
  }

  // 6. dependencies --------------------------------------------------------
  const depById = new Map(m.dependencies.map((d) => [d.id, d]));
  for (const d of m.dependencies) {
    if (d.type === "custom-node") {
      if (d.approved !== true) error("dependencies.unapproved", `custom node "${d.id}" is not marked approved`, `dependencies/${d.id}`);
      if (d.source === undefined) error("dependencies.no-source", `custom node "${d.id}" has no source URL`, `dependencies/${d.id}`);
      if (d.version === undefined) error("dependencies.unpinned", `custom node "${d.id}" has no pinned version`, `dependencies/${d.id}`);
    }
  }

  // 7. hosts ---------------------------------------------------------------
  for (const [hi, host] of m.hosts.entries()) {
    const where = `hosts/${hi}`;
    for (const n of host.required_nodes) {
      if (n.source === "custom") {
        const dep = n.dependency !== undefined ? depById.get(n.dependency) : undefined;
        if (!dep) error("hosts.undeclared-dependency", `node "${n.class_type}" needs undeclared dependency "${n.dependency}"`, where);
        else if (dep.type !== "custom-node") error("hosts.dependency-type", `dependency "${dep.id}" providing "${n.class_type}" must be a custom-node`, where);
        if (host.support_type === "workflow-only") {
          error("hosts.workflow-only-custom", `workflow-only packages may only use core nodes; "${n.class_type}" is custom`, where);
        }
      }
    }
    if (host.support_type === "workflow-only" && m.dependencies.some((d) => d.type === "custom-node")) {
      error("hosts.workflow-only-custom", "workflow-only packages must not declare custom-node dependencies", where);
    }

    ref(host.workflow, ["workflow"], `${where}/workflow`);
    ref(host.workflow_api, ["workflow-api"], `${where}/workflow_api`);
    const ui = parsedJson.has(host.workflow) ? checkUiWorkflow(parsedJson.get(host.workflow)) : undefined;
    const api =
      host.workflow_api !== undefined && parsedJson.has(host.workflow_api) ? checkApiWorkflow(parsedJson.get(host.workflow_api)) : undefined;
    for (const i of ui?.issues ?? []) issues.push({ ...i, location: host.workflow });
    for (const i of api?.issues ?? []) issues.push({ ...i, location: host.workflow_api! });

    const declaredNodes = new Set(host.required_nodes.map((n) => n.class_type));
    const used = new Set([...(ui?.classTypes ?? []), ...(api?.classTypes ?? [])]);
    for (const cls of used) {
      if (!declaredNodes.has(cls)) error("hosts.undeclared-node", `workflow uses "${cls}" but required_nodes does not list it`, where);
    }
    for (const cls of declaredNodes) {
      if ((ui || api) && !used.has(cls)) warning("hosts.unused-node", `required_nodes lists "${cls}" but no workflow uses it`, where);
    }
    if (ui && api && ui.issues.length === 0 && api.issues.length === 0) {
      const onlyUi = [...ui.classTypes].filter((c) => !api.classTypes.has(c));
      const onlyApi = [...api.classTypes].filter((c) => !ui.classTypes.has(c));
      if (onlyUi.length || onlyApi.length) {
        warning("hosts.format-drift", `workflow.json and workflow_api.json use different nodes (UI only: ${onlyUi.join(", ") || "-"}; API only: ${onlyApi.join(", ") || "-"})`, where);
      }
    }

    // bindings must point at real nodes/inputs
    const bindingTargets = [
      ...m.motion.inputs.flatMap((i) => (i.bindings ?? []).map((b) => ({ b, owner: `input "${i.id}"` }))),
      ...m.parameters.flatMap((p) => (p.bindings ?? []).map((b) => ({ b, owner: `parameter "${p.id}"` }))),
    ];
    for (const { b, owner } of bindingTargets) {
      if (api?.workflow) {
        const node = api.workflow[b.node_id];
        if (!node) error("hosts.binding-node", `${owner} binds to missing node ${b.node_id}`, host.workflow_api!);
        else if (!(b.input in node.inputs)) error("hosts.binding-input", `${owner} binds to missing input "${b.input}" on node ${b.node_id}`, host.workflow_api!);
      } else if (ui?.workflow && !ui.nodeIds.has(b.node_id)) {
        error("hosts.binding-node", `${owner} binds to missing node ${b.node_id}`, host.workflow);
      }
    }

    // compatibility evidence: never claim support without a test record
    const tested = host.compatibility.tested;
    if (tested.length === 0) {
      warning("hosts.untested", "no test records: this package must not be approved or released yet", where);
    }
    for (const t of tested) {
      ref(t.evidence, ["test-evidence"], `${where}/compatibility/tested`);
      if (compareVersions(t.host_version, host.compatibility.min_version) < 0) {
        error("hosts.tested-below-min", `tested version ${t.host_version} is below min_version ${host.compatibility.min_version}`, where);
      }
    }
    if (tested.length > 0 && !tested.some((t) => compareVersions(t.host_version, host.compatibility.min_version) === 0)) {
      warning("hosts.min-untested", `min_version ${host.compatibility.min_version} has no test record`, where);
    }
  }

  return report(m);
}
