import { Clipboard, showToast, Toast } from "@raycast/api";
import { randomUUID } from "node:crypto";
import { useEffect, useRef, useState } from "react";
import { readSlackThread, runAI, tierFor } from "./ai";
import { selectedTool, type Executable } from "./ai/discovery";
import { isSingleWord, normalizeTranslation, parseAnswer, parseFix } from "./answer";
import type { WordStatus } from "./answer-view";
import { AppError } from "./errors";
import { translateWithRetry } from "./translation";
import { detectLanguage, getLanguages, LANGUAGES, translationTarget } from "./languages";
import { parseSlackLink } from "./mac/slack";
import { stopReading } from "./mac/speech";
import { revealFrames } from "./reveal";
import { getSettings } from "./preferences";
import { buildRequest } from "./prompts";
import { addWord, history, recordMistakes, saveEntry, wordStatus } from "./storage";
import type { HistoryEntry, Language, Mode, Pair, ResultContext, Tone, Word } from "./types";

interface Source extends ResultContext {
  pair: Pair;
  language: Language;
  slackUrl?: string;
  slackBin?: Executable;
}
interface Options {
  mode: Mode;
  tone: Tone;
  choice?: Language;
}
type Model = Pick<HistoryEntry, "tool" | "tier" | "model">;
interface Result {
  source?: Source;
  raw: string;
  visible?: string;
  target?: Language;
  instructions?: string;
  model?: Model;
  entry?: HistoryEntry;
  status?: WordStatus;
  error?: Error;
  reading?: boolean;
  waiting?: boolean;
}

async function loadSource(input: ResultContext | undefined, signal: AbortSignal, reading: () => void): Promise<Source> {
  const context: ResultContext = input ?? {
    mode: "translate",
    text: (await Clipboard.readText()) ?? "",
    source: "Clipboard",
  };
  if (!context.text.trim()) throw new AppError("empty", "Copy some text, then run Translate Clipboard again.");
  const pair = await getLanguages();
  const link =
    context.mode === "translate" && context.source !== "Screenshot" ? parseSlackLink(context.text) : undefined;
  signal.throwIfAborted();
  if (link) reading();
  const slackBin = link ? await selectedTool(signal) : undefined;
  const text = link && slackBin ? await readSlackThread(link, signal, slackBin) : context.text;
  return { ...context, pair, text, language: detectLanguage(text, pair), slackBin, slackUrl: link?.url };
}

function outputLanguage(source: Source, options: Options) {
  if (options.mode === "explain") return source.pair.mine;
  if (options.mode !== "translate") return source.language;
  if (source.slackUrl) return options.choice ?? source.pair.mine;
  return translationTarget(source.language, source.pair, options.choice);
}

async function learn(word: Word, example = "", automatic = false) {
  const { count } = await addWord(word, example);
  if (!automatic || count > 1) {
    await showToast({
      style: Toast.Style.Success,
      title: count > 1 ? `Already in vocabulary · Looked up ${count} times` : "Added to vocabulary",
      message: word.word,
    });
  }
}

async function persist(entry: HistoryEntry, autoAdd: boolean) {
  const { text, mode, language, mine, raw } = entry;
  const answer = parseAnswer(raw);
  const writes: Promise<unknown>[] = [];
  if (mode === "proofread" && language !== mine) {
    writes.push(
      recordMistakes(
        text,
        answer.items.map(parseFix).filter((fix) => fix !== undefined),
      ),
    );
  }
  if (autoAdd && answer.body) {
    const term = text.trim();
    const word = language !== mine ? { word: term, meaning: answer.body } : { word: answer.body, meaning: term };
    writes.push(learn(word, "", true));
  }
  await Promise.all(writes);
}

