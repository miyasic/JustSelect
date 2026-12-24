import { environment } from "@raycast/api";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { getLanguages, LANGUAGES } from "../languages";
import { jxa } from "./jxa";
import { joinLines, type TextLine } from "./lines";

const run = promisify(execFile);
const directory = join(environment.supportPath, "screenshots");

const vision = String.raw`
ObjC.import("Vision");
ObjC.import("Foundation");

function run(args) {
  const request = $.VNRecognizeTextRequest.alloc.init;
  request.recognitionLevel = $.VNRequestTextRecognitionLevelAccurate;
  request.usesLanguageCorrection = true;
  if (request.respondsToSelector($.NSSelectorFromString("setAutomaticallyDetectsLanguage:"))) {
    request.automaticallyDetectsLanguage = true;
  }
  request.recognitionLanguages = args.slice(1);

  const file = $.NSURL.fileURLWithPath(args[0]);
  const handler = $.VNImageRequestHandler.alloc.initWithURLOptions(file, $.NSDictionary.alloc.init);
  const error = Ref();
  // JXA can bridge a JavaScript array's VNRequest element as an NSDictionary.
  const requests = $.NSArray.arrayWithObject(request);
  if (!handler.performRequestsError(requests, error)) {
    throw Error(ObjC.unwrap(error[0].localizedDescription));
  }

  const lines = [];
  const observations = request.results;
  for (let i = 0; i < observations.count; i++) {
    const observation = observations.objectAtIndex(i);
    const matches = observation.topCandidates(1);
    if (Number(matches.count) === 0) continue;
    const box = observation.boundingBox;
    lines.push({
      text: ObjC.unwrap(matches.firstObject.string),
      y: box.origin.y,
      height: box.size.height
    });
  }
  return JSON.stringify(lines);
}
`;

export async function captureText(saveHistory: boolean) {
  if (saveHistory) await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = join(saveHistory ? directory : tmpdir(), `just-select-${randomUUID()}.png`);
  let retain = false;
  try {
    try {
      await run("/usr/sbin/screencapture", ["-i", "-x", file]);
    } catch (error) {
      // Escape may result in a nonzero exit code, but never produces a file.
      const { code } = error as { code?: number | string };
      if (existsSync(file) || typeof code !== "number") throw error;
    }
    if (!existsSync(file)) return undefined;

    const { mine, other } = await getLanguages();
    const languages = new Set([LANGUAGES[other].ocr, LANGUAGES[mine].ocr, LANGUAGES.en.ocr]);
    const lines = await jxa<TextLine[]>(vision, [file, ...languages], 90000);
    const text = joinLines(lines);
    retain = saveHistory && !!text;
    return { text, screenshot: retain ? file : undefined };
  } finally {
    if (!retain) await rm(file, { force: true });
  }
}

export async function cleanupScreenshots(referenced: string[]): Promise<void> {
  const keep = new Set(referenced);
  const cutoff = Date.now() - 60 * 60 * 1000;
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isFile() || !/^just-select-[0-9a-f-]{36}\.png$/.test(entry.name)) continue;
    const file = join(directory, entry.name);
    if (keep.has(file)) continue;
    // A translation may still be running, without a saved history entry.
    const info = await stat(file).catch(() => undefined);
    if (info && Math.max(info.birthtimeMs, info.mtimeMs) < cutoff) {
      await rm(file, { force: true }).catch(() => undefined);
    }
  }
}
