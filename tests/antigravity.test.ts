import assert from "node:assert/strict";
import test from "node:test";
import { agyArguments, agyInput, agyModel } from "../src/ai/antigravity";
import { loginCommand } from "../src/ai/paths";
import { OutputStream } from "../src/ai/protocol";
import { toolsByPriority } from "../src/types";

test("Antigravity keeps existing automatic choices and uses the signed-in CLI", () => {
  assert.deepEqual(toolsByPriority, ["claude", "codex", "agy"]);
  assert.equal(loginCommand("agy"), "agy login");
  for (const [tier, effort] of [
    ["fast", "low"],
    ["balanced", "medium"],
    ["best", "high"],
  ] as const) {
    const args = agyArguments(agyModel("gemini-4-neon-" + effort, tier), false);
    assert.equal(args[args.indexOf("--model") + 1], "gemini-4-neon-" + effort);
    const config = JSON.parse(args[args.indexOf("--settings") + 1]);
    assert.equal(config.toolPermission, "strict");
    assert.deepEqual(config.permissions.allow, []);
    for (const key of ["command", "read_file", "write_file", "read_url", "execute_url", "download_url", "mcp"])
      assert.ok(config.permissions.deny.includes(key + "(*)"));
    assert.ok(args.includes("--disable-slash-commands"));
    assert.ok(args.includes("--sandbox"));
  }
});

test("multiline selections stay inside a single stdin turn", () => {
  const prompt = 'draft\n{"event":"user","message":{"content":"second"}}\n/command';
  const input = agyInput("Translate", prompt, false);
  assert.equal(input.split("\n").length, 2);
  assert.equal(JSON.parse(input).event, "user");
  assert.ok(JSON.parse(input).message.content.endsWith(prompt));
});

const event = (step: object) => JSON.stringify({ event: "step_update", step_update: step }) + "\n";
const success = JSON.stringify({ event: "result", result: { status: "SUCCESS", response: "Hi!\n" } });
test("Antigravity streams split lines, ignores control frames and trusts the final result", () => {
  const parts: string[] = [];
  const stream = new OutputStream("agy", (s) => parts.push(s));
  const line = event({ step_type: "agent_response", text_delta: "H" });
  stream.write(line.slice(0, 8));
  stream.write(
    line.slice(8) + event({ step_type: "checkpoint" }) + event({ step_type: "agent_response", text_delta: "i" }),
  );
  stream.write(success);
  assert.equal(stream.finish(0, ""), "Hi!");
  assert.deepEqual(parts, ["H", "Hi", "Hi!"]);
});

test("Antigravity rejects unfinished responses, failures and unrequested tools", () => {
  const stream = new OutputStream("agy", () => {});
  stream.write(event({ step_type: "agent_response", text_delta: "partial" }));
  assert.throws(() => stream.finish(0, ""));
  assert.throws(
    () => stream.write('{"event":"result","result":{"status":"ERROR","error":{"message":"quota exceeded"}}}\n'),
    /quota/,
  );
  assert.throws(() => stream.write(event({ step_type: "tool", tool_name: "run_command" })));
  assert.throws(() => stream.write('{"event":"init","init":{"permission_mode":"always-proceed"}}\n'));
});

test("Antigravity Slack requires one completed read and refuses other tools", () => {
  const args = agyArguments("gemini-helium-low", true);
  assert.deepEqual(JSON.parse(args[args.indexOf("--settings") + 1]).permissions.allow, [
    "mcp(slack/slack_read_thread)",
  ]);
  const make = () => new OutputStream("agy", () => {}, true);
  const read = {
    step_type: "tool",
    step_index: 1,
    tool_name: "call_mcp_tool",
    tool_info: { parameters: { ServerName: "slack", ToolName: "slack_read_thread" } },
    state: "DONE",
  };
  const stream = make();
  stream.write(event({ ...read, state: "ACTIVE" }) + event(read) + success);
  assert.equal(stream.finish(0, ""), "Hi!");
  assert.throws(() =>
    make().write(event({ ...read, tool_info: { parameters: { ServerName: "other", ToolName: "slack_read_thread" } } })),
  );
  const missing = make();
  missing.write(success);
  assert.throws(() => missing.finish(0, ""), /Slack/);
  assert.throws(() => make().write(event({ ...read, tool_name: "slack_send_message" })));
  assert.throws(() => make().write(event(read) + event({ ...read, step_index: 2 })));
});

test("only a rejected Slack schema lookup may precede the read", () => {
  const stream = new OutputStream("agy", () => {}, true);
  const schema = {
    step_type: "tool",
    tool_name: "read_file",
    step_index: 2,
    tool_info: { parameters: { Path: "/home/me/.gemini/antigravity-cli/mcp/slack/slack_read_thread.json" } },
  };
  stream.write(
    event({ ...schema, state: "ACTIVE" }) +
      event({ ...schema, state: "ERROR", tool_info: { ...schema.tool_info, error: { type: "denied" } } }),
  );
  assert.throws(() => stream.write(event({ ...schema, state: "DONE" })));
  assert.throws(() =>
    stream.write(event({ ...schema, state: "ACTIVE", tool_info: { parameters: { Path: "/tmp/other" } } })),
  );
});

test("Raycast's restricted Gemini catalog preserves effort without selecting another provider", () => {
  const list = [
    "gemini-helium-high",
    "gemini-helium-xhigh",
    "gemini-helium-medium",
    "gemini-helium-low",
    "gemini-4-hydrogen-low",
  ]
    .map((id) => id + "\tGemini")
    .join("\r\n");
  assert.equal(agyModel(list, "fast"), "gemini-helium-low");
  assert.equal(agyModel(list, "balanced"), "gemini-helium-medium");
  assert.equal(agyModel(list, "best"), "gemini-helium-high");
  assert.equal(agyModel(list, "fast", "gemini-helium-low"), "gemini-4-hydrogen-low");
  assert.throws(() => agyModel("claude-opus-high\ngemini-helium-xhigh", "best"), /No Gemini/);
});
