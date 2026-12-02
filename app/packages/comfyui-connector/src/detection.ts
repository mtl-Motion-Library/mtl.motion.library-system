import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export type InstallKind = "portable" | "manual" | "desktop" | "unknown";

export interface InstallInfo {
  kind: InstallKind;
  /** The folder the user picked. */
  selected: string;
  /** Folder that holds user/, input/, output/, models/, custom_nodes/. */
  dataDir?: string;
  /** Folder that holds ComfyUI's code (main.py). Not inside the data folder for ComfyUI Desktop. */
  codeDir?: string;
  version?: string;
  workflowsDir?: string;
  inputDir?: string;
  customNodes: string[];
  notes: string[];
}

const exists = async (p: string, type: "file" | "dir") => {
  try {
    const s = await stat(p);
    return type === "file" ? s.isFile() : s.isDirectory();
  } catch {
    return false;
  }
};

async function readVersion(codeDir: string): Promise<string | undefined> {
  for (const [file, re] of [
    ["comfyui_version.py", /__version__\s*=\s*["']([^"']+)["']/],
    ["pyproject.toml", /^version\s*=\s*"([^"]+)"/m],
  ] as const) {
    try {
      const m = re.exec(await readFile(path.join(codeDir, file), "utf8"));
      if (m?.[1]) return m[1];
    } catch {
      /* try next */
    }
  }
  return undefined;
}

async function listCustomNodes(dataDir: string): Promise<string[]> {
  try {
    const entries = await readdir(path.join(dataDir, "custom_nodes"), { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "__pycache__")
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

/**
 * Inspects a folder the user selected and says what kind of ComfyUI install it is.
 * Reads a few known files only. Never runs anything and never scans the disk.
 */
export async function inspectInstall(selected: string): Promise<InstallInfo> {
  const dir = path.resolve(selected);
  const isCode = async (d: string) => (await exists(path.join(d, "main.py"), "file")) && (await exists(path.join(d, "comfy"), "dir"));
  const finish = async (kind: InstallKind, codeDir: string | undefined, dataDir: string, notes: string[] = []): Promise<InstallInfo> => {
    const version = codeDir ? await readVersion(codeDir) : undefined;
    return {
      kind,
      selected: dir,
      dataDir,
      ...(codeDir !== undefined && { codeDir }),
      ...(version !== undefined && { version }),
      workflowsDir: path.join(dataDir, "user", "default", "workflows"),
      inputDir: path.join(dataDir, "input"),
      customNodes: await listCustomNodes(dataDir),
      notes,
    };
  };

  // Portable: <root>/python_embeded + <root>/ComfyUI. Accept either folder being selected.
  if ((await exists(path.join(dir, "python_embeded"), "dir")) && (await isCode(path.join(dir, "ComfyUI")))) {
    const code = path.join(dir, "ComfyUI");
    return finish("portable", code, code);
  }
  if ((await isCode(dir)) && (await exists(path.join(dir, "..", "python_embeded"), "dir"))) {
    return finish("portable", dir, dir);
  }
  if (await isCode(dir)) return finish("manual", dir, dir);

  // ComfyUI Desktop keeps user data in a base folder without main.py.
  if ((await exists(path.join(dir, "user"), "dir")) && (await exists(path.join(dir, "models"), "dir"))) {
    return finish("desktop", undefined, dir, [
      "Looks like a ComfyUI Desktop data folder. The version is read from the running app instead.",
      "Desktop detection follows the documented folder layout and has not been checked on a real Desktop install yet.",
    ]);
  }
  return {
    kind: "unknown",
    selected: dir,
    customNodes: [],
    notes: ["This folder doesn't look like ComfyUI. Pick the folder that contains main.py, ComfyUI_windows_portable, or your ComfyUI Desktop data folder."],
  };
}

/**
 * Well-known places to suggest in the folder picker. Only fixed paths; nothing is searched.
 */
export async function suggestedInstallDirs(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): Promise<string[]> {
  if (platform !== "win32") return [];
  const out = new Set<string>();
  const appData = env.APPDATA;
  if (appData) {
    try {
      const cfg = JSON.parse(await readFile(path.join(appData, "ComfyUI", "config.json"), "utf8")) as { basePath?: unknown };
      if (typeof cfg.basePath === "string" && cfg.basePath) out.add(cfg.basePath);
    } catch {
      /* Desktop not installed */
    }
  }
  if (env.USERPROFILE) out.add(path.win32.join(env.USERPROFILE, "Documents", "ComfyUI"));
  return [...out];
}
