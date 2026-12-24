import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type { Tool } from "../types";

export async function executable(path: string) {
  if (!isAbsolute(path)) return false;
  try {
    await access(path, constants.X_OK);
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

// Desktop installations may have a CLI inside the app but no symlink on the login shell's PATH.
export async function resolveFallback(
  tool: Tool,
  loginPath: string | undefined,
  home: string,
  available = executable,
): Promise<string | undefined> {
  if (loginPath && (await available(loginPath))) return loginPath;
  if (tool !== "codex") return;
  for (const root of ["/Applications", join(home, "Applications")]) {
    for (const app of ["Codex.app", "ChatGPT.app"]) {
      const resources = join(root, app, "Contents/Resources");
      for (const relative of ["codex-cli/CodexCLI.app/Contents/MacOS/codex", "codex"]) {
        const path = join(resources, relative);
        if (await available(path)) return path;
      }
    }
  }
}

export function loginCommand(tool: Tool, path?: string) {
  // The terminal may not have the same PATH as Raycast. Quote the resolved executable for a POSIX shell.
  const command = path ? "'" + path.replaceAll("'", "'\\''") + "'" : tool;
  return command + (tool === "claude" ? " auth login" : " login");
}
