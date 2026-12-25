import {
  Action,
  ActionPanel,
  Clipboard,
  closeMainWindow,
  Detail,
  Icon,
  Keyboard,
  LaunchType,
  launchCommand,
  openExtensionPreferences,
  showHUD,
  showToast,
  Toast,
} from "@raycast/api";
import { detailMarkdown } from "./answer-view";
import { findTool, version } from "./ai/discovery";
import { AppError, classifyError as identify, type ErrorKind } from "./ai/failures";
import { loginCommand } from "./ai/paths";
import { escapeMarkdown } from "./answer";
import type { Tool } from "./types";

export { AppError, type ErrorKind };

export const privacy = {
  accessibility: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
  automation: "x-apple.systempreferences:com.apple.preference.security?Privacy_Automation",
  screen: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
};

export const toolNames = { claude: "Claude Code", codex: "Codex", agy: "Antigravity" };
export function slackHelp(tool?: Tool) {
  if (tool === "agy")
    return "Configure a Slack MCP server named slack in Antigravity with slack_read_thread. Check agy mcp list and your access to the thread.";
  if (tool === "codex")
    return "Connect Slack in Codex or configure the Slack MCP server named slack and run ‘codex mcp login slack’. Check that you can open the message in Slack.";
  if (!tool) return "Connect Slack in the selected AI tool, then run Just Select Setup.";
  return (
    "Connect Slack in the connector settings at claude.ai. Run " +
    "‘claude mcp list’ in Terminal and check that Slack says Connected. Make sure you can open the link in Slack."
  );
}

export function classifyError(error: unknown) {
  return identify(error);
}

async function copyLoginCommand(tool: Tool) {
  const bin = await findTool(tool);
  await Clipboard.copy(loginCommand(tool, bin?.path));
  await showToast({ style: Toast.Style.Success, title: "Copied sign-in command" });
}

function describe(error: AppError) {
  const name = error.tool ? toolNames[error.tool] : "your AI tool";
  const messages: Record<ErrorKind, [string, string]> = {
    missing: [
      "AI tool not found",
      "Install Claude Code, Codex or Antigravity CLI and sign in. If installed, check the selected tool and path in Settings.",
    ],
    login: [
      "Sign in to continue",
      "Run the sign-in command for " + name + " in Terminal. After signing in, try again.",
    ],
    limit: [
      "Usage limit reached",
      "Your plan may have reached its limit. Wait for a reset or switch to another installed tool in Settings.",
    ],
    accessibility: [
      "Allow Accessibility for Raycast",
      "In System Settings, open Privacy & Security → Accessibility. Enable Raycast, then try your hotkey again.",
    ],
    automation: [
      "Allow System Events for Raycast",
      "In Privacy & Security → Automation, enable System Events under Raycast, then try your hotkey again.",
    ],
    empty: [
      "Nothing selected",
      "Keep text selected while pressing your hotkey, or copy the text and run Translate Clipboard.",
    ],
    slackAuth: [
      "Sign in to Slack again",
      "Sign in again to the Slack connector in Claude’s connector settings, then retry.",
    ],
    slackPending: ["Slack took too long to connect", "Wait a moment, then try again."],
    slack: ["Could not read Slack with " + name, slackHelp(error.tool)],
    timeout: ["Request timed out", "The AI tool did not respond in time. Check your connection and try again."],
    outdated: [
      "Update your AI tool",
      "This version of " + name + " does not recognize an option. Update it and run Just Select Setup again.",
    ],
    other: ["Request failed", "Try again or open Just Select Setup to check your configuration."],
  };
  return messages[error.kind];
}

export function errorMarkdown(error: unknown) {
  const failure = classifyError(error);
  const [title, help] = describe(failure);
  return detailMarkdown(title, help, escapeMarkdown(failure.message));
}

function openSetup() {
  return launchCommand({ name: "setup", type: LaunchType.UserInitiated });
}

export async function noViewError(error: unknown) {
  const failure = classifyError(error);
  if (failure.kind === "missing" || failure.kind === "login") return openSetup();
  const [title] = describe(failure);
  if (failure.kind === "automation" || failure.kind === "accessibility") {
    return showHUD(title + ", then try again.");
  }
  if (failure.kind === "empty") return showHUD("Select text or copy it, then try again.");
  return showHUD(failure.kind === "other" && failure.message ? failure.message.slice(0, 110) : title);
}

async function copyError(failure: AppError) {
  const bin = failure.tool && (await findTool(failure.tool));
  const name = failure.tool ? toolNames[failure.tool] : "None";
  const tool = bin ? name + " (" + (await version(bin)) + ")" : name;
  const detail = failure.report || describe(failure)[0];
  await Clipboard.copy(["Kind: " + failure.kind, "Tool: " + tool, "Message: " + detail].join("\n"));
  await showToast({ style: Toast.Style.Success, title: "Copied error details" });
}

type ErrorProps = { error: unknown; retry: () => void };

export function ErrorActions({ error, retry }: ErrorProps) {
  const failure = classifyError(error);
  const { kind, tool } = failure;
  const setup = <Action title="Open Setup" icon={Icon.Hammer} onAction={openSetup} />;
  const retryAction = (
    <Action title="Try Again" icon={Icon.ArrowClockwise} shortcut={Keyboard.Shortcut.Common.Refresh} onAction={retry} />
  );
  const details = <Action title="Copy Error Details" icon={Icon.Clipboard} onAction={() => copyError(failure)} />;

  let primary;
  if (kind === "accessibility" || kind === "automation") {
    primary = <Action.Open title="Open System Settings" icon={Icon.Gear} target={privacy[kind]} />;
  } else if (kind === "login" && tool) {
    primary = <Action title="Copy Sign-In Command" icon={Icon.Clipboard} onAction={() => copyLoginCommand(tool)} />;
  } else if (kind === "limit") {
    primary = <Action title="Open Extension Settings" icon={Icon.Gear} onAction={openExtensionPreferences} />;
  } else if (kind === "slackAuth") {
    primary = <Action.OpenInBrowser title="Open Claude Connectors" url="https://claude.ai/settings/connectors" />;
  } else if (kind === "other" || kind === "timeout" || kind === "slackPending") {
    primary = retryAction;
  } else if (kind === "empty") {
    return (
      <>
        <Action title="Dismiss" icon={Icon.XMarkCircle} onAction={() => closeMainWindow()} />
        {setup}
        {details}
        {retryAction}
      </>
    );
  }

  return (
    <>
      {primary}
      {setup}
      {details}
      {primary !== retryAction && retryAction}
    </>
  );
}

export function ErrorView({ notice, ...props }: ErrorProps & { notice?: string }) {
  return (
    <Detail
      markdown={[notice, errorMarkdown(props.error)].filter(Boolean).join("\n\n")}
      actions={
        <ActionPanel>
          <ErrorActions {...props} />
        </ActionPanel>
      }
    />
  );
}
