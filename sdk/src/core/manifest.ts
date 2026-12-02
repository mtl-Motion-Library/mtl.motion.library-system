/** TypeScript view of an MPF 1.0 manifest. The JSON Schema in /schema is authoritative. */
export const MPF_FORMAT = "mpf";
export const MPF_VERSION = "1.0.0";
export const MANIFEST_FILENAME = "manifest.json";

export type Category = "transition" | "effect" | "motion-graphic" | "text-animation" | "camera-motion";
export type InputType = "image" | "video" | "image-sequence" | "mask" | "text" | "audio";
export type OutputType = "image" | "video" | "image-sequence" | "mask";
export type ParameterType = "number" | "integer" | "boolean" | "enum" | "color" | "string";
export type FileRole =
  | "readme"
  | "license"
  | "changelog"
  | "motion-definition"
  | "workflow"
  | "workflow-api"
  | "preview-thumbnail"
  | "preview-poster"
  | "preview-video"
  | "asset"
  | "test"
  | "test-evidence"
  | "other";

export interface HostBinding {
  host: "comfyui";
  node_id: string;
  input: string;
}

export interface MotionInput {
  id: string;
  type: InputType;
  required: boolean;
  description?: string;
  bindings?: HostBinding[];
}

export interface MotionOutput {
  id: string;
  type: OutputType;
  format?: string;
  description?: string;
}

export interface Parameter {
  id: string;
  name: string;
  description?: string;
  type: ParameterType;
  scope: "build" | "host";
  default: unknown;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { value: string | number | boolean; label: string }[];
  bindings?: HostBinding[];
}

export interface RequiredNode {
  class_type: string;
  source: "core" | "custom";
  dependency?: string;
}

export interface TestRecord {
  host_version: string;
  date: string;
  os: string;
  device?: string;
  evidence: string;
}

export interface ComfyUIHost {
  adapter: "comfyui";
  support_type: "workflow-only" | "custom-node" | "hybrid";
  workflow: string;
  workflow_api?: string;
  required_nodes: RequiredNode[];
  compatibility: { min_version: string; max_version?: string; tested: TestRecord[] };
}

export interface Dependency {
  id: string;
  type: "custom-node" | "model" | "python-package" | "other";
  name: string;
  version?: string;
  source?: string;
  sha256?: string;
  required: boolean;
  approved?: boolean;
}

export interface PackageFile {
  path: string;
  role: FileRole;
  sha256?: string;
  size?: number;
}

export interface Manifest {
  format: typeof MPF_FORMAT;
  format_version: string;
  id: string;
  name: string;
  version: string;
  publisher: { id: string; name: string; url?: string };
  category: Category;
  description: string;
  tags: string[];
  visibility: "free" | "premium";
  motion: {
    definition?: string;
    duration_seconds: number;
    fps: number;
    resolution: { width: number; height: number };
    inputs: MotionInput[];
    outputs: MotionOutput[];
  };
  parameters: Parameter[];
  hosts: ComfyUIHost[];
  preview: { thumbnail: string; poster?: string; video?: string };
  dependencies: Dependency[];
  license: { type: "spdx" | "proprietary"; spdx_id?: string; file: string };
  sdk: { minimum_version: string };
  files: PackageFile[];
}
