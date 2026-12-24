import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError, classifyError, reportMessage } from "../src/ai/failures";
import { effectiveTier, resolveTier } from "../src/ai/models";
import { claudeArguments, codexArguments, OutputStream } from "../src/ai/protocol";

test("recommend translation at Fast and the other modes at Balanced", () => {
  for (const mode of ["proofread", "rephrase", "explain"] as const) {
    assert.equal(resolveTier(mode, "auto"), "balanced");
  }
  assert.equal(resolveTier("translate", "auto"), "fast");
  assert.equal(resolveTier("proofread", "fast"), "fast");
  assert.equal(resolveTier("translate", "best"), "best");
});

test("promote long Claude Fast requests only above the threshold and with the preference on", () => {
  assert.equal(effectiveTier("claude", "fast", 200, true), "fast");
  assert.equal(effectiveTier("claude", "fast", 201, true), "balanced");
  assert.equal(effectiveTier("claude", "fast", 201, false), "fast");
  assert.equal(effectiveTier("claude", "best", 201, true), "best");
  assert.equal(effectiveTier("codex", "fast", 201, true), "fast");
});

test("classify provider, command and macOS permission errors", () => {
  const cases = [
    ["Not logged in · Please run /login", "login"],
    ["Authentication failed", "login"],
    ["401 Unauthorized", "login"],
    ["You've hit your usage limit. Please try again later.", "limit"],
    ["rate_limit_exceeded", "limit"],
    ["error: unknown option '--tools'", "outdated"],
    ["unexpected argument '--ephemeral' found", "outdated"],
    ["Not authorized to send Apple events to System Events. (-1743)", "automation"],
    ["execution error: -25211", "accessibility"],
    ["System Events (-1719)", "accessibility"],
    ["System Events 1002", "accessibility"],
    ["spawn codex ENOENT", "missing"],
    ["Request timed out", "timeout"],
    ["Network unavailable", "other"],
  ];
  for (const [message, kind] of cases) {
    const error = classifyError(new Error(message), "claude");
    assert.equal(error.kind, kind, message);
    assert.equal(error.tool, "claude");
    assert.equal(error.message, message);
  }
  const original = new AppError("slack", "Access denied.");
  assert.equal(classifyError(original), original);
  assert.equal(reportMessage("Error near private input", "<source>private input</source>"), "Error near [redacted]");
});

test("Claude normal runs isolate MCP and Slack runs restrict tools to reading a thread", () => {
  const normal = claudeArguments("system", "best", false);
  assert.ok(normal.includes("--strict-mcp-config"));
  assert.equal(normal[normal.indexOf("--setting-sources") + 1], "");
  assert.equal(normal[normal.indexOf("--tools") + 1], "");
  assert.ok(normal.includes("--no-session-persistence"));
  const slack = claudeArguments("system", "fast", true);
  assert.equal(slack.includes("--strict-mcp-config"), false);
  assert.equal(slack[slack.indexOf("--allowedTools") + 1], "mcp__claude_ai_Slack__slack_read_thread");
  assert.ok(slack.includes("mcp__claude_ai_Slack__slack_send_message"));
  assert.ok(slack.includes("dontAsk"));
  assert.equal(JSON.parse(slack[slack.indexOf("--settings") + 1]).disableAllHooks, true);
});

test("Codex keeps text on stdin, disables shell tools, and separates developer instructions", () => {
  const args = codexArguments('Use "quotes".\nTwo lines.', "fast", false);
  assert.equal(args[0], "exec");
  assert.equal(args.at(-1), "-");
  assert.equal(args[args.indexOf("--sandbox") + 1], "read-only");
  for (const flag of [
    "--json",
    "--ephemeral",
    "--ignore-user-config",
    "--no-subagents",
    "--skip-git-repo-check",
    'approval_policy="never"',
    'web_search="disabled"',
    "features.shell_tool=false",
    "mcp_servers={}",
  ])
    assert.ok(args.includes(flag), flag);
  const config = args.find((arg) => arg.startsWith("developer_instructions="));
  assert.ok(config);
  assert.match(JSON.parse(config.split("=")[1]), /Use "quotes"\.\nTwo lines\./);
});

