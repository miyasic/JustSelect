import {
  Action,
  ActionPanel,
  Color,
  Icon,
  Keyboard,
  LaunchType,
  List,
  launchCommand,
  openExtensionPreferences,
} from "@raycast/api";
import { detailMarkdown } from "./answer-view";
import { useEffect, useState } from "react";
import { runAI } from "./ai";
import { findTool, slackConnected, version, type Executable } from "./ai/discovery";
import { escapeMarkdown } from "./answer";
import { loginCommand } from "./ai/paths";
import { classifyError, errorMarkdown, privacy, slackHelp, toolNames } from "./errors";
import { getLanguages, LANGUAGES } from "./languages";
import { probeSelection } from "./mac/selection";
import { getSettings } from "./preferences";
import { toolsByPriority, type Tool } from "./types";

const checks = {
  tool: "AI Tool",
  auth: "Sign-in",
  selection: "Read Selected Text",
  screen: "Screen Recording",
  slack: "Slack",
  languages: "Languages",
  keys: "Hotkeys",
};
type Id = keyof typeof checks;
type Check = {
  status: "ready" | "required" | "optional" | "guide" | "waiting";
  result: string;
  steps: string;
  slackTool?: Tool;
  install?: Tool[];
  signIn?: string;
  permission?: keyof typeof privacy;
};

const icons = {
  ready: { source: Icon.CheckCircle, tintColor: Color.Green },
  required: { source: Icon.XMarkCircle, tintColor: Color.Red },
  optional: { source: Icon.MinusCircle, tintColor: Color.SecondaryText },
  guide: Icon.Info,
  waiting: Icon.CircleProgress,
};
const installUrls = {
  agy: "https://antigravity.google/docs/install/?tab=cli",
  claude: "https://code.claude.com/docs/en/setup",
  codex: "https://developers.openai.com/codex/cli/",
};
const ids = Object.keys(checks) as Id[];
const checking: Check = { status: "waiting", result: "Checking…", steps: "" };

async function tools(signal: AbortSignal) {
  const pref = getSettings().aiTool;
  const bins = await Promise.all(toolsByPriority.map((tool) => findTool(tool, signal)));
  const chosen = bins.find((bin) => bin && (pref === "auto" || bin.tool === pref));
  const info = await Promise.all(
    bins.map(async (bin) => {
      if (!bin) return;
      return (
        "**" +
        toolNames[bin.tool] +
        "**  \n" +
        escapeMarkdown(bin.path) +
        "  \n" +
        escapeMarkdown(await version(bin, signal))
      );
    }),
  );
  const missing = toolsByPriority.filter((_, i) => !bins[i]);
  const status = chosen
    ? "Using " + toolNames[chosen.tool] + (pref === "auto" ? " (Automatic)" : "")
    : pref === "auto"
      ? "No AI tool found"
      : toolNames[pref] + " not found";
  const tool: Check = {
    status: chosen ? "ready" : "required",
    result: status,
    steps: [
      ...info.filter(Boolean),
      chosen
        ? "Change AI Tool in Extension Settings to choose which tool runs."
        : "Install one tool and sign in from Terminal. Check the tool and path in Extension Settings.",
    ].join("\n\n"),
    install: chosen ? undefined : missing,
  };
  return { chosen, tool };
}

async function signIn(bin: Executable, signal: AbortSignal): Promise<Check> {
  const start = Date.now();
  const elapsed = () => ((Date.now() - start) / 1000).toFixed(1) + " s";
  const name = toolNames[bin.tool];
  try {
    await runAI(
      {
        system: "Reply with exactly OK. Do not use tools.",
        prompt: "Say OK.",
        tier: "fast",
        signal,
        onText: () => undefined,
      },
      bin,
    );
    return {
      status: "ready",
      result: name + " responded in " + elapsed(),
      steps: "A short request using the Fast model succeeded. This check uses your account’s AI allowance.",
    };
  } catch (error) {
    const failure = classifyError(error);
    const canSignIn = failure.kind === "login" || failure.kind === "other";
    const command = loginCommand(bin.tool, bin.path);
    const instruction = canSignIn
      ? "Open Terminal, run **" + escapeMarkdown(command) + "**, then follow the prompts and press ⌘R here.\n\n"
      : "";
    return {
      status: "required",
      result: name + " request failed after " + elapsed(),
      steps: instruction + errorMarkdown(failure),
      signIn: canSignIn ? command : undefined,
      install: failure.kind === "outdated" ? [bin.tool] : undefined,
    };
  }
}

