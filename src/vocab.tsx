import { Action, ActionPanel, Icon, Keyboard, launchCommand, LaunchType, List, showToast, Toast } from "@raycast/api";
import { detailMarkdown } from "./answer-view";
import { useEffect, useState } from "react";
import { escapeMarkdown } from "./answer";
import { SpeechActions, stopReading } from "./mac/speech";
import { vocabulary } from "./storage";
import { DeleteActions, useRecords } from "./storage/list";
import { usableExample, type VocabularyEntry } from "./storage/records";
import type { ResultContext } from "./types";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

async function explain(text: string) {
  const context: ResultContext = { mode: "explain", text, source: "Selection" };
  try {
    await launchCommand({ name: "result", type: LaunchType.UserInitiated, context });
  } catch {
    await showToast({ style: Toast.Style.Failure, title: "Enable Translate Clipboard in Raycast Settings" });
  }
}

function WordRow({ entry }: { entry: VocabularyEntry }) {
  const { word, meaning, count, added, lastSeen } = entry;
  const example = usableExample(word, entry.example);
  const markdown = detailMarkdown(
    word,
    escapeMarkdown(meaning),
    example ? "#### Example\n\n" + escapeMarkdown(example) : "",
  );
  return (
    <List.Item
      id={entry.id}
      title={word}
      keywords={[meaning, example]}
      accessories={[{ text: count + "×", tooltip: "Times looked up" }]}
      detail={
        <List.Item.Detail
          markdown={markdown}
          metadata={
            <List.Item.Detail.Metadata>
              <List.Item.Detail.Metadata.Label title="Times Looked Up" text={String(count)} />
              <List.Item.Detail.Metadata.Label title="Last Looked Up" text={date.format(lastSeen)} />
              <List.Item.Detail.Metadata.Label title="Added" text={date.format(added)} />
            </List.Item.Detail.Metadata>
          }
        />
      }
      actions={
        <ActionPanel>
          <Action.CopyToClipboard title="Copy Word" content={word} />
          <Action title="Explain in Detail" icon={Icon.LightBulb} onAction={() => explain(word)} />
          {example && (
            <Action.CopyToClipboard title="Copy Example" content={example} shortcut={Keyboard.Shortcut.Common.Copy} />
          )}
          <SpeechActions text={word} example={example} />
          <DeleteActions
            collection={vocabulary}
            title="Delete Word"
            allTitle="Delete Whole Vocabulary"
            matches={(row) => row.id === entry.id}
          />
        </ActionPanel>
      }
    />
  );
}

export default function Vocabulary() {
  useEffect(() => stopReading, []);
  const { records, isLoading } = useRecords(vocabulary);
  const [order, setOrder] = useState("recent");
  const sorted = [...records];
  if (order === "count") sorted.sort((a, b) => b.count - a.count || b.lastSeen - a.lastSeen);
  if (order === "alpha") sorted.sort((a, b) => a.word.localeCompare(b.word, undefined, { sensitivity: "base" }));
  return (
    <List
      isLoading={isLoading}
      isShowingDetail={records.length > 0}
      searchBarPlaceholder="Search words, meanings or examples…"
      searchBarAccessory={
        <List.Dropdown id="vocabulary-order" tooltip="Sort vocabulary" storeValue onChange={setOrder}>
          <List.Dropdown.Item title="Most Recent" value="recent" />
          <List.Dropdown.Item title="Most Looked Up" value="count" />
          <List.Dropdown.Item title="A–Z" value="alpha" />
        </List.Dropdown>
      }
    >
      {!isLoading && !records.length && (
        <List.EmptyView
          icon={Icon.Book}
          title="No Saved Words Yet"
          description="Run Add Selected Word to Vocabulary or press ⌘⇧1 on a result with suggestions."
        />
      )}
      {sorted.map((entry) => (
        <WordRow key={entry.id} entry={entry} />
      ))}
    </List>
  );
}
