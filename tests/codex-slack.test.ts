import assert from "node:assert/strict";
import test from "node:test";
import { reader, threadArguments, threadContent } from "../src/ai/codex-slack";
import { parseSlackLink } from "../src/mac/slack";

const link = parseSlackLink(
  "https://example.slack.com/archives/C123/p1234567890111111?thread_ts=1234567800.222222&cid=C123",
)!;
const read = { name: "slack_read_thread", inputSchema: { properties: { channel_id: {}, thread_ts: {} } } };

test("Codex reads the parent even when a Slack reply link was copied", () => {
  assert.deepEqual(threadArguments(read, link), { channel_id: "C123", thread_ts: "1234567800.222222" });
  assert.deepEqual(threadArguments({ ...read, inputSchema: { properties: { url: {} } } }, link), { url: link.url });
  assert.throws(() => threadArguments({ ...read, inputSchema: { properties: { query: {} } } }, link), /unsupported/);
});

test("Codex Apps exposes the dotted Slack reader with message_ts", () => {
  const tool = {
    name: "slack.slack_read_thread",
    inputSchema: { properties: { channel_id: {}, message_ts: {} }, required: ["channel_id", "message_ts"] },
  };
  const inventory = { data: [{ name: "codex_apps", tools: { [tool.name]: tool } }] };
  assert.equal(reader(inventory, "codex_apps"), tool);
  assert.deepEqual(threadArguments(tool, link), { channel_id: "C123", message_ts: "1234567800.222222" });
});

test("only Slack thread readers qualify for Codex retrieval", () => {
  const tools = { write: { ...read, name: "slack_send_message" }, read: { ...read, name: "slack__slack_read_thread" } };
  const inventory = {
    data: [
      { name: "codex_apps", tools },
      { name: "slack", tools: { write: tools.write } },
    ],
  };
  assert.equal(reader(inventory, "codex_apps"), tools.read);
  assert.equal(reader(inventory, "slack"), undefined);
  assert.equal(reader({ data: [{ name: "slack", tools: { read } }] }, "slack"), read);
});

test("Codex Slack results preserve messages and reject empty or failed reads", () => {
  const messages = [
    { user: "U1", ts: "1.0", text: "Hello" },
    { user: "U2", ts: "2.0", text: "Hi" },
  ];
  const answer = "U1 · 1.0\nHello\nU2 · 2.0\nHi";
  assert.equal(threadContent({ structuredContent: { messages } }), answer);
  assert.equal(threadContent({ content: [{ type: "text", text: JSON.stringify({ messages }) }] }), answer);
  assert.equal(threadContent({ content: [{ type: "text", text: "Hello" }] }), "Hello");
  for (const data of [
    { isError: true },
    { structuredContent: { messages: [] } },
    { content: [{ type: "text", text: '{"ok":false}' }] },
  ])
    assert.throws(() => threadContent(data), /Slack/);
});