export function useResult(input?: ResultContext) {
  const [options, setOptions] = useState<Options>(() => ({
    mode: input?.mode ?? "translate",
    tone: getSettings().tone,
  }));
  const [result, setResult] = useState<Result>({ raw: "" });
  const cached = useRef<Source | undefined>(undefined);
  const counted = useRef(false);

  function change(next: Partial<Options> = {}) {
    setOptions((current) => ({ ...current, ...next }));
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const update = (patch: Partial<Result>) => {
      if (!signal.aborted) setResult((current) => ({ ...current, ...patch }));
    };
    setResult({ raw: "", source: cached.current });
    let frameTimer: ReturnType<typeof setTimeout> | undefined;
    let visible = "";
    let latest = "";
    function reveal(raw: string) {
      if (raw === latest || signal.aborted) return;
      latest = raw;
      clearTimeout(frameTimer);
      const frames = revealFrames(raw, visible);
      function advance() {
        if (signal.aborted) return;
        visible = frames.shift() ?? raw;
        update({ visible });
        if (frames.length) frameTimer = setTimeout(advance, visible.includes("\n===") ? 85 : 33);
      }
      advance();
    }
    let timer = setTimeout(() => update({ waiting: true }), 20000);
    const { mode, tone } = options;

    async function generate() {
      const source = cached.current ?? (await loadSource(input, signal, () => update({ reading: true })));
      signal.throwIfAborted();
      cached.current = source;
      const {
        text,
        language,
        pair: { mine },
        screenshot,
        slackUrl,
      } = source;
      const target = outputLanguage(source, options);
      const thread = !!slackUrl && mode === "translate";
      const settings = getSettings();
      const instructions = settings[`${mode}Instructions`]?.trim();
      update({ source, target, instructions, reading: false, waiting: false });
      clearTimeout(timer);
      timer = setTimeout(() => update({ waiting: true }), 20000);
      const request = buildRequest({
        text,
        language,
        mine,
        mode,
        tone,
        target,
        instructions,
        thread,
        vocabSuggestions: settings.vocabSuggestions,
      });
      let selected: Model | undefined;
      const bin = source.slackBin ?? (await selectedTool(signal));
      const tier = tierFor(mode);
      const run = (retry: boolean) => {
        if (retry) {
          clearTimeout(frameTimer);
          clearTimeout(timer);
          visible = latest = "";
          update({ visible: "", waiting: false });
          timer = setTimeout(() => update({ waiting: true }), 20000);
        }
        return runAI(
          {
            ...request,
            signal,
            system: retry
              ? request.system +
                "\nWrite the translation in " +
                LANGUAGES[target].english +
                " only. Do not include self-corrections."
              : request.system,
            tier,
            sourceLength: Array.from(text).length,
            onModel: (tool, tier, model) => {
              selected = { tool, tier, model };
              update({ model: selected });
            },
            onText: (partial) => {
              clearTimeout(timer);
              if (mode === "translate" && !thread) {
                reveal(normalizeTranslation(partial, text));
                update({ waiting: false });
              } else {
                update({ raw: partial, waiting: false });
              }
            },
          },
          bin,
        );
      };
      const raw =
        mode === "translate" && !thread ? await translateWithRetry(text, target, signal, run) : await run(false);
      clearTimeout(timer);
      signal.throwIfAborted();
      if (!selected) throw new Error("Could not identify the AI model.");
      const entry: HistoryEntry = {
        id: randomUUID(),
        date: Date.now(),
        mode,
        text,
        raw,
        tone,
        target,
        language,
        mine,
        ...selected,
        screenshot,
        slackUrl,
      };
      if (mode === "translate" && !thread) reveal(raw);
      update({ raw, waiting: false });
      const autoAdd =
        settings.vocabAutoAdd &&
        !counted.current &&
        !slackUrl &&
        isSingleWord(text) &&
        (mode === "translate" || (mode === "explain" && language !== mine));
      if (autoAdd) counted.current = true;
      // Saving is independent of rendering. A storage failure must never hide a successful answer.
      const [saved, extras] = await Promise.allSettled([saveEntry(entry), persist(entry, autoAdd)]);
      const current = saved.status === "fulfilled" ? saved.value : entry;
      update({ entry: current });
      if (signal.aborted) return;
      if (saved.status === "rejected" || extras.status === "rejected") {
        await showToast({ style: Toast.Style.Failure, title: "Could not save all results on this Mac" });
      }
      if (!thread && settings.vocabSuggestions && parseAnswer(raw).words.length) {
        const status = await wordStatus(current.id).catch(() => undefined);
        update({ status });
      }
    }

    void generate().catch((error) => {
      clearTimeout(timer);
      clearTimeout(frameTimer);
      update({ error: error instanceof Error ? error : new Error(String(error)) });
    });
    return () => {
      clearTimeout(timer);
      clearTimeout(frameTimer);
      controller.abort();
      stopReading();
    };
  }, [options, input]);

  useEffect(() => {
    const stop = history.subscribe((rows) => {
      setResult((current) => {
        const entry = rows.find((row) => row.id === current.entry?.id);
        return entry ? { ...current, entry } : current;
      });
    });
    return () => {
      stop();
    };
  }, []);

  async function addSuggestion(word: Word, example: string) {
    try {
      await learn(word, example);
      const status = await wordStatus(result.entry?.id);
      setResult((current) => ({ ...current, status }));
    } catch {
      await showToast({ style: Toast.Style.Failure, title: "Could not save this word" });
    }
  }
  return { result, options, change, addSuggestion };
}