async function slack(bin: Executable | undefined, signal: AbortSignal): Promise<Check> {
  if (!bin) return { status: "optional", result: "Optional · Select an AI tool", steps: slackHelp() };
  const name = toolNames[bin.tool];
  const connected = await slackConnected(bin, signal).catch(() => {
    signal.throwIfAborted();
    return false;
  });
  if (connected && bin.tool === "agy") {
    return {
      slackTool: bin.tool,
      status: "guide",
      result: "Antigravity · Slack configured",
      steps: "Test thread access by copying a Slack message link and running Translate Clipboard.",
    };
  }
  return {
    slackTool: bin.tool,
    status: connected ? "ready" : "optional",
    result: connected ? name + " · Reader available" : "Optional · Connect Slack in " + name,
    steps: connected
      ? name +
        " can use the Slack reader. Copy a Slack message link, then run Translate Clipboard to check message access."
      : slackHelp(bin.tool),
  };
}

async function selection(): Promise<Check> {
  try {
    await probeSelection();
    return {
      status: "ready",
      result: "System Events allowed",
      steps: "Raycast can ask System Events for selected text. Password fields and some apps may still prevent access.",
      permission: "accessibility",
    };
  } catch (error) {
    const failure = classifyError(error);
    return {
      status: "required",
      result: "Check System Events permissions",
      steps: errorMarkdown(failure),
      permission: failure.kind === "automation" ? "automation" : "accessibility",
    };
  }
}

async function languages(): Promise<Check> {
  const { mine, other } = await getLanguages();
  const automatic = getSettings().myLanguage === "auto";
  return {
    status: "ready",
    result: LANGUAGES[mine].english + " → " + LANGUAGES[other].english,
    steps:
      "Your Language" +
      (automatic ? " (Automatic, from macOS)" : "") +
      " is **" +
      LANGUAGES[mine].english +
      "**. Text in that language is translated into **" +
      LANGUAGES[other].english +
      "**. All other text is translated into **" +
      LANGUAGES[mine].english +
      "**.\n\nChoose Your Language in Extension Settings if macOS uses a different language.",
  };
}

function runChecks(signal: AbortSignal, update: (id: Id, result: Check) => void) {
  function done(id: Id, check: Check) {
    if (!signal.aborted) update(id, check);
  }
  function failed(id: Id, error: unknown) {
    done(id, {
      status: id === "slack" ? "optional" : "required",
      result: "Could not check " + checks[id],
      steps: (id === "slack" ? slackHelp() + "\n\n" : "") + escapeMarkdown(classifyError(error).message),
    });
  }

  tools(signal).then(
    ({ chosen, tool }) => {
      if (signal.aborted) return;
      done("tool", tool);
      if (chosen) {
        const timer = setTimeout(
          () => done("auth", { ...checking, result: "Still waiting… Press ⌘R to try again." }),
          20000,
        );
        signIn(chosen, signal)
          .then((result) => done("auth", result))
          .finally(() => clearTimeout(timer));
      } else {
        done("auth", { ...tool, result: "Install or select an AI tool first" });
      }
      slack(chosen, signal).then(
        (result) => done("slack", result),
        (e) => failed("slack", e),
      );
    },
    (error) => {
      failed("tool", error);
      failed("auth", error);
      failed("slack", error);
    },
  );
  selection().then(
    (result) => done("selection", result),
    (e) => failed("selection", e),
  );
  done("screen", {
    status: "guide",
    result: "Optional · Translate Screenshot",
    steps:
      "Open Privacy & Security → Screen & System Audio Recording. Allow Raycast, then run Translate Screenshot " +
      "again. Without access, the screenshot may only show your wallpaper.",
    permission: "screen",
  });
  languages().then(
    (result) => done("languages", result),
    (e) => failed("languages", e),
  );
  done("keys", {
    status: "guide",
    result: "Assign in Raycast Settings",
    steps: [
      "Under Extensions → Just Select, click the hotkey field for a command and press your preferred keys.",
      "Try **⌃⌥T** for Translate, **⌃⌥P** for Proofread, **⌃⌥R** for Rephrase, **⌃⌥E** for Explain, " +
        "**⌃⌥S** for Screenshot and **⌃⌥W** for Add Word.",
      "Raycast does not share your hotkey assignments with extensions. You can also run commands by name.",
    ].join("\n\n"),
  });
}

