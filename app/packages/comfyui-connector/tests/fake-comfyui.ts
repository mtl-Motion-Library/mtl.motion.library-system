/** In-memory stand-in for the ComfyUI endpoints the connector uses, built from real 0.47.0 responses. */
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

export interface FakeComfy {
  url: string;
  files: Map<string, string>;
  inputs: Map<string, Buffer>;
  stats: any;
  objectInfo: Record<string, unknown>;
  close(): Promise<void>;
}

export async function startFakeComfy(): Promise<FakeComfy> {
  const state = {
    files: new Map<string, string>(),
    inputs: new Map<string, Buffer>(),
    stats: fixture("system_stats-0.47.0.json"),
    objectInfo: fixture("object_info-0.47.0.json") as Record<string, unknown>,
  };
  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = Buffer.concat(chunks);
    const send = (status: number, data?: unknown, type = "application/json") => {
      res.writeHead(status, { "content-type": type });
      res.end(data === undefined ? undefined : typeof data === "string" ? data : JSON.stringify(data));
    };
    if (url.pathname === "/system_stats") return send(200, state.stats);
    if (url.pathname === "/object_info") return send(200, state.objectInfo);
    if (url.pathname.startsWith("/api/userdata/")) {
      const file = decodeURIComponent(url.pathname.slice("/api/userdata/".length));
      if (req.method === "GET") return state.files.has(file) ? send(200, state.files.get(file), "text/plain") : send(404, "not found", "text/plain");
      if (req.method === "DELETE") return state.files.delete(file) ? send(204) : send(404, "not found", "text/plain");
      if (req.method === "POST") {
        if (url.searchParams.get("overwrite") === "false" && state.files.has(file)) return send(409, "exists", "text/plain");
        state.files.set(file, body.toString("utf8"));
        return send(200, file);
      }
    }
    if (url.pathname === "/upload/image" && req.method === "POST") {
      const form = await new Request("http://x", { method: "POST", headers: { "content-type": req.headers["content-type"]! }, body }).formData();
      const image = form.get("image") as File;
      let name = image.name;
      for (let i = 1; state.inputs.has(name); i++) name = image.name.replace(/(\.[^.]+)$/, ` (${i})$1`);
      state.inputs.set(name, Buffer.from(await image.arrayBuffer()));
      return send(200, { name, subfolder: "", type: "input" });
    }
    send(404, "not found", "text/plain");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return Object.assign(state, { url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => server.close(() => r())) });
}
