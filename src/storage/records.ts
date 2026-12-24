import { createHash, randomUUID } from "node:crypto";
import type { HistoryEntry, MistakeFix, Word } from "../types";

export interface VocabularyEntry extends Word {
  id: string;
  example: string;
  count: number;
  added: number;
  lastSeen: number;
}

export interface Mistake extends MistakeFix {
  id: string;
  date: number;
  source: string;
  sourceId: string;
}

export function putEntry(entries: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const matches = (other: HistoryEntry) =>
    other.text === entry.text &&
    other.mode === entry.mode &&
    other.tone === entry.tone &&
    other.target === entry.target;
  const previous = entries.find(matches);
  const latest = previous
    ? { ...entry, id: previous.id, conversation: previous.conversation ?? entry.conversation }
    : entry;
  return [latest, ...entries.filter((row) => !matches(row))].slice(0, 200);
}

export function wordKey(word: string): string {
  return word.trim().normalize("NFC").toLowerCase();
}

export function usableExample(word: string, example: string): string {
  const key = (value: string) =>
    wordKey(value)
      .replace(/\s+/gu, " ")
      .replace(/[.!?。！？]+$/u, "")
      .trim();
  return key(word) === key(example) ? "" : example.trim();
}

export function putWord(words: VocabularyEntry[], input: Word, example: string, now: number): VocabularyEntry[] {
  const key = wordKey(input.word);
  if (!key) throw new Error("A word is required.");
  const previous = words.find((entry) => wordKey(entry.word) === key);
  const latest: VocabularyEntry = {
    id: previous?.id ?? randomUUID(),
    word: previous?.word ?? input.word.trim(),
    meaning: previous?.meaning || input.meaning.trim(),
    example: usableExample(input.word, previous?.example ?? "") || usableExample(input.word, example),
    count: (previous?.count ?? 0) + 1,
    added: previous?.added ?? now,
    lastSeen: now,
  };
  return [latest, ...words.filter((entry) => entry !== previous)];
}

export function dictionaryAnswer(answer: string): Word & { example: string } {
  const line = answer.trim();
  const [word, meaning, example, extra] = line.split("|").map((value) => value.trim());
  if (!word || !meaning || !example || extra !== undefined || /[\r\n]/.test(line)) {
    throw new Error("Could not read the vocabulary entry. Try again.");
  }
  return { word, meaning, example };
}

export function exampleFor(text: string, word: string): string {
  const key = wordKey(word);
  if (!key) return "";
  const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
  const unspaced = /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}\p{Script=Thai}]/u.test(key);
  for (const { segment } of sentences.segment(text)) {
    if (!usableExample(word, segment)) continue;
    const line = wordKey(segment);
    for (let index = line.indexOf(key); index >= 0; index = line.indexOf(key, index + 1)) {
      const before = line[index - 1] ?? "";
      const after = line[index + key.length] ?? "";
      if (unspaced || !/[\p{L}\p{N}]/u.test(before + after)) return segment.trim();
    }
  }
  return "";
}

export function replaceMistakes(rows: Mistake[], text: string, fixes: MistakeFix[], date: number): Mistake[] {
  // Two different drafts can share their first 500 characters. Keep only a preview and a stable identifier.
  const sourceId = createHash("sha256").update(text).digest("hex");
  const source = Array.from(text).slice(0, 500).join("");
  const latest = fixes.map((fix) => ({ ...fix, id: randomUUID(), sourceId, source, date }));
  return [...latest, ...rows.filter((row) => row.sourceId !== sourceId)].slice(0, 2000);
}

export function groupMistakes(rows: Mistake[], cutoff: number) {
  const groups = new Map<string, Map<string, Mistake[]>>();
  for (const row of rows) {
    if (row.date < cutoff) continue;
    const kinds = groups.get(row.aspect) ?? new Map<string, Mistake[]>();
    const examples = kinds.get(row.kind) ?? [];
    examples.push(row);
    kinds.set(row.kind, examples);
    groups.set(row.aspect, kinds);
  }
  return Array.from(groups, ([aspect, kinds]) => ({
    aspect,
    kinds: Array.from(kinds, ([kind, examples]) => ({ kind, examples })).sort(
      (a, b) => b.examples.length - a.examples.length || a.kind.localeCompare(b.kind),
    ),
  }));
}
