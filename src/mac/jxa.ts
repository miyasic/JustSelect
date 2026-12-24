import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function jxa<T>(script: string, args: string[], timeout: number): Promise<T> {
  try {
    const { stdout } = await run("/usr/bin/osascript", ["-l", "JavaScript", "-e", script, ...args], {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      timeout,
    });
    return JSON.parse(stdout) as T;
  } catch (error) {
    // execFile errors include the entire script and its arguments. JSON errors
    // may even quote a selection. Expose only the system diagnostic.
    const { killed, stderr } = error as { killed?: boolean; stderr?: string };
    if (killed) throw new Error("macOS timed out. Try again after allowing access.");
    throw new Error(stderr?.trim() || "Could not read text from macOS.");
  }
}
