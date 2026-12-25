import { AppError } from "./failures";
import type { Tier, Tool } from "../types";
import { AgyStream, type AgyEvent } from "./antigravity";
import { MODELS } from "./models";

const slackPrefix = "mcp__claude_ai_Slack__slack_";
const readThread = slackPrefix + "read_thread";
const slackWrites = [
  "send_message",
  "send_message_draft",
  "draft_message",
  "create_draft",
  "schedule_message",
  "create_canvas",
  "update_canvas",
  "add_reaction",
  "remove_reaction",
  "create_conversation",
  "invite_users_to_conversation",
  "pin_message",
  "unpin_message",
  "get_file_upload_url",
  "complete_file_upload",
  "create_list",
  "update_list",
  "create_list_record",
  "update_list_record",
  "delete_list_record",
  "create_todo",
  "update_todo",
].map((name) => slackPrefix + name);

export function claudeArguments(system: string, tier: Tier, slack: boolean) {
  const permissions = slack
    ? [
        "--setting-sources",
        "user",
        "--settings",
        JSON.stringify({ disableAllHooks: true }),
        "--permission-mode",
        "dontAsk",
        "--allowedTools",
        readThread,
        "--disallowedTools",
        ...slackWrites,
        "--max-turns",
        "3",
      ]
    : ["--strict-mcp-config", "--setting-sources", ""];
  return [
    "-p",
    "--model",
    MODELS[tier].claude,
    "--system-prompt",
    system,
    "--tools",
    "",
    ...permissions,
    "--no-session-persistence",
    "--output-format",
    "stream-json",
    "--include-partial-messages",
    "--verbose",
  ];
}

export function codexArguments(system: string, tier: Tier, useDefault: boolean) {
  const instructions = "Respond with text only. Never call tools or inspect the environment.\n" + system;
  const settings = [
    'approval_policy="never"',
    'history.persistence="none"',
    'web_search="disabled"',
    "project_doc_max_bytes=0",
    "mcp_servers={}",
    "plugins._default.enabled=false",
    "features.remote_plugin=false",
    "features.apps=false",
    "features.shell_tool=false",
    "features.shell_snapshot=false",
    "features.view_image=false",
    "features.hooks=false",
    "features.multi_agent=false",
    "features.multi_agent_v2=false",
    "features.memories=false",
    "developer_instructions=" + JSON.stringify(instructions),
  ];
  if (tier === "fast") settings.push('model_reasoning_effort="low"');
  if (useDefault && tier === "best") settings.push('model_reasoning_effort="high"');
  return [
    "exec",
    "--json",
    "--ephemeral",
    "--skip-git-repo-check",
    "--ignore-user-config",
    "--no-subagents",
    "--sandbox",
    "read-only",
    ...(useDefault ? [] : ["--model", MODELS[tier].codex]),
    ...settings.flatMap((option) => ["-c", option]),
    "-",
  ];
}

interface EventLine {
  type: string;
  subtype?: string;
  tools?: string[];
  mcp_servers?: { name: string; status: string }[];
  is_error?: boolean;
  result?: string;
  errors?: string[];
  message?: string | { content?: { type?: string; name?: string; is_error?: boolean }[] };
  error?: { message?: string };
  item?: { type: string; text?: string };
  event?: { type: string; delta?: { type: string; text?: string } };
}

export class OutputStream {
  private agy?: AgyStream;
  private pending = "";
  private text = "";
  private done = false;
  private error = "";
  private slackReads = 0;
  private slackFailed = false;

  constructor(
    private tool: Tool,
    private onText: (text: string) => void,
    private slack = false,
  ) {
    if (tool === "agy") this.agy = new AgyStream(onText, slack);
  }

  write(chunk: string) {
    const lines = (this.pending + chunk).split("\n");
    this.pending = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      let data: EventLine | AgyEvent;
      try {
        data = JSON.parse(line);
      } catch {
        // Some versions also write CLI warnings to stdout.
        continue;
      }
      if (!data || typeof data !== "object") continue;
      if (this.agy) {
        if (typeof data.event === "string") this.agy.write(data as AgyEvent);
        continue;
      }
      if (!("type" in data)) continue;
      if (this.tool === "claude") this.claude(data);
      else this.codex(data);
    }
  }

  finish(code: number | null, stderr: string) {
    if (this.pending) this.write("\n");
    if (this.agy) return this.agy.finish(code, stderr);
    if (this.error) throw new Error(this.error);
    if (code !== 0 || !this.done || !this.text.trim()) {
      throw new Error(stderr.trim() || "The AI tool stopped before returning an answer.");
    }
    if (this.slack && /^ERROR:/i.test(this.text.trimStart())) throw new Error(this.text.trim());
    if (this.slack && (this.slackReads !== 1 || this.slackFailed)) {
      throw new Error("Claude Code could not retrieve the thread with the Slack connector.");
    }
    return this.text;
  }

  private update(text: string) {
    if (!text || text === this.text) return;
    this.text = text;
    this.onText(text);
  }

  private claude(data: EventLine) {
    if (this.slack && data.type === "system" && data.subtype === "init") {
      if (!Array.isArray(data.tools) || !data.tools.includes(readThread)) {
        const status = data.mcp_servers?.find((server) => server.name === "claude.ai Slack")?.status;
        // Throw during write so stream() terminates this process before any model reply.
        throw new AppError(status === "needs-auth" ? "slackAuth" : "slackPending", "", "claude");
      }
      return;
    }
    if (data.type === "stream_event" && data.event?.type === "content_block_delta") {
      const delta = data.event.delta;
      if (delta?.type === "text_delta" && delta.text) this.update(this.text + delta.text);
    }
    if (typeof data.message === "object" && Array.isArray(data.message?.content)) {
      for (const part of data.message.content) {
        if (part.type === "tool_use") {
          if (!this.slack || part.name !== readThread || ++this.slackReads > 1) {
            throw new Error("Unexpected tool request. The operation was stopped.");
          }
        }
        if (part.type === "tool_result" && part.is_error) this.slackFailed = true;
      }
    }
    if (data.type !== "result") return;
    if (data.is_error || data.subtype !== "success") {
      this.error = data.result || data.errors?.join("\n") || "";
      return;
    }
    this.done = true;
    if (data.result) this.update(data.result);
  }

  private codex(data: EventLine) {
    const item = data.item;
    if (
      item &&
      ["command_execution", "file_change", "mcp_tool_call", "web_search", "collab_tool_call"].includes(item.type)
    ) {
      throw new Error("Unexpected tool request. The operation was stopped.");
    }
    if (item?.type === "agent_message" && item.text) this.update(item.text);
    if (data.type === "error" || data.type === "turn.failed") {
      this.error = data.error?.message || (typeof data.message === "string" && data.message) || this.error;
    }
    if (data.type === "turn.completed") {
      // Some errors are transient connection failures followed by an automatic retry.
      this.error = "";
      this.done = true;
    }
  }
}
