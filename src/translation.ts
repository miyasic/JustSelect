import { normalizeTranslation, parseAnswer } from "./answer";
import { detectLanguage } from "./languages";
import type { Language } from "./types";

function script(language: Language) {
  if (language.startsWith("zh-")) return "zh";
  if (language === "ja" || language === "ko" || language === "ru" || language === "th") return language;
  return "latin";
}

const letters = {
  ja: /[\p{Script=Hiragana}\p{Script=Katakana}]/gu,
  zh: /\p{Script=Han}/gu,
  ko: /\p{Script=Hangul}/gu,
  ru: /\p{Script=Cyrillic}/gu,
  th: /\p{Script=Thai}/gu,
  latin: /\p{Script=Latin}/gu,
};

export function wrongTranslationLanguage(source: string, body: string, target: Language): boolean {
  const input = source.trim();
  if (!input || !body.trim()) return false;
  // Avoid retrying names, commands and snippets that may deliberately stay unchanged.
  if (
    input.length <= 100 &&
    ((!/[。！？.!?]$/u.test(input) && (/^\S+$/u.test(input) || /^(?:\p{Lu}\S*\s+){1,5}\p{Lu}\S*$/u.test(input))) ||
      /[{`};=]|\w+\(|https?:\/\/|^(?:git|npm|brew|npx|sudo)\s/u.test(input) ||
      (input === body.trim() && input.split(/\s+/).length <= 3))
  )
    return false;

  // A model can append a self-correction in another language to the first translation.
  const sample = body.split(/\s+Wait\s*[—–,-]/i, 1)[0].trim();
  // Do not let the user's Japanese preference resolve Han-only text as Japanese.
  const actual = script(detectLanguage(sample, { mine: "zh-Hans", other: "en" }));
  const expected = script(target);
  if (actual === expected) return false;
  // Kanji count toward Japanese prose, but cannot by themselves distinguish it from Chinese.
  const distinct = sample.match(letters[actual])?.length ?? 0;
  if (actual === "ja" && distinct < 3) return false;
  if (sample.match(letters[expected]) && !(expected === "zh" && actual === "ja")) return false;
  const count = distinct + (actual === "ja" ? (sample.match(letters.zh)?.length ?? 0) : 0);
  const total = sample.match(/\p{L}/gu)?.length ?? 0;
  if (count < 5 || count < total * 0.6) return false;
  // Japanese headings can consist entirely of kanji. Require sentence-level evidence.
  if (expected === "ja" && actual === "zh") return /[。！？]|[请这们个为说后发还]/u.test(sample);
  if (actual === "latin") return sample.trim().split(/\s+/).length >= 4;
  return true;
}

export async function translateWithRetry(
  source: string,
  target: Language,
  signal: AbortSignal,
  run: (retry: boolean) => Promise<string>,
) {
  const first = normalizeTranslation(await run(false), source);
  signal.throwIfAborted();
  if (!wrongTranslationLanguage(source, parseAnswer(first).body, target)) return first;
  return normalizeTranslation(await run(true), source);
}
