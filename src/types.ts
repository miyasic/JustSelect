import type { LANGUAGES } from "./languages";

export const MODES = { translate: "Translate", proofread: "Proofread", rephrase: "Rephrase", explain: "Explain" };
export const TONES = {
  Natural: "natural and neutral",
  Polite: "polite and considerate",
  Casual: "friendly and informal",
  Business: "professional and direct",
};

export type Mode = keyof typeof MODES;
export type Tone = keyof typeof TONES;
export type Tier = "best" | "balanced" | "fast";
export const toolsByPriority = ["claude", "codex", "agy"] as const;
export type Tool = (typeof toolsByPriority)[number];
export type Language = keyof typeof LANGUAGES;
export interface Pair {
  mine: Language;
  other: Language;
}

export type Settings = {
  aiTool: Tool | "auto";
  myLanguage: Language | "auto";
  otherLanguage: Language;
  longTextBalanced: boolean;
  tone: Tone;
  useClipboardFallback: boolean;
  saveHistory: boolean;
  vocabSuggestions: boolean;
  vocabAutoAdd: boolean;
  saveMistakes: boolean;
  claudePath?: string;
  codexPath?: string;
  agyPath?: string;
} & Record<`${Mode}Model`, Tier | "auto"> &
  Partial<Record<`${Mode}Instructions`, string>>;

export type ResultContext = {
  mode: Mode;
  text: string;
  source: "Selection" | "Clipboard" | "Screenshot";
  fallback?: boolean;
  screenshot?: string;
};

export type SelectionFailure = {
  mode: Mode;
  failure: "accessibility" | "automation" | "empty";
  message: string;
};

export interface Turn {
  question: string;
  answer: string;
}

export interface HistoryEntry {
  id: string;
  date: number;
  mode: Mode;
  text: string;
  raw: string;
  tone: Tone;
  target: Language;
  language: Language;
  mine: Language;
  tool: Tool;
  model: string;
  tier: Tier;
  screenshot?: string;
  slackUrl?: string;
  conversation?: Turn[];
}

export interface Word {
  word: string;
  meaning: string;
}

export interface MistakeFix {
  aspect: string;
  kind: string;
  before: string;
  after: string;
  reason: string;
}
