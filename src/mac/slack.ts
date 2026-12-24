// The selection script also uses this pattern to protect a copied Slack link from ⌘C.
export const slackLinkPattern = new RegExp(
  String.raw`^https://[a-z0-9][a-z0-9-]*\.slack\.com/archives/([a-z0-9]+)/p(\d{10})(\d{6})` +
    String.raw`(?:\?thread_ts=(\d{10}\.\d{6})(?:&cid=[a-z0-9]+)?)?$`,
  "i",
);

export function parseSlackLink(text: string) {
  const url = text.trim();
  const match = slackLinkPattern.exec(url);
  if (!match) return undefined;
  const [, channel, seconds, fraction, parent] = match;
  return { channel, ts: parent ?? `${seconds}.${fraction}`, url };
}
