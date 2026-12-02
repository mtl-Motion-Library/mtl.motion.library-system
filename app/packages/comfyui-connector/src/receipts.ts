import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ApplyReceipt } from "./apply.js";

/** Where the app keeps local state. Override with CML_STATE_DIR. (SQLite replaces this file in the app milestone.) */
export function defaultStateDir(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  if (env.CML_STATE_DIR) return env.CML_STATE_DIR;
  if (platform === "win32") return path.win32.join(env.APPDATA ?? path.win32.join(os.homedir(), "AppData", "Roaming"), "CreativeMotionLibrary");
  return path.join(env.XDG_STATE_HOME ?? path.join(os.homedir(), ".local", "state"), "creative-motion-library");
}

export class ReceiptStore {
  constructor(private readonly dir: string = defaultStateDir()) {}
  private get file() {
    return path.join(this.dir, "applied.json");
  }
  async list(): Promise<ApplyReceipt[]> {
    try {
      return JSON.parse(await readFile(this.file, "utf8")) as ApplyReceipt[];
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
  }
  private async save(list: ApplyReceipt[]) {
    await mkdir(this.dir, { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, `${JSON.stringify(list, null, 2)}\n`);
    await rename(tmp, this.file); // atomic replace
  }
  async add(r: ApplyReceipt) {
    await this.save([...(await this.list()), r]);
  }
  async remove(r: ApplyReceipt) {
    await this.save((await this.list()).filter((x) => !(x.server === r.server && x.workflowPath === r.workflowPath)));
  }
}
