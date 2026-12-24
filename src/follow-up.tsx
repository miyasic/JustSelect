import { Action, ActionPanel, Icon, Keyboard, List, showToast, Toast } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { runAI } from "./ai";
import { escapeMarkdown as escape, quote } from "./answer";
import { answerMarkdown, shorten, threadMarkdown } from "./answer-view";
import { parseAnswer } from "./answer";
import { ErrorActions, errorMarkdown } from "./errors";
import { SpeechActions, stopReading } from "./mac/speech";
import { buildFollowUp } from "./prompts";
import { saveConversation } from "./storage";
import type { HistoryEntry, Turn } from "./types";

const suggestions = {
  translate: [
    "Make it more casual",
    "Make it more polite",
    "3 example sentences using this",
    "How do the alternatives differ?",
  ],
  proofread: [
    "Explain the fixes in more detail",
    "Make it more casual",
    "Make it more polite",
    "Tips to avoid these mistakes",
  ],
  rephrase: ["Make it shorter", "Make it more polite", "Make it more casual", "3 more versions"],
  explain: [
    "3 example sentences using this",
    "How is it different from similar expressions?",
    "Is it OK to use at work?",
    "How would I say this myself?",
  ],
};

function transcript(entry: HistoryEntry, turns: Turn[]) {
  return [
    "Source\n" + entry.text,
    "Result\n" + entry.raw,
    ...turns.map((turn) => "Q: " + turn.question + "\n\nA: " + turn.answer),
  ].join("\n\n");
}

interface Pending extends Turn {
  waiting?: boolean;
  error?: Error;
}

export default function FollowUp({ entry }: { entry: HistoryEntry }) {
  const [turns, setTurns] = useState(entry.conversation ?? []);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<Pending>();
  const [selected, setSelected] = useState<string | null>(null);
  const controller = useRef<AbortController | undefined>(undefined);
  const busy = !!pending && !pending.error;
  const latest = turns.at(-1)?.answer;
  const question = query.trim();

  useEffect(
    () => () => {
      controller.current?.abort();
      stopReading();
    },
    [],
  );

  function cancel() {
    controller.current?.abort();
    controller.current = undefined;
    setPending(undefined);
  }

  async function ask(value: string) {
    if (!value.trim() || controller.current) return;
    const request = new AbortController();
    controller.current = request;
    const { signal } = request;
    const update = (answer: string, waiting = false) => {
      if (!signal.aborted) setPending({ question: value, answer, waiting });
    };
    setQuery("");
    setSelected("pending");
    update("");
    const timer = setTimeout(() => update("", true), 20000);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    try {
      const answer = await runAI({
        ...buildFollowUp({ ...entry, conversation: turns }, value),
        signal,
        tier: entry.tier,
        onText: (partial) => {
          clearTimeout(timer);
          update(partial);
        },
      });
      if (signal.aborted) return;
      const next = [...turns, { question: value, answer }];
      setTurns(next);
      setSelected(null);
      setPending(undefined);
      void saveConversation(entry.id, next).catch(() =>
        showToast({ style: Toast.Style.Failure, title: "Could not save this conversation" }),
      );
    } catch (error) {
      if (!signal.aborted)
        setPending({ question: value, answer: "", error: error instanceof Error ? error : new Error(String(error)) });
    } finally {
      clearTimeout(timer);
      if (controller.current === request) controller.current = undefined;
    }
  }

  const remaining = suggestions[entry.mode].filter((value) => !turns.some((t) => t.question === value));
  const markdown = [
    quote(entry.text),
    entry.slackUrl && entry.mode === "translate"
      ? threadMarkdown(entry.raw)
      : answerMarkdown(entry.mode, "", parseAnswer(entry.raw), undefined, true),
    ...turns.flatMap(({ question, answer }, index) => {
      const full = selected === "turn-" + index || (!pending && index === turns.length - 1);
      return ["---", quote(question), escape(full ? answer : shorten(answer, 90))];
    }),
  ];
  if (pending) {
    markdown.push(
      "---",
      quote(pending.question),
      pending.error
        ? errorMarkdown(pending.error)
        : pending.waiting
          ? "Still waiting… Press ⌘R to try again."
          : escape(pending.answer) || "Thinking…",
    );
  }
  const detail = <List.Item.Detail markdown={markdown.join("\n\n")} />;
  function actions(value?: string) {
    return (
      <ActionPanel>
        {pending?.error && (
          <>
            <ErrorActions error={pending.error} retry={() => ask(pending.question)} />
            <Action title="Dismiss Error" icon={Icon.XMarkCircle} onAction={cancel} />
          </>
        )}
        {busy && pending && (
          <>
            <Action title="Stop Waiting for the Answer" icon={Icon.Stop} onAction={cancel} />
            <Action
              title="Try Again"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={() => {
                cancel();
                void ask(pending.question);
              }}
            />
          </>
        )}
        {value && <Action title="Ask Question" icon={Icon.SpeechBubble} onAction={() => ask(value)} />}
        {!busy && latest && (
          <>
            <Action.CopyToClipboard title="Copy Latest Answer" content={latest} />
            <Action.Paste title="Paste Latest Answer" content={latest} />
            <SpeechActions text={latest} />
          </>
        )}
        <Action.CopyToClipboard
          title="Copy Conversation"
          shortcut={Keyboard.Shortcut.Common.Copy}
          content={transcript(entry, turns)}
        />
      </ActionPanel>
    );
  }
  return (
    <List
      navigationTitle="Follow-Up Questions"
      isShowingDetail
      isLoading={busy}
      filtering={false}
      searchText={query}
      searchBarPlaceholder={busy ? "Waiting for the answer…" : "Type a question and press Return…"}
      onSearchTextChange={(value) => {
        if (!busy) {
          setQuery(value);
          setPending(undefined);
        }
      }}
      onSelectionChange={setSelected}
    >
      {pending ? (
        <List.Item
          id="pending"
          icon={pending.error ? Icon.ExclamationMark : Icon.SpeechBubble}
          title={pending.question}
          detail={detail}
          actions={actions()}
        />
      ) : question ? (
        <List.Item id="ask" title={question} icon={Icon.SpeechBubble} detail={detail} actions={actions(question)} />
      ) : (
        <>
          {!!remaining.length && (
            <List.Section title="Suggested questions">
              {remaining.map((value) => (
                <List.Item
                  id={value}
                  key={value}
                  title={value}
                  icon={Icon.SpeechBubble}
                  detail={detail}
                  actions={actions(value)}
                />
              ))}
            </List.Section>
          )}
          {!!turns.length && (
            <List.Section title="Conversation">
              {turns.map((_, i) => {
                const index = turns.length - 1 - i;
                return (
                  <List.Item
                    key={index}
                    id={"turn-" + index}
                    title={turns[index].question}
                    icon={Icon.Clock}
                    detail={detail}
                    actions={actions()}
                  />
                );
              })}
            </List.Section>
          )}
        </>
      )}
    </List>
  );
}
