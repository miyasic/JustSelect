import { Cache, LocalStorage } from "@raycast/api";
import { execFile } from "node:child_process";
import { tmpdir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { getSettings } from "../preferences";
import { toolsByPriority, type Tool } from "../types";
import { codexSlack } from "./codex-slack";
import { AppError } from "./failures";
import { executable, resolveFallback } from "./paths";

const execute = promisify(execFile);
const defaults = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
const { username, homedir, shell } = userInfo();

export interface Executable {
  tool: Tool;
  path: string;
  loginPath?: string;
}

function environment(bin?: Executable): NodeJS.ProcessEnv {
  const paths = [bin && dirname(bin.path), ...defaults, bin?.loginPath, process.env.PATH];
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: homedir,
    USER: username,
    LOGNAME: username,
    PATH: paths.filter(Boolean).join(":"),
  };
  // Use the interactive CLI sign-in, even if the parent environment also contains API credentials.
  for (const name of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "CODEX_API_KEY"]) {
    delete env[name];
  }
  if (bin?.tool === "agy") {
    delete env.GEMINI_API_KEY;
    delete env.GOOGLE_API_KEY;
    delete env.GOOGLE_GEMINI_BASE_URL;
  }
  return env;
}

export function processOptions(bin: Executable) {
  const env = environment(bin);
  if (bin.tool === "claude") {
    env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = "1";
    env.DISABLE_AUTOUPDATER = "1";
  }
  return { cwd: tmpdir(), env };
}

async function loginShell(tool: Tool, signal?: AbortSignal): Promise<{ path?: string; loginPath?: string }> {
  try {
    // Only the known command names can reach the shell. Never interpolate a preference or the input text.
    const name = toolsByPriority.find((name) => name === tool);
    if (!name) return {};
    const command = "printf '\\n__just_select__\\n'; command -v " + name + "; /usr/bin/printenv PATH";
    const { stdout } = await execute(shell || "/bin/zsh", ["-lc", command], {
      cwd: tmpdir(),
      env: environment(),
      timeout: 4000,
      signal,
    });
    const [path, loginPath] = (stdout.split("__just_select__\n")[1] || "").trimEnd().split("\n");
    if (loginPath) return { path, loginPath };
    return { loginPath: path };
  } catch {
    signal?.throwIfAborted();
    return {};
  }
}

export async function findTool(tool: Tool, signal?: AbortSignal): Promise<Executable | undefined> {
  signal?.throwIfAborted();
  const custom = getSettings()[`${tool}Path`]?.trim();
  const paths = custom
    ? [custom.replace(/^~(?=\/|$)/, homedir)]
    : [join(homedir, ".local/bin", tool), join("/opt/homebrew/bin", tool), join("/usr/local/bin", tool)];
  if (!custom && tool === "claude") paths.push(join(homedir, ".claude/local/claude"));

  const key = "cli." + tool + (custom ? ".custom" : "");
  const stored = await LocalStorage.getItem<string>(key);
  let cached: Executable | undefined;
  if (stored) {
    try {
      cached = JSON.parse(stored);
    } catch {
      await LocalStorage.removeItem(key);
    }
  }
  const path = (await Promise.all(paths.map(async (p) => ((await executable(p)) ? p : undefined)))).find(Boolean);
  if (custom && !path) return;
  if (
    cached?.tool === tool &&
    typeof cached.path === "string" &&
    (!path || path === cached.path) &&
    (await executable(cached.path))
  )
    return cached;

  // A script in a standard directory can still need a Node installation supplied by the login shell.
  if (
    path &&
    (await Promise.all([dirname(path), ...defaults].map((dir) => executable(join(dir, "node"))))).some(Boolean)
  ) {
    return { path, tool };
  }
  const login = await loginShell(tool, signal);
  const resolved = path ?? (await resolveFallback(tool, login.path, homedir));
  signal?.throwIfAborted();
  if (!resolved) {
    await LocalStorage.removeItem(key);
    return;
  }
  const result = { path: resolved, tool, loginPath: login.loginPath };
  await LocalStorage.setItem(key, JSON.stringify(result));
  return result;
}

export async function selectedTool(signal: AbortSignal): Promise<Executable> {
  const configured = getSettings().aiTool;
  const tools = configured === "auto" ? toolsByPriority : [configured];
  for (const tool of tools) {
    const bin = await findTool(tool, signal);
    if (bin) return bin;
  }
  if (configured === "auto") throw new AppError("missing", "No AI tool found.");
  throw new AppError("missing", "Could not find " + configured + ".", configured);
}

export async function version(bin: Executable, signal?: AbortSignal) {
  try {
    const { stdout, stderr } = await execute(bin.path, ["--version"], {
      ...processOptions(bin),
      timeout: 5000,
      signal,
    });
    return (stdout.trim() || stderr.trim()).split("\n")[0] || "Unknown version";
  } catch {
    signal?.throwIfAborted();
    return "Version unavailable";
  }
}

export async function slackConnected(bin: Executable, signal: AbortSignal) {
  if (bin.tool === "codex") return codexSlack(bin.path, processOptions(bin), signal);
  const { stdout, stderr } = await execute(bin.path, ["mcp", "list"], {
    ...processOptions(bin),
    timeout: 30000,
    signal,
  });
  if (bin.tool === "agy")
    return stdout.split("\n").some((line) => /\bslack\b/i.test(line) && !/disabled|disconnected|failed/i.test(line));
  return (stdout + "\n" + stderr)
    .split("\n")
    .some((line) => /\bslack\b/i.test(line) && /\bconnected\b/i.test(line) && !/\bnot connected\b/i.test(line));
}

export async function agyModels(bin: Executable, signal: AbortSignal, refresh = false) {
  const cache = new Cache({ namespace: "agy-models" });
  const key = bin.path;
  const cached = cache.get(key);
  if (!refresh && cached && Date.now() - Number(cached.split("\n", 1)[0]) < 3600000) {
    return cached.slice(cached.indexOf("\n") + 1);
  }
  const { stdout } = await execute(bin.path, ["models"], { ...processOptions(bin), signal, timeout: 15000 });
  if (/^gemini-/m.test(stdout)) cache.set(key, Date.now() + "\n" + stdout);
  return stdout;
}
