import assert from "node:assert/strict";
import test from "node:test";
import { revealFrames } from "../src/reveal";
import { parseAnswer } from "../src/answer";

test("show translation before complete alternatives and vocabulary", () => {
  const raw = "会議を遅らせましょう。\n===\n- 別案 | 理由\n+ meeting | 会議";
  const frames = revealFrames(raw);
  assert.equal(frames.at(-1), raw);
  assert.deepEqual(
    frames
      .slice(-3)
      .map(parseAnswer)
      .map((a) => [a.body, a.items.length, a.words.length]),
    [
      ["会議を遅らせましょう。", 0, 0],
      ["会議を遅らせましょう。", 1, 0],
      ["会議を遅らせましょう。", 1, 1],
    ],
  );
});
test("stream updates keep the visible prefix and respect graphemes", () => {
  const raw = "Hi 👩🏽‍💻there";
  assert.equal(revealFrames(raw, "Hi")[0], "Hi 👩🏽‍💻");
  assert.deepEqual(revealFrames(raw, raw), []);
  assert.deepEqual(revealFrames("new", "old"), ["ne", "new"]);
  assert.deepEqual(revealFrames("a".repeat(20000)), ["a".repeat(20000)]);
});
