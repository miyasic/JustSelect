import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Language, Pair } from "./types";

export const LANGUAGES = {
  en: { english: "English", native: "English", ocr: "en-US" },
  ja: { english: "Japanese", native: "日本語", ocr: "ja-JP" },
  "zh-Hans": { english: "Simplified Chinese", native: "中文(简体)", ocr: "zh-Hans" },
  "zh-Hant": { english: "Traditional Chinese", native: "中文(繁體)", ocr: "zh-Hant" },
  ko: { english: "Korean", native: "한국어", ocr: "ko-KR" },
  es: { english: "Spanish", native: "Español", ocr: "es-ES" },
  fr: { english: "French", native: "Français", ocr: "fr-FR" },
  de: { english: "German", native: "Deutsch", ocr: "de-DE" },
  pt: { english: "Portuguese", native: "Português", ocr: "pt-BR" },
  it: { english: "Italian", native: "Italiano", ocr: "it-IT" },
  ru: { english: "Russian", native: "Русский", ocr: "ru-RU" },
  vi: { english: "Vietnamese", native: "Tiếng Việt", ocr: "vi-VN" },
  id: { english: "Indonesian", native: "Bahasa Indonesia", ocr: "id-ID" },
  th: { english: "Thai", native: "ไทย", ocr: "th-TH" },
} as const;

export const languageCodes = Object.keys(LANGUAGES) as Language[];

export function systemLanguage(preferences: string): Language {
  for (const locale of preferences.match(/[a-z]+(?:[-_][a-z0-9]+)*/gi) ?? []) {
    const [code, ...parts] = locale.toLowerCase().split(/[-_]/);
    if (code === "zh") {
      return parts.includes("hant") || (!parts.includes("hans") && parts.some((p) => ["tw", "hk", "mo"].includes(p)))
        ? "zh-Hant"
        : "zh-Hans";
    }
    if (Object.hasOwn(LANGUAGES, code)) return code as Language;
  }
  return "en";
}

export function resolvePair(mine: Language, other: Language): Pair {
  return { mine, other: other !== mine ? other : mine === "en" ? "ja" : "en" };
}

export async function getLanguages(): Promise<Pair> {
  // Load Raycast preferences only inside the extension process.
  const { getSettings } = await import("./preferences");
  const { myLanguage, otherLanguage } = getSettings();
  if (myLanguage !== "auto") return resolvePair(myLanguage, otherLanguage);
  const preferred = await promisify(execFile)("/usr/bin/defaults", ["read", "-g", "AppleLanguages"], { timeout: 2000 })
    .then(({ stdout }) => systemLanguage(stdout))
    .catch((): Language => "en");
  return resolvePair(preferred, otherLanguage);
}

export function translationTarget(source: Language, pair: Pair, choice?: Language): Language {
  if (choice && choice !== source) return choice;
  return source === pair.mine ? pair.other : pair.mine;
}

const common = {
  en: "the a an and or to for of is are was it this that in on with from we i you my have will can please not be at as",
  es: "el la las los de del que en es para con una un y por se no como está al más pero su son lo me hay gracias",
  fr: "le la les de des du que un une et est dans pour pas avec sur au aux je nous vous ce qui il une ne ça merci",
  de: "der die das ein eine einer in ist sind und zu den dem mit ich wir sie nicht auf für im es von sich wie bitte",
  pt: "o a os as de do da das dos em é para com um uma que por e não se no na ao eu você são está também obrigado",
  it: "il lo la gli le che di del della un una e è non per con da nel si come sono questo mi ho io grazie ma",
  vi: "và là tôi bạn của các cho một đã trong có không được này với về những chúng ta đó sẽ đang khi xin",
  id: "yang dan di ini itu dengan untuk dari tidak saya adalah bisa akan ada kita kami anda dalam ke juga terima kasih",
};
const dictionaries = Object.entries(common).map(([language, words]) => ({
  language: language as Language,
  words: new Set(words.split(" ")),
}));

export function detectLanguage(text: string, pair: Pair): Language {
  const sample = text.slice(0, 3000).normalize("NFC");
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(sample)) return "ja";
  if (/\p{Script=Hangul}/u.test(sample)) return "ko";
  if (/\p{Script=Thai}/u.test(sample)) return "th";
  const letters = sample.match(/\p{L}/gu) ?? [];
  if (letters.filter((ch) => /\p{Script=Cyrillic}/u.test(ch)).length > letters.length * 0.3) return "ru";
  if (letters.filter((ch) => /\p{Script=Han}/u.test(ch)).length > letters.length * 0.3) {
    return [pair.mine, pair.other].find((code) => code === "ja" || code.startsWith("zh-")) ?? "zh-Hans";
  }
  if (/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu.test(sample)) return "vi";
  const tokens = sample.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
  let best = pair.other,
    score = 0;
  // English is first, so a tie with English keeps it as the winner.
  for (const { language, words } of dictionaries) {
    const hits = tokens.filter((word) => words.has(word)).length;
    if (hits > score) {
      best = language;
      score = hits;
    }
  }
  return best;
}
