import { Action, ActionPanel, Icon, Keyboard, List, open, showToast, Toast } from "@raycast/api";
import { memo, useState } from "react";
import { parseAnswer } from "./answer";
import { historyMarkdown } from "./answer-view";
import FollowUp from "./follow-up";
import { cleanupHistoryScreenshots, history } from "./storage";
import { DeleteActions, useRecords } from "./storage/list";
import { MODES, type HistoryEntry } from "./types";

const icons = { translate: Icon.Globe, proofread: Icon.CheckList, rephrase: Icon.Pencil, explain: Icon.LightBulb };
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function preview(text: string) {
  const chars = Array.from(text.slice(0, 80).replace(/\s+/g, " ").trim());
  return chars.length > 20 ? chars.slice(0, 20).join("") + "…" : chars.join("");
}

async function openScreenshot(path: string) {
  try {
    await open(path);
  } catch {
    await showToast({ style: Toast.Style.Failure, title: "Could not open this screenshot" });
  }
}

const HistoryRow = memo(function HistoryRow({ entry }: { entry: HistoryEntry }) {
  const body = entry.slackUrl && entry.mode === "translate" ? entry.raw : parseAnswer(entry.raw).body;
  const turns = entry.conversation?.length;
  const footer = MODES[entry.mode] + " · " + date.format(entry.date);
  const screenshot = entry.screenshot;
  return (
    <List.Item
      id={entry.id}
      icon={icons[entry.mode]}
      title={preview(entry.text)}
      subtitle={preview(body)}
      detail={<List.Item.Detail markdown={historyMarkdown(entry) + "\n\n---\n\n" + footer} />}
      actions={
        <ActionPanel>
          <Action.Paste title="Paste" content={body} />
          <Action.CopyToClipboard title="Copy Result" content={body} />
          <Action.Push
            icon={Icon.SpeechBubble}
            title={turns ? "Continue Questions (" + turns + ")" : "Ask a Follow-Up Question"}
            target={<FollowUp entry={entry} />}
            shortcut={{ modifiers: ["cmd"], key: "j" }}
          />
          <Action.CopyToClipboard
            title="Copy Source Text"
            content={entry.text}
            shortcut={Keyboard.Shortcut.Common.Copy}
          />
          {screenshot && (
            <Action
              title="Open Screenshot"
              icon={Icon.Image}
              shortcut={Keyboard.Shortcut.Common.Open}
              onAction={() => openScreenshot(screenshot)}
            />
          )}
          {entry.slackUrl && <Action.OpenInBrowser title="Open in Slack" url={entry.slackUrl} />}
          <DeleteActions
            collection={history}
            matches={(row) => row.id === entry.id}
            title="Delete Entry"
            allTitle="Delete All History"
          />
        </ActionPanel>
      }
    />
  );
});

export default function History() {
  const { records, isLoading } = useRecords(history, cleanupHistoryScreenshots);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const filtered = query
    ? records.filter(({ text, raw, mode }) => [text, raw, mode].some((value) => value.toLowerCase().includes(query)))
    : records;
  return (
    <List
      isLoading={isLoading}
      isShowingDetail={filtered.length > 0}
      searchBarPlaceholder="Search source text or results…"
      onSearchTextChange={setSearch}
      filtering={false}
    >
      {!isLoading && !records.length && (
        <List.EmptyView
          icon={Icon.Clock}
          title="No History Yet"
          description="Use Translate Selection with History turned on to save your first result."
        />
      )}
      {filtered.map((entry) => (
        <HistoryRow key={entry.id} entry={entry} />
      ))}
    </List>
  );
}
