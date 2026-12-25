import { setTimeout as delay } from "node:timers/promises";
import type { Tool } from "../types";
import { AppError } from "./failures";

// Claude can emit init before the hosted Slack connector has finished connecting.
export function streamEnvironment(env: NodeJS.ProcessEnv, tool: Tool, slack: boolean): NodeJS.ProcessEnv {
  return tool === "claude" && slack ? { ...env, MCP_CONNECTION_NONBLOCKING: "0" } : env;
}

const retryDelay = 2000;

export async function retryClaudeSlack(
  read: () => Promise<string>,
  signal: AbortSignal,
  deadline: number,
  wait = (ms: number) => delay(ms, undefined, { signal }),
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    if (Date.now() >= deadline) throw new AppError("slackPending", "", "claude");
    try {
      return await read();
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof AppError) || error.kind !== "slackPending") throw error;
      if (attempt > 0 || Date.now() + retryDelay >= deadline) throw error;
      await wait(retryDelay);
    }
  }
}
