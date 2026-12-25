import { spawn, type SpawnOptionsWithoutStdio } from "node:child_process";
import { createInterface } from "node:readline";
import { AppError } from "./failures";
import type { parseSlackLink } from "../mac/slack";

export type SlackLink = NonNullable<ReturnType<typeof parseSlackLink>>;
type ReadTool = { name: string; inputSchema: { properties?: Record<string, unknown>; required?: string[] } };
type Inventory = { data: { name: string; tools: Record<string, ReadTool> }[]; nextCursor?: string };
type Response = { isError?: boolean; content?: { type: string; text?: string }[]; structuredContent?: unknown };

function failure(message: string) {
  return new AppError("slack", message, "codex");
}

// Resolve only the Slack reader exposed by Codex Apps or the configured Slack MCP server.
export function reader(inventory: Inventory, server: "codex_apps" | "slack") {
  const tools = inventory.data.find((item) => item.name === server)?.tools ?? {};
  return Object.values(tools).find(
    ({ name }) =>
      name === "slack_read_thread" ||
      (server === "codex_apps" && /^(?:mcp__codex_apps__)?(?:slack(?:\.|_{1,2}))?slack_read_thread$/.test(name)),
  );
}

export function threadArguments(tool: ReadTool, link: SlackLink) {
  const { properties = {}, required = [] } = tool.inputSchema;
  const field = (...keys: string[]) => keys.find((key) => Object.hasOwn(properties, key));
  const channel = field("channel_id", "channel", "channelId");
  const time = field("thread_ts", "message_ts", "ts", "threadTs", "messageTs", "timestamp");
  const url = field("url", "permalink", "message_url", "thread_url");
  const args: Record<string, string> = {};
  if (channel && time) {
    args[channel] = link.channel;
    args[time] = link.ts;
  } else if (url) args[url] = link.url;
  if (!Object.keys(args).length || required.some((key) => !Object.hasOwn(args, key)))
    throw failure("The Slack reader uses an unsupported input format.");
  return args;
}

function messageText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map(messageText).filter(Boolean).join("\n");
  if (!value || typeof value !== "object") return "";
  const data = value as Record<string, unknown>;
  if (data.ok === false || data.error) throw failure("Slack could not read this thread. Check access to the message.");
  if (Array.isArray(data.messages)) return messageText(data.messages);
  if (typeof data.text === "string") {
    const author = data.user_name ?? data.username ?? data.user ?? data.author;
    const time = data.time ?? data.ts;
    const header = [author, time].filter((part) => typeof part === "string").join(" · ");
    return [header, data.text].filter(Boolean).join("\n");
  }
  return Object.keys(data).length ? JSON.stringify(data) : "";
}

export function threadContent(result: Response) {
  if (result.isError) throw failure("Slack could not read this thread. Check access to the message.");
  const text =
    result.content
      ?.filter((item) => item.type === "text")
      .map(({ text }) => {
        if (!text) return "";
        let value: unknown = text;
        try {
          value = JSON.parse(text);
        } catch {
          /* Plain text is also a valid MCP result. */
        }
        return messageText(value);
      })
      .filter(Boolean)
      .join("\n") || messageText(result.structuredContent);
  if (!text.trim() || /^ERROR:/i.test(text.trimStart()))
    throw failure("Slack returned no readable messages. Check access to this thread.");
  return text;
}

// No model turn is started. Only inventory queries and a single explicit read can be issued.
export function codexSlack(
  path: string,
  options: SpawnOptionsWithoutStdio,
  signal: AbortSignal,
  link: SlackLink,
): Promise<string>;
export function codexSlack(path: string, options: SpawnOptionsWithoutStdio, signal: AbortSignal): Promise<boolean>;
export async function codexSlack(
  path: string,
  options: SpawnOptionsWithoutStdio,
  signal: AbortSignal,
  link?: SlackLink,
): Promise<boolean | string> {
  signal.throwIfAborted();
  const child = spawn(path, ["app-server", "--listen", "stdio://", "-c", "features.hooks=false"], options);
  const lines = createInterface({ input: child.stdout });
  const events = lines[Symbol.asyncIterator]();
  child.stderr.resume();
  const close = () => {
    lines.close();
    child.stdin.destroy();
    child.kill();
  };
  child.once("error", close);
  child.stdin.on("error", close);
  signal.addEventListener("abort", close, { once: true });
  let timedOut = false;
  const timer = setTimeout(
    () => {
      timedOut = true;
      close();
    },
    link ? 90000 : 30000,
  );
  let id = 0;
  async function call<T>(method: string, params: object): Promise<T> {
    signal.throwIfAborted();
    child.stdin.write(JSON.stringify({ id: ++id, method, params }) + "\n");
    while (true) {
      const line = await events.next();
      if (line.done) throw failure("Codex stopped before Slack responded.");
      const msg = JSON.parse(line.value);
      if (msg.method) {
        if (msg.id != null) throw failure("Slack needs authorization. Connect it in Codex first.");
        continue;
      }
      if (msg.id !== id) continue;
      if (msg.error || !msg.result)
        throw failure("Codex could not complete " + method + ". Check your Codex version and Slack connection.");
      return msg.result as T;
    }
  }

  try {
    await call("initialize", {
      clientInfo: { name: "just_select", title: "Just Select", version: "1.0.0" },
      capabilities: { experimentalApi: true },
    });
    child.stdin.write('{"method":"initialized"}\n');
    const { thread } = await call<{ thread: { id: string } }>("thread/start", {
      ephemeral: true,
      sandbox: "read-only",
      approvalPolicy: "never",
    });
    const threadId = thread.id;
    if (!threadId) throw failure("Codex did not start a temporary session.");
    for (const server of ["codex_apps", "slack"] as const) {
      const inventory = await call<Inventory>("mcpServerStatus/list", { threadId, serverName: server });
      const tool = reader(inventory, server);
      if (!tool) continue;
      if (!link) return true;
      const result = await call<Response>("mcpServer/tool/call", {
        threadId,
        server,
        tool: tool.name,
        arguments: threadArguments(tool, link),
      });
      return threadContent(result);
    }
    throw failure("Slack thread reading is unavailable in Codex.");
  } catch (err) {
    signal.throwIfAborted();
    if (timedOut) throw new AppError("timeout", "Codex timed out while connecting to Slack.", "codex");
    if (err instanceof AppError) throw err;
    throw failure("Unable to read the Codex Slack response.");
  } finally {
    signal.removeEventListener("abort", close);
    clearTimeout(timer);
    close();
  }
}
