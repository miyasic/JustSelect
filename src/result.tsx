import {
  Action,
  ActionPanel,
  Detail,
  Icon,
  Keyboard,
  launchCommand,
  LaunchType,
  openExtensionPreferences,
  type LaunchProps,
} from "@raycast/api";
import { foreignSide, parseAnswer } from "./answer";
import { answerMarkdown, shorten, threadMarkdown } from "./answer-view";
import { AppError, ErrorView, toolNames } from "./errors";
import FollowUp from "./follow-up";
import { languageCodes, LANGUAGES } from "./languages";
import { parseSlackLink } from "./mac/slack";
import { SpeechActions } from "./mac/speech";
import { exampleFor } from "./storage";
import { MODES, TONES, type Mode, type ResultContext, type SelectionFailure, type Tone } from "./types";
import { useResult } from "./use-result";

const keys = ["1", "2", "3", "4", "5"] as const;

function Result({ input }: { input?: ResultContext }) {
  const {
    result,
    options: { mode, tone },
    change,
    addSuggestion,
  } = useResult(input);
  const { source, entry, raw, instructions, model, waiting, target, status, reading, error } = result;
  const thread = mode === "translate" && !!source?.slackUrl;
  const slackInput = thread || (!source && mode === "translate" && input?.fallback && parseSlackLink(input.text));
  const notice =
    !slackInput && (input?.fallback || source?.fallback) ? "> Nothing selected, so the clipboard was used" : undefined;
  if (error) return <ErrorView error={error} retry={() => change()} notice={notice} />;

  const text = source?.text ?? "";
  const answer = parseAnswer(thread ? "" : raw);
  const displayed = result.visible === undefined ? answer : parseAnswer(result.visible);
  const body = thread ? raw : answer.body;
  const hasTone = mode !== "explain" && !thread;
  const alternatives = mode === "translate" || mode === "rephrase";
  const foreign = source && foreignSide({ mode, text, body, mine: source.pair.mine, language: source.language });
  const language = source && LANGUAGES[source.language].english;
  const destination = target && LANGUAGES[target].english;
  const direction =
    mode === "explain"
      ? "Explained in " + destination
      : mode === "translate"
        ? (thread ? "Slack thread" : language) + " → " + destination
        : "Kept in " + language;
  const markdown = [
    notice,
    reading && "Reading the Slack thread…",
    waiting && "Still waiting… Press ⌘R to try again.",
    !reading &&
      (thread
        ? raw
          ? threadMarkdown(raw)
          : "Translating the thread…"
        : answerMarkdown(mode, text, displayed, status)),
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <Detail
      navigationTitle={`Just Select · ${MODES[mode]}`}
      isLoading={!entry}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label title="Mode" text={MODES[mode]} />
          {source && target && <Detail.Metadata.Label title="Language" text={direction} />}
          {hasTone && <Detail.Metadata.Label title="Tone" text={tone} />}
          {source?.slackUrl ? (
            <Detail.Metadata.Link title="Source" text="Slack thread" target={source.slackUrl} />
          ) : (
            <Detail.Metadata.Label title="Source" text={input?.source ?? "Clipboard"} />
          )}
          {instructions && <Detail.Metadata.Label title="Your Instructions" text={instructions} />}
          {model && (
            <Detail.Metadata.Label
              title="Model"
              text={`${toolNames[model.tool]} · ${model.tier[0].toUpperCase()}${model.tier.slice(1)}`}
            />
          )}
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          {!!body && (
            <ActionPanel.Section>
              <Action.Paste title="Paste (Replace Selection)" content={body} />
              <Action.CopyToClipboard title="Copy" content={body} />
              {entry && (
                <Action.Push
                  title="Ask a Follow-Up Question"
                  icon={Icon.SpeechBubble}
                  target={<FollowUp entry={entry} />}
                  shortcut={{ modifiers: ["cmd"], key: "j" }}
                />
              )}
              <SpeechActions text={foreign ?? body} />
            </ActionPanel.Section>
          )}
          {entry && (
            <ActionPanel.Section>
              {alternatives &&
                answer.items
                  .slice(0, 5)
                  .map(({ label }, index) => (
                    <Action.CopyToClipboard
                      key={index}
                      title={`Copy: ${shorten(label, 55)}`}
                      content={label}
                      shortcut={{ modifiers: ["cmd"], key: keys[index] }}
                    />
                  ))}
              {answer.words.map((word, index) => (
                <Action
                  key={word.word + index}
                  icon={Icon.Bookmark}
                  title={`Add to Vocabulary: ${word.word}`}
                  onAction={() => addSuggestion(word, exampleFor(foreign ?? "", word.word))}
                  shortcut={{ modifiers: ["cmd", "shift"], key: keys[index] }}
                />
              ))}
              <Action
                title="Open Vocabulary"
                icon={Icon.Book}
                onAction={() => launchCommand({ name: "vocab", type: LaunchType.UserInitiated })}
              />
            </ActionPanel.Section>
          )}
          <ActionPanel.Section>
            <Action
              title="Regenerate"
              icon={Icon.ArrowClockwise}
              onAction={() => change()}
              shortcut={Keyboard.Shortcut.Common.Refresh}
            />
            {source && (
              <ActionPanel.Submenu title="Change Mode" icon={Icon.Switch} shortcut={{ modifiers: ["cmd"], key: "m" }}>
                {(Object.keys(MODES) as Mode[]).map((value) => (
                  <Action
                    key={value}
                    title={MODES[value]}
                    icon={mode === value ? Icon.Check : undefined}
                    onAction={() => change({ mode: value })}
                  />
                ))}
              </ActionPanel.Submenu>
            )}
            {source && hasTone && (
              <ActionPanel.Submenu title="Change Tone" icon={Icon.Text} shortcut={{ modifiers: ["cmd"], key: "t" }}>
                {(Object.keys(TONES) as Tone[]).map((value) => (
                  <Action
                    key={value}
                    title={value}
                    icon={tone === value ? Icon.Check : undefined}
                    onAction={() => change({ tone: value })}
                  />
                ))}
              </ActionPanel.Submenu>
            )}
            {source && mode === "translate" && (
              <ActionPanel.Submenu
                title="Change Target Language"
                icon={Icon.Globe}
                shortcut={{ modifiers: ["cmd"], key: "l" }}
              >
                {languageCodes
                  .filter((code) => thread || code !== source.language)
                  .map((code) => (
                    <Action
                      key={code}
                      title={LANGUAGES[code].native}
                      icon={target === code ? Icon.Check : undefined}
                      onAction={() => change({ choice: code })}
                    />
                  ))}
              </ActionPanel.Submenu>
            )}
          </ActionPanel.Section>
          <ActionPanel.Section>
            {!!text && <Action.CopyToClipboard title="Copy Source Text" content={text} />}
            {source?.slackUrl && <Action.OpenInBrowser title="Open in Slack" url={source.slackUrl} />}
            <Action title="Open Extension Settings" icon={Icon.Gear} onAction={openExtensionPreferences} />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}

export default function Command({ launchContext }: LaunchProps<{ launchContext: ResultContext | SelectionFailure }>) {
  if (launchContext && "failure" in launchContext) {
    const { mode, failure, message } = launchContext;
    return (
      <ErrorView
        error={new AppError(failure, message)}
        retry={() => launchCommand({ name: mode, type: LaunchType.UserInitiated })}
      />
    );
  }
  return <Result input={launchContext} />;
}