test("Claude streams partial JSON lines and trusts the final result", () => {
  const snapshots: string[] = [];
  const stream = new OutputStream("claude", (value) => snapshots.push(value));
  const chunk = (text: string) =>
    JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text } },
    });
  const first = chunk("one");
  stream.write(first.slice(0, 16));
  assert.deepEqual(snapshots, []);
  stream.write(first.slice(16) + "\r\n" + chunk(" two") + "\n");
  stream.write('{"type":"result","subtype":"success","result":"one two!"}');
  assert.equal(stream.finish(0, ""), "one two!");
  assert.deepEqual(snapshots, ["one", "one two", "one two!"]);
});

test("a Claude failure or truncated stream cannot become a saved answer", () => {
  for (const error of [{ subtype: "error" }, { subtype: "success", is_error: true }]) {
    const stream = new OutputStream("claude", () => undefined);
    stream.write(JSON.stringify({ type: "result", result: "Failure", ...error }));
    assert.throws(() => stream.finish(0, "stderr"), /Failure/);
  }
  const stream = new OutputStream("claude", () => undefined);
  stream.write('{"type":"res');
  assert.throws(() => stream.finish(1, "unexpected exit"), /unexpected exit/);
});

test("Codex ignores reasoning and accepts a completed message or updates", () => {
  const snapshots: string[] = [];
  const stream = new OutputStream("codex", (value) => snapshots.push(value));
  stream.write('{"type":"item.completed","item":{"type":"reasoning","text":"private"}}\n');
  stream.write('{"type":"item.updated","item":{"type":"agent_message","text":"Bon"}}\n');
  stream.write('{"type":"item.completed","item":{"type":"agent_message","text":"Bonjour"}}\n');
  stream.write('{"type":"turn.completed"}');
  assert.equal(stream.finish(0, ""), "Bonjour");
  assert.deepEqual(snapshots, ["Bon", "Bonjour"]);
});

test("Codex reports terminal failures even with a partial assistant message", () => {
  const stream = new OutputStream("codex", () => undefined);
  stream.write('{"type":"item.updated","item":{"type":"agent_message","text":"Part"}}\n');
  stream.write('{"type":"turn.failed","error":{"message":"Unauthorized"}}');
  assert.throws(() => stream.finish(1, "stderr"), /Unauthorized/);
});

test("Slack retrieval accepts a single successful read and rejects missing or failed reads", () => {
  const result = JSON.stringify({ type: "result", subtype: "success", result: "Al · 9:31\nHello" });
  const tool =
    JSON.stringify({
      type: "assistant",
      message: { content: [{ type: "tool_use", name: "mcp__claude_ai_Slack__slack_read_thread" }] },
    }) + "\n";
  function read() {
    return new OutputStream("claude", () => undefined, true);
  }
  const ok = read();
  ok.write(tool + result);
  assert.equal(ok.finish(0, ""), "Al · 9:31\nHello");
  const missing = read();
  missing.write(result);
  assert.throws(() => missing.finish(0, ""), /Slack connector/);
  const denied = read();
  denied.write(tool + '{"type":"user","message":{"content":[{"type":"tool_result","is_error":true}]}}\n' + result);
  assert.throws(() => denied.finish(0, ""), /Slack connector/);
  assert.throws(() => read().write(tool + tool), /Unexpected tool/);
  const failed = read();
  failed.write(tool + '{"type":"result","subtype":"success","result":"ERROR: Access denied"}');
  assert.throws(() => failed.finish(0, ""), /Access denied/);
});

test("unexpected tool events cannot pass as translations or Slack reads", () => {
  const event = '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash"}]}}\n';
  for (const slack of [true, false]) {
    const stream = new OutputStream("claude", () => undefined, slack);
    assert.throws(() => stream.write(event), /Unexpected tool/);
  }
  const stream = new OutputStream("codex", () => undefined);
  for (const type of ["command_execution", "file_change", "mcp_tool_call", "web_search", "collab_tool_call"]) {
    assert.throws(
      () => stream.write(JSON.stringify({ type: "item.started", item: { type } }) + "\n"),
      /Unexpected tool/,
    );
  }
});
