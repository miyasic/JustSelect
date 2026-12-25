import type { Tier } from "../types";
const efforts = { fast: "low", balanced: "medium", best: "high" };

export function agyModel(list: string, tier: Tier, rejected?: string) {
  const effort = efforts[tier];
  const ids = list
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((id) => /^gemini-[a-z0-9.-]+$/.test(id) && id.endsWith("-" + effort) && id !== rejected);
  // Never fall back to the agent's default: it can be a different provider.
  for (const family of ["gemini-4-neon", "gemini-helium", "gemini-4-hydrogen"]) {
    const id = family + "-" + effort;
    if (ids.includes(id)) return id;
  }
  if (ids.length) return ids[0];
  throw new Error("No Gemini model with " + effort + " effort is available. Check agy models or choose another tier.");
}

export function agyArguments(model: string, slack: boolean) {
  const deny = ["read_file", "write_file", "command", "read_url", "execute_url", "download_url"];
  if (!slack) deny.push("mcp");
  const settings = {
    agentMode: "",
    toolPermission: slack ? "request-review" : "strict",
    permissions: {
      allow: slack ? ["mcp(slack/slack_read_thread)"] : [],
      deny: deny.map((action) => action + "(*)"),
    },
  };
  return [
    "--no-server",
    "--sandbox",
    "--disable-slash-commands",
    "--settings",
    JSON.stringify(settings),
    "--model",
    model,
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--print-timeout",
    "90s",
  ];
}

// A single JSON line prevents multiline selections from starting additional turns.
export function agyInput(system: string, prompt: string, slack: boolean) {
  const rules = slack
    ? "Call call_mcp_tool directly with ServerName slack, ToolName slack_read_thread and Arguments {channel_id, message_ts}. Both arguments are strings. Do not inspect tool definitions or files."
    : "Respond with text only. Do not use tools.";
  return JSON.stringify({ event: "user", message: { content: [rules, system, prompt].join("\n\n") } }) + "\n";
}

export interface AgyEvent {
  event: string;
  init?: { permission_mode?: string };
  step_update?: {
    step_index: number;
    step_type: string;
    state: string;
    text_delta?: string;
    tool_name?: string;
    subagent_info?: unknown;
    tool_info?: { name?: string; parameters?: Record<string, unknown>; error?: unknown };
  };
  result?: { status: string; response?: string; error?: { message?: string } | string };
}

export class AgyStream {
  private text = "";
  private result?: string;
  private readStep?: number;
  private readDone = false;

  constructor(
    private onText: (text: string) => void,
    private slack: boolean,
  ) {}

  write(data: AgyEvent) {
    if (data.event === "init" && data.init?.permission_mode !== (this.slack ? "request-review" : "strict"))
      throw new Error("Unexpected Antigravity permission mode. Check your CLI version.");
    const step = data.step_update;
    if (step?.subagent_info) throw new Error("Unexpected subagent request.");
    if (step && (step.step_type === "tool" || step.tool_info || step.tool_name)) {
      const name = step.tool_name ?? step.tool_info?.name;
      const args = step.tool_info?.parameters;
      // agy may try to inspect the MCP schema first. File access stays denied.
      // Only tolerate the pending and rejected events, never a successful read.
      if (
        this.slack &&
        name === "read_file" &&
        typeof args?.Path === "string" &&
        args.Path.endsWith("/.gemini/antigravity-cli/mcp/slack/slack_read_thread.json") &&
        (step.state === "ACTIVE" || (step.state === "ERROR" && step.tool_info?.error))
      )
        return;
      const reader =
        name === "call_mcp_tool" &&
        (args?.ServerName ?? args?.server_name) === "slack" &&
        (args?.ToolName ?? args?.tool_name) === "slack_read_thread";
      if (
        !this.slack ||
        !reader ||
        this.readDone ||
        !Number.isInteger(step.step_index) ||
        step.tool_info?.error ||
        (this.readStep !== undefined && this.readStep !== step.step_index)
      )
        throw new Error("Unexpected or failed Antigravity tool request.");
      this.readStep = step.step_index;
      if (step.state === "DONE") this.readDone = true;
      return;
    }
    if (step?.step_type === "agent_response" && step.text_delta) {
      this.text += step.text_delta;
      this.onText(this.text);
    }
    if (data.event !== "result") return;
    const result = data.result;
    if (result?.status !== "SUCCESS" || !result.response?.trim()) {
      const error = result?.error;
      throw new Error((typeof error === "string" ? error : error?.message) || "Antigravity returned no answer.");
    }
    this.result = result.response.trimEnd();
    if (this.text !== this.result) this.onText(this.result);
  }

  finish(code: number | null, stderr: string) {
    if (code !== 0 || !this.result) throw new Error(stderr.trim() || "Antigravity stopped before returning an answer.");
    if (this.slack && (!this.readDone || /^ERROR:/i.test(this.result.trimStart())))
      throw new Error("Antigravity could not read the Slack thread.");
    return this.result;
  }
}
