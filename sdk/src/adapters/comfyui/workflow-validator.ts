import {
  FRONTEND_ONLY_NODE_TYPES,
  detectWorkflowFormat,
  isApiLink,
  type ApiWorkflow,
  type UiLink,
  type UiNode,
  type UiWorkflow,
} from "./workflow-types.js";

export interface WorkflowIssue {
  level: "error" | "warning";
  code: string;
  message: string;
}

export interface WorkflowCheck<T> {
  workflow?: T;
  /** Node class types that must exist on the ComfyUI server. */
  classTypes: Set<string>;
  nodeIds: Set<string>;
  issues: WorkflowIssue[];
}

const err = (code: string, message: string): WorkflowIssue => ({ level: "error", code, message });


/** Structural checks for an API-format workflow (workflow_api.json). */
export function checkApiWorkflow(data: unknown): WorkflowCheck<ApiWorkflow> {
  const classTypes = new Set<string>();
  const nodeIds = new Set<string>();
  const issues: WorkflowIssue[] = [];
  const format = detectWorkflowFormat(data);
  if (format !== "api") {
    issues.push(err("comfyui.api.format", `expected API (prompt) format, found ${format === "ui" ? "UI (editor) format" : "an unrecognised structure"}`));
    return { classTypes, nodeIds, issues };
  }
  const wf = data as ApiWorkflow;
  for (const [id, node] of Object.entries(wf)) {
    nodeIds.add(id);
    classTypes.add(node.class_type);
  }
  for (const [id, node] of Object.entries(wf)) {
    for (const [name, value] of Object.entries(node.inputs)) {
      if (isApiLink(value) && !nodeIds.has(String(value[0]))) {
        issues.push(err("comfyui.api.dangling-link", `node ${id} (${node.class_type}) input "${name}" points at missing node ${String(value[0])}`));
      }
    }
  }
  if (nodeIds.size === 0) issues.push(err("comfyui.api.empty", "workflow has no nodes"));
  return { workflow: wf, classTypes, nodeIds, issues };
}

function linkEnds(link: UiLink): { id: number; origin: string; target: string } {
  return Array.isArray(link)
    ? { id: link[0], origin: String(link[1]), target: String(link[3]) }
    : { id: link.id, origin: String(link.origin_id), target: String(link.target_id) };
}

/** Structural checks for a UI-format workflow (workflow.json), including subgraphs. */
export function checkUiWorkflow(data: unknown): WorkflowCheck<UiWorkflow> {
  const classTypes = new Set<string>();
  const nodeIds = new Set<string>();
  const issues: WorkflowIssue[] = [];
  const format = detectWorkflowFormat(data);
  if (format !== "ui") {
    issues.push(err("comfyui.ui.format", `expected UI (editor) format, found ${format === "api" ? "API (prompt) format" : "an unrecognised structure"}`));
    return { classTypes, nodeIds, issues };
  }
  const wf = data as UiWorkflow;
  const subgraphIds = new Set((wf.definitions?.subgraphs ?? []).map((s) => s.id));

  const visit = (nodes: UiNode[], links: UiLink[] | undefined, scope: string, collectIds: boolean) => {
    const ids = new Set<string>();
    for (const node of nodes) {
      if (typeof node.type !== "string" || node.type === "") {
        issues.push(err("comfyui.ui.node-type", `${scope}: node ${String(node.id)} has no type`));
        continue;
      }
      ids.add(String(node.id));
      if (collectIds) nodeIds.add(String(node.id));
      if (!subgraphIds.has(node.type) && !FRONTEND_ONLY_NODE_TYPES.has(node.type)) classTypes.add(node.type);
    }
    const linkIds = new Set<number>();
    for (const link of links ?? []) {
      const { id, origin, target } = linkEnds(link);
      linkIds.add(id);
      // subgraph links may use negative ids for the subgraph's own input/output slots
      for (const end of [origin, target]) {
        if (!ids.has(end) && !end.startsWith("-")) {
          issues.push(err("comfyui.ui.dangling-link", `${scope}: link ${id} references missing node ${end}`));
        }
      }
    }
    for (const node of nodes) {
      for (const input of node.inputs ?? []) {
        if (input.link !== null && input.link !== undefined && !linkIds.has(input.link)) {
          issues.push(err("comfyui.ui.missing-link", `${scope}: node ${String(node.id)} input "${input.name}" uses unknown link ${input.link}`));
        }
      }
    }
  };

  visit(wf.nodes, wf.links, "workflow", true);
  for (const sg of wf.definitions?.subgraphs ?? []) visit(sg.nodes ?? [], sg.links, `subgraph ${sg.id}`, false);
  if (wf.nodes.length === 0) issues.push(err("comfyui.ui.empty", "workflow has no nodes"));
  return { workflow: wf, classTypes, nodeIds, issues };
}

/** Shape of GET /object_info on a running ComfyUI server (only the parts we use). */
export type ObjectInfo = Record<string, { input?: { required?: Record<string, unknown>; optional?: Record<string, unknown> } }>;

/**
 * Compares an API workflow against a live server's /object_info.
 * Reports node types the server does not have and required inputs the workflow leaves unset.
 */
export function checkAgainstObjectInfo(wf: ApiWorkflow, info: ObjectInfo): { missingNodes: string[]; issues: WorkflowIssue[] } {
  const missing = new Set<string>();
  const issues: WorkflowIssue[] = [];
  for (const [id, node] of Object.entries(wf)) {
    const def = info[node.class_type];
    if (!def) {
      missing.add(node.class_type);
      continue;
    }
    for (const [name, spec] of Object.entries(def.input?.required ?? {})) {
      if (Array.isArray(spec) && spec[0] === "COMFY_AUTOGROW_V3") {
        if (!Object.keys(node.inputs).some((k) => k.startsWith(`${name}.`))) {
          issues.push(err("comfyui.server.missing-input", `node ${id} (${node.class_type}) has no "${name}.*" inputs`));
        }
        continue;
      }
      if (!(name in node.inputs)) {
        issues.push(err("comfyui.server.missing-input", `node ${id} (${node.class_type}) is missing required input "${name}"`));
      }
    }
  }
  for (const cls of missing) issues.push(err("comfyui.server.missing-node", `server has no node type "${cls}"`));
  return { missingNodes: [...missing].sort(), issues };
}
