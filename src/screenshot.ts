import { closeMainWindow, environment, launchCommand, LaunchType, showHUD } from "@raycast/api";
import { classifyError, noViewError } from "./errors";
import { captureText } from "./mac/screenshot";
import { getSettings } from "./preferences";
import type { ResultContext } from "./types";

export default async function command() {
  let stage = "close window";
  try {
    await closeMainWindow();
    stage = "capture and recognize";
    const capture = await captureText(getSettings().saveHistory);
    if (!capture) return;
    if (!capture.text) {
      if (environment.isDevelopment) console.warn("[screenshot] Vision found no text");
      await showHUD("No text found. Check Raycast’s Screen Recording permission in Just Select Setup.");
      return;
    }
    const context: ResultContext = { mode: "translate", source: "Screenshot", ...capture };
    stage = "launch result";
    await launchCommand({ name: "result", type: LaunchType.UserInitiated, context });
  } catch (error) {
    if (environment.isDevelopment) {
      // Never log launch context, recognized text, or the screenshot path.
      const { kind, message } = classifyError(error);
      const code = message.match(/\((-?\d+)\)\s*$/)?.[1];
      const selector = message.match(/[-+]\[[\w.]+ [\w:]+\]/)?.[0];
      const diagnostic = [kind, code, selector].filter(Boolean).join(" ");
      console.error(`[screenshot] ${stage} failed: ${diagnostic}`);
    }
    await noViewError(error);
  }
}
