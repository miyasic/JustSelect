import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { detectLanguage, LANGUAGES, resolvePair, systemLanguage, translationTarget } from "../src/languages";
import type { Language } from "../src/types";

const pair = resolvePair("ja", "en");
test("the macOS language list respects priority, locales and writing systems", () => {
  assert.equal(systemLanguage('("nl-NL", "ja-JP", "en-US")'), "ja");
  assert.equal(systemLanguage('("zh-Hant-HK", "zh-Hans-CN")'), "zh-Hant");
  assert.equal(systemLanguage('("zh_TW")'), "zh-Hant");
  assert.equal(systemLanguage('("zh-CN")'), "zh-Hans");
  assert.equal(systemLanguage('("nl-NL")'), "en");
});

test("script detection, Han preferences and cutoff", () => {
  assert.equal(detectLanguage("Please merge お願いします", pair), "ja");
  assert.equal(detectLanguage("React コード", pair), "ja");
  assert.equal(detectLanguage("안녕하세요", pair), "ko");
  assert.equal(detectLanguage("สวัสดี", pair), "th");
  assert.equal(detectLanguage("Привет, мир!", pair), "ru");
  assert.equal(detectLanguage("更新", pair), "ja");
  assert.equal(detectLanguage("更新", resolvePair("zh-Hant", "ja")), "zh-Hant");
  assert.equal(detectLanguage("更新", resolvePair("de", "ja")), "ja");
  assert.equal(detectLanguage("更新", resolvePair("fr", "es")), "zh-Hans");
  assert.equal(detectLanguage("a".repeat(3000) + "ひらがな", pair), "en");
});

test("frequent words distinguish Latin languages, with foreign fallback for unknown words and code", () => {
  const cases: Partial<Record<Language, string>> = {
    en: "We can review the release on Monday.",
    fr: "Je vous remercie pour votre aide et les explications.",
    es: "Gracias por el mensaje y por los archivos.",
    de: "Das ist eine Nachricht für die Kollegen.",
    pt: "Obrigado pela ajuda com os testes do projeto e da equipe.",
    it: "Grazie per il tuo aiuto con la versione di oggi.",
    id: "Saya ingin membaca ini dengan anda.",
    vi: "Đồng ý với bạn.",
  };
  for (const [lang, text] of Object.entries(cases))
    assert.equal(detectLanguage(text, resolvePair("en", "ja")), lang, text);
  assert.equal(detectLanguage("coalesce", resolvePair("en", "es")), "es");
  assert.equal(detectLanguage("const runTask = (n) => n + 1;", resolvePair("ja", "fr")), "fr");
  assert.equal(detectLanguage("it", resolvePair("ja", "fr")), "en");
});

test("direction always excludes the detected source", () => {
  assert.equal(translationTarget("ja", pair), "en");
  assert.equal(translationTarget("en", pair), "ja");
  assert.equal(translationTarget("de", pair), "ja");
  assert.equal(translationTarget("de", pair, "fr"), "fr");
  assert.equal(translationTarget("en", pair, "en"), "ja");
  assert.deepEqual(resolvePair("ja", "ja"), pair);
  assert.deepEqual(resolvePair("en", "en"), { mine: "en", other: "ja" });
});

test("Raycast language menus exactly mirror the supported language table", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const expected = Object.entries(LANGUAGES).map(([value, { native: title }]) => ({ value, title }));
  assert.equal(expected.length, 14);
  for (const preference of manifest.preferences) {
    if (preference.name === "myLanguage") assert.deepEqual(preference.data.slice(1), expected);
    if (preference.name === "otherLanguage") assert.deepEqual(preference.data, expected);
  }
});
