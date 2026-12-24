import {
  Action,
  ActionPanel,
  closeMainWindow,
  Icon,
  launchCommand,
  LaunchType,
  List,
  openExtensionPreferences,
  showToast,
  Toast,
} from "@raycast/api";
import { detailMarkdown } from "./answer-view";
import { forgetCopyApps } from "./mac/selection";

interface Feature {
  name: string;
  title: string;
  icon: Icon;
  summary: string;
  how: string;
  hotkey?: string;
  slack?: boolean;
}

const sections: { title: string; features: Feature[] }[] = [
  {
    title: "Work on selected text",
    features: [
      {
        name: "translate",
        title: "Translate Selection",
        icon: Icon.Globe,
        summary: "Translate into your language, or into your second language when you select text in your own.",
        how: "Select text in another app and run this command. Use ⌘L to choose a target or ⌘T to change the tone.",
        hotkey: "⌃⌥T",
        slack: true,
      },
      {
        name: "proofread",
        title: "Proofread Selection",
        icon: Icon.CheckList,
        summary: "See the corrected text alongside your original. Each change comes with a reason in your language.",
        how:
          "Select a draft. For a second language, check grammar, naturalness and politeness. " +
          "Use ⌘J to ask about a correction.",
        hotkey: "⌃⌥P",
      },
      {
        name: "rephrase",
        title: "Rephrase Selection",
        icon: Icon.Pencil,
        summary: "Rewrite a sentence in the same language and keep its meaning.",
        how: "Select a draft. Pick a tone with ⌘T. For short drafts, use ⌘1 or ⌘2 to copy an alternative.",
        hotkey: "⌃⌥R",
      },
      {
        name: "explain",
        title: "Explain Selection",
        icon: Icon.LightBulb,
        summary: "Get the main idea, key expressions and cultural context in your own language.",
        how: "Select a passage. Press ⌘J for follow-up questions or ⌘⇧P to hear the foreign text.",
        hotkey: "⌃⌥E",
      },
      {
        name: "add-word",
        title: "Add Selected Word to Vocabulary",
        icon: Icon.Bookmark,
        summary: "Save a dictionary entry, meaning and example without opening a result window.",
        how:
          "Select a word or phrase up to 60 characters on one line. " +
          "For words in your own language, the entry uses your second language.",
        hotkey: "⌃⌥W",
      },
    ],
  },
  {
    title: "Text you cannot select",
    features: [
      {
        name: "screenshot",
        title: "Translate Screenshot",
        icon: Icon.Camera,
        summary: "Read text from a region of your screen with macOS Vision, then translate it.",
        how:
          "Drag across the text or press Esc to cancel. Grant Raycast Screen Recording access and try again " +
          "if prompted. Screenshots are kept with saved history.",
        hotkey: "⌃⌥S",
      },
      {
        name: "result",
        title: "Translate Clipboard",
        icon: Icon.Clipboard,
        summary: "Translate text you have already copied.",
        how: "Copy the passage and run this command. Press ⌘M in the result to proofread, rephrase or explain it.",
        slack: true,
      },
    ],
  },
  {
    title: "Look back",
    features: [
      {
        name: "history",
        title: "Just Select History",
        icon: Icon.Clock,
        summary: "Search your 200 most recent results.",
        how: "Select a result to paste or copy it. Use ⌘J to resume a conversation or ⌘O to see a saved screenshot.",
      },
      {
        name: "vocab",
        title: "Just Select Vocabulary",
        icon: Icon.Book,
        summary: "Review words, meanings, examples and lookup counts.",
        how: "Save suggestions from a result with ⌘⇧1–3. Here, choose a word and use ⌘⇧E to hear its example.",
      },
      {
        name: "mistakes",
        title: "Just Select Mistakes",
        icon: Icon.ExclamationMark,
        summary: "See patterns in corrections to your writing in a foreign language.",
        how: "Choose a time period. Select a correction type to see examples and reasons.",
      },
    ],
  },
  {
    title: "Get started",
    features: [
      {
        name: "setup",
        title: "Just Select Setup",
        icon: Icon.WrenchScrewdriver,
        summary: "Check your AI tool, sign-in, permissions, languages and optional Slack connection.",
        how: "Setup sends a short test request. Choose a red item, press ↵ to take action, then press ⌘R to recheck.",
      },
    ],
  },
];

function guide(feature: Feature) {
  const lines = ["#### How to use it", feature.how];
  if (feature.hotkey) lines.push(`**Suggested hotkey**  ${feature.hotkey} · Assign in Raycast Settings → Extensions.`);
  if (feature.slack) {
    lines.push(
      "#### Translate a Slack thread",
      "Connect Slack in claude.ai and check that `claude mcp list` reports it as Connected. " +
        "Reading requires Claude Code even when Codex translates.",
      "In Slack, copy a message link. Without selecting text, run Translate Selection with clipboard fallback " +
        "enabled, or run Translate Clipboard directly.",
    );
  }
  return detailMarkdown(feature.title, feature.summary, ...lines);
}

async function launch(feature: Feature) {
  if (["translate", "proofread", "rephrase", "explain", "add-word", "screenshot"].includes(feature.name)) {
    await closeMainWindow();
  }
  await launchCommand({ name: feature.name, type: LaunchType.UserInitiated });
}

async function forgetApps() {
  await forgetCopyApps();
  await showToast({ style: Toast.Style.Success, title: "All apps will try Accessibility first" });
}

export default function Features() {
  return (
    <List isShowingDetail searchBarPlaceholder="Find a feature…">
      {sections.map((section) => (
        <List.Section key={section.title} title={section.title}>
          {section.features.map((feature) => (
            <List.Item
              key={feature.name}
              title={feature.title}
              icon={feature.icon}
              keywords={feature.slack ? ["Slack", "thread"] : []}
              detail={<List.Item.Detail markdown={guide(feature)} />}
              actions={
                <ActionPanel>
                  <Action title={`Run ${feature.title}`} icon={feature.icon} onAction={() => launch(feature)} />
                  <Action
                    title="Open Extension Settings"
                    icon={Icon.Gear}
                    shortcut={{ modifiers: ["cmd", "shift"], key: "," }}
                    onAction={openExtensionPreferences}
                  />
                  {feature.name !== "setup" && (
                    <Action
                      title="Open Setup"
                      icon={Icon.WrenchScrewdriver}
                      onAction={() => launchCommand({ name: "setup", type: LaunchType.UserInitiated })}
                    />
                  )}
                  <Action title="Forget Apps Read with ⌘C" icon={Icon.Eraser} onAction={forgetApps} />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
