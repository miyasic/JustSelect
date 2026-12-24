import { Action, Icon, showToast, Toast } from "@raycast/api";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { detectLanguage, getLanguages, LANGUAGES } from "../languages";
import { chooseVoice } from "./voices";

const say = "/usr/bin/say";
let speaker: ChildProcess | undefined;
let generation = 0;

export function stopReading() {
  generation++;
  speaker?.kill("SIGTERM");
  speaker = undefined;
}

export async function speak(text: string, slow = false): Promise<void> {
  stopReading();
  const request = generation;
  const excerpt = Array.from(text).slice(0, 3000).join("");
  if (!excerpt.trim()) return;

  const failed = () => {
    if (request === generation) {
      stopReading();
      void showToast({ style: Toast.Style.Failure, title: "Could not read this text aloud" });
    }
  };

  try {
    const [pair, { stdout }] = await Promise.all([
      getLanguages(),
      promisify(execFile)(say, ["-v", "?"], { timeout: 5000 }),
    ]);
    if (request !== generation) return;
    const language = detectLanguage(excerpt, pair);
    const voice = chooseVoice(stdout, language);
    if (!voice) {
      await showToast({
        style: Toast.Style.Failure,
        title: `No ${LANGUAGES[language].english} voice found`,
        message: "Add a voice in System Settings → Accessibility → Read & Speak.",
      });
      return;
    }

    const args = ["-v", voice];
    if (slow) args.push("-r", "130");
    const child = spawn(say, args, { stdio: ["pipe", "ignore", "ignore"] });
    speaker = child;
    child.once("error", failed);
    child.once("close", (code) => {
      if (child === speaker) speaker = undefined;
      if (code) failed();
    });
    child.stdin.on("error", failed);
    child.stdin.end(excerpt);
  } catch {
    failed();
  }
}

export function SpeechActions({ text, example }: { text: string; example?: string }) {
  return (
    <>
      <Action
        title="Read Aloud"
        icon={Icon.SpeakerHigh}
        shortcut={{ modifiers: ["cmd", "shift"], key: "p" }}
        onAction={() => speak(text)}
      />
      <Action
        title="Read Aloud Slowly"
        icon={Icon.SpeakerLow}
        shortcut={{ modifiers: ["cmd", "opt"], key: "p" }}
        onAction={() => speak(text, true)}
      />
      {example && (
        <Action
          title="Read Example Aloud"
          icon={Icon.SpeechBubble}
          shortcut={{ modifiers: ["cmd", "shift"], key: "e" }}
          onAction={() => speak(example)}
        />
      )}
      <Action title="Stop Reading" icon={Icon.Stop} onAction={stopReading} />
    </>
  );
}
