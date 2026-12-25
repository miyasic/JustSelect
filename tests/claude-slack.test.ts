import assert from "node:assert/strict";
import { test } from "node:test";
import { retryClaudeSlack } from "../src/ai/claude-slack";
import { OutputStream } from "../src/ai/protocol";

const reader = "mcp__claude_ai_Slack__slack_read_thread";
function init(status: string, tools: string[] = []) {
  return (
    JSON.stringify({
      type: "system",
      subtype: "init",
      tools,
      mcp_servers: [
        { name: "other", status: "needs-auth" },
        { name: "claude.ai Slack", status },
      ],
    }) + "\n"
  );
}
const pending = async () => {
  const stream = new OutputStream("claude", () => assert.fail("must stop before text"), true);
  stream.write(init("pending") + '{"type":"result","subtype":"success","result":"late"}\n');
  return "unexpected";
};
const deadline = () => Date.now() + 90000;
test("Claude Slack inspects split init lines immediately, ignoring other servers and ordinary requests", async () => {
  const stream = new OutputStream("claude", () => undefined, true);
  stream.write(init("connected", [reader]));
  new OutputStream("claude", () => undefined).write(init("pending"));
  const line = init("connected", ["unrelated"]);
  stream.write("warning\n" + line.slice(0, 20));
  assert.throws(() => stream.write(line.slice(20)), { kind: "slackPending" });
  await assert.rejects(pending(), { kind: "slackPending" });
});
test("Claude Slack never retries needs-auth or a failed tool call", async () => {
  for (const kind of ["slackAuth", "slack"]) {
    let calls = 0;
    await assert.rejects(
      retryClaudeSlack(
        async () => {
          calls++;
          new OutputStream("claude", () => undefined, true).write(init("needs-auth", kind === "slack" ? [reader] : []));
          throw Object.assign(new Error("failed"), { kind: "slack" });
        },
        new AbortController().signal,
        deadline(),
        async () => assert.fail(),
      ),
      { kind },
    );
    assert.equal(calls, 1);
  }
});
test("Claude Slack retries only three times and returns as soon as ready", async () => {
  for (const ready of [2, 4, 5]) {
    let calls = 0;
    const waits: number[] = [];
    const result = retryClaudeSlack(
      async () => (++calls === ready ? "ok" : pending()),
      new AbortController().signal,
      deadline(),
      async (ms) => {
        waits.push(ms);
      },
    );
    if (ready === 5) await assert.rejects(result, { kind: "slackPending" });
    else assert.equal(await result, "ok");
    assert.equal(calls, Math.min(ready, 4));
    assert.deepEqual(waits, [1500, 3000, 5000].slice(0, ready - 1));
  }
});
test("Claude Slack cancels during backoff and never starts a read past the deadline", async () => {
  const controller = new AbortController();
  let calls = 0;
  const read = () => {
    calls++;
    return pending();
  };
  const result = retryClaudeSlack(read, controller.signal, deadline());
  await new Promise<void>((resolve) => setImmediate(resolve));
  controller.abort();
  await assert.rejects(result, { name: "AbortError" });
  assert.equal(calls, 1);
  await assert.rejects(
    retryClaudeSlack(read, new AbortController().signal, Date.now() + 500, async () => assert.fail()),
    { kind: "slackPending" },
  );
  assert.equal(calls, 2);
});
