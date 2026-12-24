import { Clipboard, LocalStorage, closeMainWindow, launchCommand, LaunchType } from "@raycast/api";
import { AppError, classifyError, noViewError } from "../errors";
import { getSettings } from "../preferences";
import type { Mode, ResultContext } from "../types";
import { jxa } from "./jxa";
import { selectionScript } from "./selection-script";
import { slackLinkPattern } from "./slack";

const cacheKey = "selection.copy-apps";

type ReadResult = {
  app: string;
  selected?: string;
  copied?: string;
  issue?: string;
  errors: string[];
};

function permissionError(errors: string[]) {
  return errors.map(classifyError).find((error) => error.kind === "accessibility" || error.kind === "automation");
}

export async function probeSelection(): Promise<void> {
  const { errors } = await jxa<ReadResult>(selectionScript, ["probe", "{}"], 10000);
  const error = permissionError(errors);
  if (error) throw error;
}

export async function forgetCopyApps(): Promise<void> {
  await LocalStorage.removeItem(cacheKey);
}

export async function readSelection(): Promise<{ text: string; fallback: boolean }> {
  const saved = (await LocalStorage.getItem<string>(cacheKey)) ?? "{}";
  const cache: Record<string, number> = JSON.parse(saved);
  const { app, selected, copied, errors, issue } = await jxa<ReadResult>(
    selectionScript,
    ["read", saved, slackLinkPattern.source],
    15000,
  );
  if (app && cache[app] !== undefined && selected) {
    delete cache[app];
    await LocalStorage.setItem(cacheKey, JSON.stringify(cache));
  } else if (app && (cache[app] !== undefined || copied?.trim())) {
    cache[app] = ((cache[app] ?? 0) + 1) % 20;
    await LocalStorage.setItem(cacheKey, JSON.stringify(cache));
  }

  if (selected) return { text: selected, fallback: false };
  if (copied?.trim()) return { text: copied, fallback: false };
  if (getSettings().useClipboardFallback) {
    const text = await Clipboard.readText();
    if (text?.trim()) return { text, fallback: true };
  }
  throw permissionError(errors) ?? new AppError("empty", issue);
}

export async function runSelection(mode: Mode) {
  try {
    await closeMainWindow();
    const { text, fallback } = await readSelection();
    const context: ResultContext = { mode, text, source: fallback ? "Clipboard" : "Selection", fallback };
    await launchCommand({ name: "result", type: LaunchType.UserInitiated, context });
  } catch (error) {
    const { kind, message } = classifyError(error);
    if (kind === "accessibility" || kind === "automation" || kind === "empty") {
      await launchCommand({
        name: "result",
        type: LaunchType.UserInitiated,
        context: { failure: kind, message, mode },
      });
    } else {
      await noViewError(error);
    }
  }
}
