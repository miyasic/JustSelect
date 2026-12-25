import type { Tool } from "../types";

export type ErrorKind =
  | "missing"
  | "login"
  | "limit"
  | "accessibility"
  | "automation"
  | "empty"
  | "slack"
  | "slackAuth"
  | "slackPending"
  | "timeout"
  | "outdated"
  | "other";

export class AppError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message = "",
    readonly tool?: Tool,
    readonly report = message,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function classifyError(error: unknown, tool?: Tool): AppError {
  if (error instanceof AppError) return error;
  const message = (error instanceof Error ? error.message : String(error ?? "")).trim();
  function failure(kind: ErrorKind) {
    return new AppError(kind, message, tool);
  }
  if (/-1743\b|not (?:authorized|permitted) to send apple events/i.test(message)) return failure("automation");
  if (/-25211\b|-1719\b|\b1002\b|assistive access|not allowed to send keystrokes|accessibility access/i.test(message)) {
    return failure("accessibility");
  }
  if (
    /unknown (?:argument|option|flag)|unrecognized (?:argument|option|flag)|unexpected argument|no such option/i.test(
      message,
    )
  ) {
    return failure("outdated");
  }
  if (
    /rate[_ -]?limit|usage[_ -]?limit|quota|too many requests|\b429\b|out of credits/i.test(message) ||
    /limit (?:reached|exceeded)|hit your .*limit/i.test(message)
  ) {
    return failure("limit");
  }
  if (
    /not (?:logged|signed) in|\blog[ -]?in\b|\bsign[ -]?in\b|unauthori[sz]ed|\b401\b|authenticat/i.test(message) ||
    /(?:invalid|missing) api key|(?:expired|refresh) token|token (?:has )?expired/i.test(message)
  ) {
    return failure("login");
  }
  if (/\bENOENT\b|command not found/i.test(message)) return failure("missing");
  if (/timed? ?out|\btimeout\b/i.test(message)) return failure("timeout");
  return failure("other");
}

// A CLI may quote part of stdin in an error. Don't include that input in copied diagnostics.
export function reportMessage(message: string, prompt: string) {
  const values = new Set<string>();
  for (const line of prompt.split(/\r?\n/)) {
    const value = line.replace(/<\/?[\w-]+>/g, "").trim();
    if (!value) continue;
    values.add(value);
    values.add(value.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&"));
  }
  // A placeholder must not itself match short, repeated input lines.
  let safe = message;
  for (const value of [...values].sort((a, b) => b.length - a.length)) {
    safe = safe.replaceAll(value, "\0");
  }
  return safe.replaceAll("\0", "[redacted]");
}