function Fix({ id, check }: { id: Id; check: Check }) {
  if (check.install) {
    return (
      <>
        {check.install.map((tool) => (
          <Action.OpenInBrowser
            key={tool}
            title={"Open " + toolNames[tool] + " Installation Guide"}
            url={installUrls[tool]}
          />
        ))}
        <Action title="Open Extension Settings" icon={Icon.Gear} onAction={openExtensionPreferences} />
      </>
    );
  }
  if (check.permission) {
    return <Action.Open title="Open System Settings" icon={Icon.Gear} target={privacy[check.permission]} />;
  }
  if (id === "slack" && check.slackTool === "agy")
    return <Action.CopyToClipboard title="Copy MCP List Command" content="agy mcp list" />;
  if (id === "slack" && check.slackTool === "codex") {
    return (
      <Action.OpenInBrowser
        title="Open Slack MCP Setup Guide"
        url="https://docs.slack.dev/ai/slack-mcp-server/connect-to-harnesses/#codex"
      />
    );
  }
  if (id === "slack" && check.slackTool === "claude") {
    return <Action.OpenInBrowser title="Open Slack Connector Settings" url="https://claude.ai/settings/connectors" />;
  }
  if (check.signIn) {
    return <Action.CopyToClipboard title="Copy Sign-In Command" content={check.signIn} />;
  }
  return <Action title="Open Extension Settings" icon={Icon.Gear} onAction={openExtensionPreferences} />;
}

export default function Setup() {
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<Partial<Record<Id, Check>>>({});
  useEffect(() => {
    const controller = new AbortController();
    runChecks(controller.signal, (id, result) => setResults((current) => ({ ...current, [id]: result })));
    return () => controller.abort();
  }, [attempt]);

  const refresh = (
    <Action
      title="Check Again"
      icon={Icon.ArrowClockwise}
      shortcut={Keyboard.Shortcut.Common.Refresh}
      onAction={() => {
        setResults({});
        setAttempt((previous) => previous + 1);
      }}
    />
  );
  const waiting = ids.some((id) => !results[id] || results[id]?.status === "waiting");
  const ready = !waiting && !ids.some((id) => results[id]?.status === "required");

  return (
    <List isShowingDetail isLoading={waiting} searchBarPlaceholder="Find a setup step…">
      {ready && (
        <List.Item
          icon={icons.ready}
          title="You're all set"
          detail={
            <List.Item.Detail
              markdown={detailMarkdown(
                "You're all set",
                "Select text in another app and run **Translate Selection** in Raycast. " +
                  "Press Return here to explore all commands.",
              )}
            />
          }
          actions={
            <ActionPanel>
              <Action
                title="Open Features"
                icon={Icon.List}
                onAction={() => launchCommand({ name: "features", type: LaunchType.UserInitiated })}
              />
              {refresh}
            </ActionPanel>
          }
        />
      )}
      {ids.map((id) => {
        const check = results[id] ?? checking;
        return (
          <List.Item
            key={id}
            id={id}
            title={checks[id]}
            subtitle={check.result}
            icon={icons[check.status]}
            detail={
              <List.Item.Detail markdown={detailMarkdown(checks[id], escapeMarkdown(check.result), check.steps)} />
            }
            actions={
              <ActionPanel>
                {check.status !== "waiting" && <Fix id={id} check={check} />}
                {refresh}
              </ActionPanel>
            }
          />
        );
      })}
    </List>
  );
}
