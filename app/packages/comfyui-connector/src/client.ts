import type { comfyui } from "@mtl-motion/sdk";
import { ConnectorError } from "./errors.js";

export interface SystemStats {
  comfyuiVersion: string;
  os: string;
  pythonVersion: string;
  pytorchVersion: string;
  /** Frontend version this ComfyUI release asks for (not necessarily the one installed). */
  requiredFrontendVersion?: string;
  devices: { name: string; type: string; vramTotal?: number }[];
}

export interface ClientOptions {
  /** Per-request timeout in ms (default 10 s). */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** Validates a user-supplied ComfyUI address. Only http(s), no credentials, no path tricks. */
export function normaliseServerUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.includes("://") ? input : `http://${input}`);
  } catch {
    throw new ConnectorError("invalid-url", `"${input}" is not a valid address. Example: http://127.0.0.1:8188`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConnectorError("invalid-url", "Use an http:// or https:// address for ComfyUI.");
  }
  if (url.username || url.password) throw new ConnectorError("invalid-url", "Don't put a username or password in the address.");
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, "")}`;
}

/**
 * Thin client for the ComfyUI HTTP API. Talks only to the address the user configured;
 * never scans the network, never restarts or installs anything.
 */
export class ComfyClient {
  readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(baseUrl: string, opts: ClientOptions = {}) {
    this.baseUrl = normaliseServerUrl(baseUrl);
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.fetchImpl = opts.fetch ?? fetch;
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const url = `${this.baseUrl}${path}`;
    try {
      return await this.fetchImpl(url, { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      if (err.name === "TimeoutError" || err.name === "AbortError") {
        throw new ConnectorError("timeout", `ComfyUI at ${this.baseUrl} didn't answer within ${this.timeoutMs / 1000} s.`);
      }
      throw new ConnectorError(
        "unreachable",
        `Can't reach ComfyUI at ${this.baseUrl}. Check that ComfyUI is running and the address and port are right.`,
        err.cause?.code ?? err.message,
      );
    }
  }

  private async json<T>(path: string): Promise<T> {
    const res = await this.request(path);
    if (!res.ok) throw new ConnectorError("http-error", `ComfyUI returned ${res.status} for ${path}.`, await res.text().catch(() => ""));
    try {
      return (await res.json()) as T;
    } catch {
      throw new ConnectorError("not-comfyui", `${this.baseUrl} answered, but not like ComfyUI does.`);
    }
  }

  async systemStats(): Promise<SystemStats> {
    const raw = await this.json<{ system?: Record<string, unknown>; devices?: Record<string, unknown>[] }>("/system_stats");
    if (!raw.system || typeof raw.system.comfyui_version !== "string") {
      throw new ConnectorError("not-comfyui", `${this.baseUrl} answered, but not like ComfyUI does.`);
    }
    const s = raw.system;
    return {
      comfyuiVersion: s.comfyui_version as string,
      os: String(s.os ?? "unknown"),
      pythonVersion: String(s.python_version ?? "").split(" ")[0] ?? "",
      pytorchVersion: String(s.pytorch_version ?? ""),
      ...(typeof s.required_frontend_version === "string" && { requiredFrontendVersion: s.required_frontend_version }),
      devices: (raw.devices ?? []).map((d) => ({
        name: String(d.name ?? ""),
        type: String(d.type ?? ""),
        ...(typeof d.vram_total === "number" && { vramTotal: d.vram_total }),
      })),
    };
  }

  objectInfo(): Promise<comfyui.ObjectInfo> {
    return this.json<comfyui.ObjectInfo>("/object_info");
  }

  /** Reads a file under the user's ComfyUI data dir (e.g. "workflows/x.json"). Null if missing. */
  async readUserFile(path: string): Promise<string | null> {
    const res = await this.request(`/api/userdata/${encodeURIComponent(path)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new ConnectorError("http-error", `Couldn't read ${path} from ComfyUI (${res.status}).`);
    return res.text();
  }

  /** Writes a user file. Never overwrites: returns "exists" if the path is taken. */
  async createUserFile(path: string, body: string): Promise<"created" | "exists"> {
    const res = await this.request(`/api/userdata/${encodeURIComponent(path)}?overwrite=false`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    if (res.status === 409) return "exists";
    if (!res.ok) throw new ConnectorError("http-error", `ComfyUI refused to save ${path} (${res.status}).`, await res.text().catch(() => ""));
    return "created";
  }

  async deleteUserFile(path: string): Promise<boolean> {
    const res = await this.request(`/api/userdata/${encodeURIComponent(path)}`, { method: "DELETE" });
    if (res.status === 404) return false;
    if (!res.ok) throw new ConnectorError("http-error", `ComfyUI refused to delete ${path} (${res.status}).`);
    return true;
  }

  /** Uploads an image to ComfyUI's input folder. ComfyUI renames it if the name is taken. Returns the stored name. */
  async uploadImage(fileName: string, data: Uint8Array): Promise<string> {
    const form = new FormData();
    form.append("image", new Blob([new Uint8Array(data)]), fileName);
    form.append("type", "input");
    form.append("overwrite", "false");
    const res = await this.request("/upload/image", { method: "POST", body: form });
    if (!res.ok) throw new ConnectorError("http-error", `ComfyUI refused the image ${fileName} (${res.status}).`);
    const body = (await res.json()) as { name: string; subfolder?: string };
    return body.subfolder ? `${body.subfolder}/${body.name}` : body.name;
  }
}
