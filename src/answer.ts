import type { MistakeFix, Word } from "./types";

export interface Item {
  label: string;
  description: string;
}

export interface Answer {
  body: string;
  items: Item[];
  notes: string[];
  words: Word[];
  translation: string;
}

export const ASPECTS: Record<string, readonly string[]> = {
  Grammar: [
    "Articles",
    "Prepositions",
    "Tense",
    "Singular/plural",
    "Verb form",
    "Subject-verb agreement",
    "Word order",
    "Other",
  ],
  Naturalness: ["Word choice", "Phrasing", "Too casual/too formal", "Other"],
  Politeness: ["Commanding tone", "Blunt or blaming", "Missing thanks or apology", "Other"],
};

export function parseAnswer(raw: string): Answer {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const separator = lines.findIndex((line) => line.trim() === "===");
  const body = (separator < 0 ? lines : lines.slice(0, separator)).join("\n").trim();
  const answer: Answer = { body, items: [], notes: [], words: [], translation: "" };
  if (separator < 0) return answer;
  const translation: string[] = [];
  for (const line of lines.slice(separator + 1)) {
    const match = /^([-・*+>]) (.*)$/.exec(line.trimStart());
    if (!match) continue;
    const [, prefix, content] = match;
    if (prefix === ">") {
      translation.push(content.trim());
    } else if (prefix === "*") {
      if (content.trim()) answer.notes.push(content.trim());
    } else {
      const divider = content.indexOf(" | ");
      if (divider < 1) continue;
      const label = content.slice(0, divider).trim();
      const description = content.slice(divider + 3).trim();
      if (!label || !description) continue;
      if (prefix === "+") {
        const word = label.replace(/\s*[（(][^()（）]*[)）]\s*$/u, "").trim();
        if (word && answer.words.length < 3) answer.words.push({ word, meaning: description });
      } else {
        answer.items.push({ label, description });
      }
    }
  }
  answer.translation = translation.join("\n").trim();
  return answer;
}

export function parseFix({ label, description }: Item): MistakeFix | undefined {
  const tag = /^\[([^/\]]+)\/([^\]]+)\]\s*(.*)$/u.exec(description);
  const change = /^(.+?)\s*→\s*(.+)$/u.exec(label);
  if (!tag || !change || !Object.hasOwn(ASPECTS, tag[1])) return;
  const [, aspect, category, reason] = tag;
  const kind = ASPECTS[aspect].includes(category) ? category : "Other";
  return { aspect, kind, before: change[1].trim(), after: change[2].trim(), reason };
}

export function isSingleWord(text: string): boolean {
  if (/[\r\n]/u.test(text)) return false;
  const value = text.trim();
  if (!value || value.split(/\s+/).length > 3) return false;
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(value)) {
    return Array.from(value).length <= 15 && !/\p{P}/u.test(value);
  }
  return true;
}

export function escapeMarkdown(text: string): string {
  return (
    text
      .replace(/\r\n?/g, "\n")
      .replace(/[\\`*_{}<>#+.!|~=-]/g, "\\$&")
      // Raycast treats backslash-delimited brackets as math and auto-links bare URLs.
      .replace(/[()[\]]/g, (char) => `&#${char.charCodeAt(0)};`)
      .replace(/\b(https?|ftp):\/\//gi, "$1\u200b://")
      .replace(/\n/g, "  \n")
  );
}

export function quote(text: string): string {
  return escapeMarkdown(text).replace(/^/gm, "> ");
}

export function foreignSide(entry: {
  mode: string;
  language: string;
  mine: string;
  text: string;
  body: string;
}): string | undefined {
  if (entry.language !== entry.mine) return entry.text;
  if (entry.mode === "translate") return entry.body;
}

// Short translations sometimes end with alternative rows just before the separator.
// Only move a complete trailing block. Keep source lists and incomplete streams intact.
export function normalizeTranslation(raw: string, source: string): string {
  if (!raw.includes("===") || Array.from(source).length > 200 || /^\s*- .* \| /m.test(source)) return raw;
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const separator = lines.findIndex((line) => line.trim() === "===");
  if (separator < 1) return raw;
  let start = separator;
  let count = 0;
  while (start > 0) {
    const line = lines[start - 1].trim();
    if (/^- [^|]+ \| \S/.test(line)) count++;
    else if (line) break;
    start--;
  }
  if (!start || !count || count > 2) return raw;
  lines.splice(separator, 1);
  lines.splice(start, 0, "===");
  return lines.join("\n");
}
