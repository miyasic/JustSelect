import type { Language } from "../types";

const preferred: Record<Language, string[]> = {
  en: ["Samantha", "Alex", "Daniel", "Karen", "Moira"],
  ja: ["Kyoko", "Otoya"],
  "zh-Hans": ["Ting-Ting", "Tingting", "Li-mu"],
  "zh-Hant": ["Mei-Jia", "Meijia", "Sin-ji"],
  ko: ["Yuna"],
  es: ["Mónica", "Monica", "Paulina"],
  fr: ["Thomas", "Amélie"],
  de: ["Anna", "Markus"],
  pt: ["Luciana", "Joana"],
  it: ["Alice", "Luca"],
  ru: ["Milena", "Yuri"],
  vi: ["Linh"],
  id: ["Damayanti"],
  th: ["Kanya"],
};

const effects = new Set(
  (
    "Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Fred|Good News|Hysterical|Jester|Junior|" +
    "Kathy|Organ|Pipe Organ|Princess|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox"
  )
    .toLowerCase()
    .split("|"),
);

export function chooseVoice(list: string, language: Language): string | undefined {
  const candidates: string[] = [];
  for (const line of list.split("\n")) {
    const match = /^\s*(.+?)\s+([a-z]{2}[-_][\w-]+)\s+#/i.exec(line);
    if (!match) continue;
    const [, name, locale] = match;
    if (effects.has(name.split(" (")[0].toLowerCase())) continue;
    const code = locale.startsWith("zh")
      ? /[-_](TW|HK|MO|Hant)(?:[-_]|$)/i.test(locale)
        ? "zh-Hant"
        : "zh-Hans"
      : locale.slice(0, 2);
    if (code === language) candidates.push(name);
  }
  for (const name of preferred[language]) {
    const voice = candidates.find((item) => item === name || item.startsWith(name + " ("));
    if (voice) return voice;
  }
  return candidates[0];
}
