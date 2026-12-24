import { parseAnswer } from "../answer";
import { cleanupScreenshots } from "../mac/screenshot";
import { getSettings } from "../preferences";
import type { HistoryEntry, MistakeFix, Turn, Word } from "../types";
import { collection } from "./collection";
import { putEntry, putWord, replaceMistakes, wordKey, type Mistake, type VocabularyEntry } from "./records";

export { exampleFor } from "./records";

export async function cleanupHistoryScreenshots(rows: HistoryEntry[]) {
  const paths = rows.flatMap((entry) => (entry.screenshot ? [entry.screenshot] : []));
  // An unavailable image must not prevent reading the saved text.
  await cleanupScreenshots(paths).catch(() => undefined);
}

export const history = collection<HistoryEntry>("history", cleanupHistoryScreenshots);
export const vocabulary = collection<VocabularyEntry>("vocabulary");
export const mistakes = collection<Mistake>("mistakes");

export async function saveEntry(entry: HistoryEntry): Promise<HistoryEntry> {
  if (!getSettings().saveHistory) return entry;
  const [saved] = await history.update((rows) => putEntry(rows, entry));
  return saved;
}

export async function saveConversation(id: string, conversation: Turn[]): Promise<void> {
  if (!getSettings().saveHistory) return;
  await history.update((rows) => rows.map((row) => (row.id === id ? { ...row, conversation } : row)));
}

export async function addWord(word: Word, example = ""): Promise<{ count: number }> {
  const [saved] = await vocabulary.update((rows) => putWord(rows, word, example, Date.now()));
  return { count: saved.count };
}

export async function wordStatus(excludeHistoryId?: string) {
  const [words, entries] = await Promise.all([vocabulary.read(), history.read()]);
  const known = new Set(words.map((row) => wordKey(row.word)));
  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry.id === excludeHistoryId || (entry.mode === "translate" && entry.slackUrl)) continue;
    for (const suggestion of parseAnswer(entry.raw).words) seen.add(wordKey(suggestion.word));
  }
  return { known, seen };
}

export async function recordMistakes(text: string, fixes: MistakeFix[]): Promise<void> {
  if (!getSettings().saveMistakes) return;
  await mistakes.update((rows) => replaceMistakes(rows, text, fixes, Date.now()));
}
