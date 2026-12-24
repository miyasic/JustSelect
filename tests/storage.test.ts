import assert from "node:assert/strict";
import test from "node:test";
import {
  dictionaryAnswer,
  exampleFor,
  groupMistakes,
  putEntry,
  putWord,
  replaceMistakes,
} from "../src/storage/records";
import type { HistoryEntry, MistakeFix } from "../src/types";

const entry: HistoryEntry = {
  id: "first",
  date: 1,
  mode: "translate",
  text: "Hello",
  raw: "こんにちは",
  tone: "Natural",
  target: "ja",
  mine: "ja",
  language: "en",
  tier: "balanced",
  model: "sonnet",
  tool: "claude",
};

test("regeneration replaces only the matching history entry and keeps follow-ups", () => {
  const conversation = [{ question: "More formal?", answer: "Good afternoon." }];
  const original = { ...entry, conversation };
  const variants: HistoryEntry[] = [
    { ...entry, id: "tone", tone: "Polite" },
    { ...entry, id: "mode", mode: "explain" },
    { ...entry, id: "language", target: "es" },
    { ...entry, id: "source", text: "Hi" },
  ];
  const result = putEntry([...variants, original], { ...entry, id: "retry", raw: "やあ", date: 2 });
  assert.deepEqual(result, [{ ...original, raw: "やあ", date: 2 }, ...variants]);
});

test("history discards the oldest entry at 200 items", () => {
  const full = Array.from({ length: 200 }, (_, i) => ({ ...entry, id: String(i), text: String(i) }));
  const updated = putEntry(full, entry);
  assert.equal(updated.length, 200);
  assert.equal(updated[0].id, entry.id);
  assert.equal(updated.at(-1)?.id, "198");
});

test("lookups ignore case, fill missing fields and keep the original add date", () => {
  const initial = putWord([], { word: "Release", meaning: "" }, "", 10);
  const filled = putWord(initial, { word: "release", meaning: "公開する" }, "We release today.", 20);
  const repeated = putWord(filled, { word: "RELEASE", meaning: "different" }, "different", 30);
  assert.deepEqual(repeated, [
    {
      ...initial[0],
      meaning: "公開する",
      example: "We release today.",
      count: 3,
      lastSeen: 30,
    },
  ]);
});

test("a repeated headword leaves space for a later example, including in existing records", () => {
  const input = { word: "be on the same page", meaning: "認識が一致している" };
  const [first] = putWord([], input, "Be on  the same page.", 1);
  assert.equal(first.example, "");
  const sentence = "We need to be on the same page.";
  assert.equal(exampleFor("Be on the same page. " + sentence, input.word), sentence);
  const legacy = { ...first, example: input.word };
  assert.deepEqual(putWord([legacy], input, sentence, 2), [{ ...first, example: sentence, count: 2, lastSeen: 2 }]);
});

test("the dedicated command accepts one complete dictionary line", () => {
  assert.deepEqual(dictionaryAnswer("  deploy | 配備する | We deploy on Monday.\n"), {
    word: "deploy",
    meaning: "配備する",
    example: "We deploy on Monday.",
  });
  for (const bad of ["deploy", "x | | y", "x | y | z | w", "x | y | z\ncommentary"]) {
    assert.throws(() => dictionaryAnswer(bad));
  }
});

test("examples use just the matching sentence and respect word boundaries", () => {
  assert.equal(exampleFor("We reviewed it. View the results. Thanks.", "view"), "View the results.");
  assert.equal(exampleFor("Not yet! I will follow up soon. Thanks.", "follow up"), "I will follow up soon.");
  assert.equal(exampleFor("楽しみです。新しい仕様を確認します。", "仕様"), "新しい仕様を確認します。");
  assert.equal(exampleFor("We reviewed it.", "view"), "");
});

const article: MistakeFix = {
  aspect: "Grammar",
  kind: "Articles",
  before: "open file",
  after: "open the file",
  reason: "Refers to a particular file.",
};

test("rechecking clears superseded fixes without merging long texts that share a prefix", () => {
  const prefix = "x".repeat(500);
  const first = replaceMistakes([], prefix + "a", [article, article], 1);
  const second = replaceMistakes(first, prefix + "b", [article], 2);
  assert.equal(second.length, 3);
  assert.equal(second[0].source, prefix);
  const cleared = replaceMistakes(second, prefix + "a", [], 3);
  assert.deepEqual(cleared, [second[0]]);
});

test("mistakes use the time cutoff and order types by decreasing frequency", () => {
  const old = replaceMistakes([], "before", [{ ...article, kind: "Other" }], 1);
  const current = replaceMistakes(old, "after", [{ ...article, kind: "Tense" }, article, article], 2);
  const groups = groupMistakes(current, 2);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].aspect, "Grammar");
  assert.deepEqual(
    groups[0].kinds.map(({ kind }) => kind),
    ["Articles", "Tense"],
  );
  const many = replaceMistakes(
    current,
    "more",
    Array.from({ length: 2000 }, () => article),
    3,
  );
  assert.equal(many.length, 2000);
  assert.ok(many.every((row) => row.source === "more"));
});
