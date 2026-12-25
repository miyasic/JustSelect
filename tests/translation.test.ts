import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTranslation, parseAnswer } from "../src/answer";
import { translateWithRetry, wrongTranslationLanguage } from "../src/translation";

const source = "Please check the settings before you start.";
const chinese = "请在开始之前检查设置。";
const corrected = "開始する前に設定を確認してください。";

test("Chinese followed by an English self-correction retries once, even if the retry is wrong", async () => {
  for (const second of [corrected, chinese]) {
    const attempts: boolean[] = [];
    const result = await translateWithRetry(source, "ja", new AbortController().signal, async (retry) => {
      attempts.push(retry);
      return retry ? second : chinese + "\nWait—that’s Chinese, not Japanese. Let me correct this.\n" + corrected;
    });
    assert.deepEqual(attempts, [false, true]);
    assert.equal(result, second);
  }
});

test("detect mismatched scripts in the body, ignoring languages in notes and alternatives", async () => {
  assert.equal(wrongTranslationLanguage(source, source, "ja"), true);
  assert.equal(wrongTranslationLanguage(source, chinese, "ja"), true);
  assert.equal(wrongTranslationLanguage(source, corrected, "en"), true);
  assert.equal(wrongTranslationLanguage(source, "설정을 확인하세요.", "ja"), true);
  assert.equal(wrongTranslationLanguage("Please check settings", chinese, "ja"), true);
  assert.equal(wrongTranslationLanguage(source, corrected, "zh-Hans"), true);
  const raw = corrected + "\n===\n* " + chinese;
  assert.equal(
    await translateWithRetry(source, "ja", new AbortController().signal, async (retry) => {
      assert.equal(retry, false);
      return raw;
    }),
    raw,
  );
});

test("do not retry Latin pairs, short names, code, Han headings or valid Japanese", () => {
  assert.equal(wrongTranslationLanguage(source, "Por favor revise la configuración.", "en"), false);
  assert.equal(wrongTranslationLanguage(source, "Please review the settings.", "es"), false);
  for (const text of [
    "Raycast",
    "New York City",
    "const x = getValue();",
    "foo(bar)",
    "npm run dev",
    "New York City Hall",
  ])
    assert.equal(wrongTranslationLanguage(text, chinese, "ja"), false);
  for (const body of ["東京大学", "開発環境設定一覧", "設定を確認してください。", "GitHub Actions の設定です。"])
    assert.equal(wrongTranslationLanguage(source, body, "ja"), false);
  assert.equal(wrongTranslationLanguage(source, chinese, "zh-Hant"), false);
});

test("recover complete trailing alternatives only when a translation separator follows", () => {
  const raw = "本文\n- 候補 | 理由\n\n===\n- 別案 | 理由2\n* 補足";
  const parsed = parseAnswer(normalizeTranslation(raw, source));
  assert.equal(parsed.body, "本文");
  assert.deepEqual(
    parsed.items.map((i) => i.label),
    ["候補", "別案"],
  );
  assert.deepEqual(parsed.notes, ["補足"]);
  for (const input of ["本文\n- 候補 | 理由", "本文\n- 候補 |\n===", "- A | B\n===", "本文\n- A | B\n本文の続き\n==="])
    assert.equal(normalizeTranslation(input, source), input);
  assert.equal(normalizeTranslation(raw, "A list:\n- A | B"), raw);
});
