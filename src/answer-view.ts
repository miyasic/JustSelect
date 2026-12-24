import { escapeMarkdown as escape, parseAnswer, parseFix, quote, type Answer, type Item } from "./answer";
import type { HistoryEntry, Mode } from "./types";

const headings = {
  translate: "Other ways to say it",
  proofread: "Fixes",
  rephrase: "Other versions",
  explain: "Key points",
};

export interface WordStatus {
  known: Set<string>;
  seen: Set<string>;
}

export function shorten(text: string, limit: number): string {
  const chars = Array.from(text);
  return chars.length > limit ? chars.slice(0, limit).join("") + "…" : text;
}

function renderItem(mode: Mode, item: Item, index: number, history: boolean) {
  if (mode === "translate" || mode === "rephrase") {
    const key = !history && index < 5 ? `\`⌘${index + 1}\`  ` : "";
    return `${key}${escape(item.label)}\n${quote(item.description)}`;
  }
  if (mode === "proofread") {
    const fix = parseFix(item);
    const change = /^(.+?)\s*→\s*(.+)$/u.exec(item.label);
    if (change) {
      const tag = fix ? `\`${fix.aspect} / ${fix.kind}\`  \n` : "";
      return tag + `~~${escape(change[1])}~~ → **${escape(change[2])}**  \n${escape(fix?.reason ?? item.description)}`;
    }
  }
  return `${escape(item.label)}\n${quote(item.description)}`;
}

// Preserve Slack's message formatting without loading inline images from untrusted text.
export function threadMarkdown(raw: string) {
  return raw.replace(/!\[/g, "\\![").replace(/<img\b/gi, "&lt;img");
}

// Context is plain text. The body and optional sections are already formatted Markdown.
export function detailMarkdown(context: string, body: string, ...sections: string[]) {
  const parts = context ? [quote(context), body] : [body];
  const details = sections.filter(Boolean);
  if (details.length) parts.push("---", ...details);
  return parts.join("\n\n");
}

export function answerMarkdown(mode: Mode, text: string, answer: Answer, status?: WordStatus, history = false) {
  const parts: string[] = [];
  if (answer.translation) parts.push("#### Translation", quote(answer.translation));
  if (answer.items.length) {
    parts.push("#### " + headings[mode], ...answer.items.map((item, i) => renderItem(mode, item, i, history)));
  }
  parts.push(...answer.notes.map((note) => quote("💡 " + note)));
  if (answer.words.length) {
    parts.push("#### Words to learn");
    answer.words.forEach(({ word, meaning }, index) => {
      const key = word.trim().normalize("NFC").toLowerCase();
      const badge = status?.known.has(key) ? " · ✓ In vocabulary" : status?.seen.has(key) ? " · Seen before" : "";
      const shortcut = history ? "" : `\`⌘⇧${index + 1}\`  `;
      parts.push(`${shortcut}**${escape(word)}** — ${escape(meaning)}${badge}`);
    });
  }
  const source = mode === "proofread" ? text : shorten(text, 600);
  return detailMarkdown(source, escape(answer.body) || "Thinking…", ...parts);
}

export function historyMarkdown(entry: HistoryEntry) {
  if (entry.slackUrl && entry.mode === "translate") return threadMarkdown(entry.raw);
  return answerMarkdown(entry.mode, entry.text, parseAnswer(entry.raw), undefined, true);
}
