import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { loginCommand, resolveFallback } from "../src/ai/paths";
import { selectionScript } from "../src/mac/selection-script";
import { slackLinkPattern } from "../src/mac/slack";

const bundled = "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex";

test("prefer a login-shell CLI, then use the desktop CLI if the shell path is missing or stale", async () => {
  const shell = "/home/user/.volta/bin/codex";
  const available = async (path: string) => path === bundled || path === shell;
  assert.equal(await resolveFallback("codex", shell, "/home/user", available), shell);
  assert.equal(await resolveFallback("codex", undefined, "/home/user", available), bundled);
  assert.equal(await resolveFallback("codex", "/missing", "/home/user", available), bundled);
  assert.equal(await resolveFallback("claude", undefined, "/home/user", available), undefined);
  assert.equal(await resolveFallback("codex", undefined, "/home/user", async () => false), undefined);
});

test("look for a user-only installation and quote paths in Terminal commands", async () => {
  const home = "/Users/Sam Doe";
  const path = home + "/Applications/Codex.app/Contents/Resources/codex";
  assert.equal(await resolveFallback("codex", undefined, home, async (p) => p === path), path);
  assert.equal(loginCommand("codex", path), "'" + path + "' login");
  assert.equal(loginCommand("claude"), "claude auth login");
});

// Execute the same JavaScript sent to osascript with a simulated clock, focus, System Events and pasteboard.
function read(options: { changeAt?: number; readyAt?: number; selected?: string; cached?: boolean; focusAt?: number }) {
  const app = "com.openai.codex";
  let now = 0;
  let sentAt = Infinity;
  let copies = 0;
  let restored = false;
  const frontmostApplication = {
    get bundleIdentifier() {
      return now >= (options.focusAt ?? 450) ? app : "com.raycast.macos";
    },
  };
  const board = {
    pasteboardItems: {
      isNil: () => false,
      count: 1,
      objectAtIndex: () => ({
        types: { count: 1, objectAtIndex: () => "text" },
        dataForType: () => ({ isNil: () => false }),
      }),
    },
    get changeCount() {
      return now - sentAt >= (options.changeAt ?? Infinity) ? 2 : 1;
    },
    stringForType() {
      if (this.changeCount === 1) return "old clipboard";
      return now - sentAt >= (options.readyAt ?? Infinity) ? "selected in Codex" : "";
    },
    writeObjects() {
      restored = true;
      return true;
    },
  };
  const focused = { attributes: { byName: () => ({ value: () => options.selected }) } };
  const events = {
    applicationProcesses: { whose: () => [{ attributes: { byName: () => ({ value: () => focused }) } }] },
    keyCode(code: number) {
      if (code === 8) copies++;
      sentAt = now;
    },
  };
  const context = {
    ObjC: { import: () => undefined, unwrap: (value: string) => value },
    Application: () => events,
    Date: { now: () => now },
    delay: (seconds: number) => {
      now += seconds * 1000;
    },
    $: {
      NSPasteboard: { generalPasteboard: board },
      NSEvent: { modifierFlags: 0 },
      NSWorkspace: { sharedWorkspace: { frontmostApplication } },
      NSMutableArray: { alloc: { init: { addObject: () => undefined, count: 1 } } },
      NSPasteboardItem: { alloc: { init: { setDataForType: () => true, types: { count: 1 } } } },
    },
    args: ["read", JSON.stringify(options.cached ? { [app]: 1 } : {}), slackLinkPattern.source],
  };
  const result = JSON.parse(runInNewContext(selectionScript + "\nrun(args)", context, { timeout: 1000 }));
  assert.deepEqual(result.errors, []);
  return { result, copies, restored, sentAt };
}

test("Codex gets focus before Copy and can populate the pasteboard after clearing it", () => {
  const { result, copies, restored, sentAt } = read({ changeAt: 720, readyAt: 895 });
  assert.ok(sentAt >= 550);
  assert.equal(copies, 1);
  assert.equal(result.copied, "selected in Codex");
  assert.ok(restored);
});

test("unchanged clipboard is never treated as the selection and a cached copy failure retries Accessibility", () => {
  const { result, copies, restored } = read({ cached: true, selected: "selected via AX" });
  assert.equal(copies, 1);
  assert.equal(result.selected, "selected via AX");
  assert.equal(result.copied, "");
  assert.equal(restored, false);
});

test("do not send Copy to Raycast or when Accessibility already supplied the selection", () => {
  const blocked = read({ focusAt: Infinity });
  assert.equal(blocked.copies, 0);
  assert.match(blocked.result.issue, /Focus/);
  const ax = read({ selected: "read directly" });
  assert.equal(ax.copies, 0);
  assert.equal(ax.result.selected, "read directly");
});
