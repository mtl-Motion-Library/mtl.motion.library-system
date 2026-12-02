/**
 * ComfyUI has two workflow formats that are NOT interchangeable:
 * - UI (editor) format, e.g. workflow.json: a LiteGraph graph with nodes, links and layout.
 * - API (prompt) format, e.g. workflow_api.json: a map of node id -> { class_type, inputs }.
 */

/** A link reference inside an API-format input: [sourceNodeId, outputIndex]. */
export type ApiLink = [string | number, number];

export interface ApiNode {
  class_type: string;
  inputs: Record<string, unknown>;
  _meta?: { title?: string };
}

export type ApiWorkflow = Record<string, ApiNode>;

export interface UiNode {
  id: number | string;
  type: string;
  mode?: number;
  /** Inputs with `widget` are editor widgets; their order matches `widgets_values`. */
  inputs?: { name: string; type?: string; link: number | null; widget?: { name: string } }[];
  outputs?: { name: string; type?: string; links: number[] | null }[];
  widgets_values?: unknown;
}

/** LiteGraph serialises links as tuples (schema 0.4) or objects (schema 1). */
export type UiLink =
  | [number, number | string, number, number | string, number, string]
  | { id: number; origin_id: number | string; origin_slot: number; target_id: number | string; target_slot: number; type: string };

export interface UiWorkflow {
  nodes: UiNode[];
  links?: UiLink[];
  definitions?: { subgraphs?: { id: string; nodes?: UiNode[]; links?: UiLink[] }[] };
  version?: number;
  [key: string]: unknown;
}

/** Editor-only nodes that never reach the server and need no installation. */
export const FRONTEND_ONLY_NODE_TYPES: ReadonlySet<string> = new Set([
  "Note",
  "MarkdownNote",
  "Reroute",
  "PrimitiveNode",
]);

export type WorkflowFormat = "ui" | "api" | "unknown";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function detectWorkflowFormat(data: unknown): WorkflowFormat {
  if (!isObject(data)) return "unknown";
  if (Array.isArray(data.nodes)) return "ui";
  const entries = Object.values(data);
  if (entries.length > 0 && entries.every((n) => isObject(n) && typeof n.class_type === "string" && isObject(n.inputs))) {
    return "api";
  }
  return "unknown";
}

export function isApiLink(value: unknown): value is ApiLink {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    (typeof value[0] === "string" || typeof value[0] === "number") &&
    Number.isInteger(value[1])
  );
}
