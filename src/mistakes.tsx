import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { detailMarkdown } from "./answer-view";
import { useEffect, useState } from "react";
import { escapeMarkdown } from "./answer";
import { getLanguages } from "./languages";
import { mistakes } from "./storage";
import { DeleteActions, useRecords } from "./storage/list";
import { groupMistakes, type Mistake } from "./storage/records";

const japaneseLabels: Record<string, string> = {
  Grammar: "文法",
  Naturalness: "自然さ",
  Politeness: "丁寧さ",
  Articles: "冠詞",
  Prepositions: "前置詞",
  Tense: "時制",
  "Singular/plural": "単数・複数",
  "Verb form": "動詞の形",
  "Subject-verb agreement": "主語と動詞の一致",
  "Word order": "語順",
  "Word choice": "語彙選び",
  Phrasing: "言い回し",
  "Too casual/too formal": "くだけすぎ・堅すぎ",
  "Commanding tone": "命令口調",
  "Blunt or blaming": "ぶっきらぼう・非難口調",
  "Missing thanks or apology": "感謝・謝罪の不足",
  Other: "その他",
};

function label(name: string, japanese: boolean) {
  return japanese && japaneseLabels[name] ? name + "（" + japaneseLabels[name] + "）" : name;
}

function MistakeRow({
  aspect,
  kind,
  examples,
  japanese,
}: {
  aspect: string;
  kind: string;
  examples: Mistake[];
  japanese: boolean;
}) {
  const title = label(kind, japanese);
  const content = examples.map(({ before, after, reason }) => before + " → " + after + "\n" + reason);
  const blocks = examples.map(({ before, after, reason }) => {
    const change = "~~" + escapeMarkdown(before) + "~~ → **" + escapeMarkdown(after) + "**";
    return change + "\n\n" + escapeMarkdown(reason);
  });
  return (
    <List.Item
      id={aspect + "/" + kind}
      title={title}
      keywords={[label(aspect, japanese), ...content]}
      accessories={[{ tag: String(examples.length) }]}
      detail={<List.Item.Detail markdown={detailMarkdown(title, blocks.join("\n\n---\n\n"))} />}
      actions={
        <ActionPanel>
          <Action.CopyToClipboard title="Copy Examples" content={content.join("\n\n")} />
          <DeleteActions
            collection={mistakes}
            title="Delete This Type"
            allTitle="Delete All Mistakes"
            matches={(row) => row.aspect === aspect && row.kind === kind}
            message={"Delete all " + aspect + " examples for “" + kind + "” across all dates?"}
          />
        </ActionPanel>
      }
    />
  );
}

export default function Mistakes() {
  const { records, isLoading } = useRecords(mistakes);
  const [period, setPeriod] = useState("30");
  const [japanese, setJapanese] = useState(false);
  useEffect(() => {
    void getLanguages().then(({ mine }) => setJapanese(mine === "ja"));
  }, []);
  const cutoff = period === "all" ? 0 : Date.now() - Number(period) * 24 * 60 * 60 * 1000;
  const groups = groupMistakes(records, cutoff);
  return (
    <List
      isLoading={isLoading}
      isShowingDetail={groups.length > 0}
      searchBarPlaceholder="Search corrections or reasons…"
      searchBarAccessory={
        <List.Dropdown tooltip="Time period" defaultValue="30" onChange={setPeriod}>
          <List.Dropdown.Item title="Last 30 Days" value="30" />
          <List.Dropdown.Item title="Last 90 Days" value="90" />
          <List.Dropdown.Item title="All Time" value="all" />
        </List.Dropdown>
      }
    >
      {!isLoading && !groups.length && (
        <List.EmptyView
          icon={Icon.CheckList}
          title={records.length ? "No Corrections in This Period" : "No Corrections Yet"}
          description={
            records.length
              ? "Choose a longer time period to review earlier examples."
              : "Run Proofread Selection on a foreign text to see your corrections here."
          }
        />
      )}
      {groups.map(({ aspect, kinds }) => (
        <List.Section key={aspect} title={label(aspect, japanese)}>
          {kinds.map(({ kind, examples }) => (
            <MistakeRow key={kind} aspect={aspect} kind={kind} examples={examples} japanese={japanese} />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
