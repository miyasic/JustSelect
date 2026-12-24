export type TextLine = {
  text: string;
  y: number;
  height: number;
};

const cjk = /[\p{Script_Extensions=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}]/u;

function separator(previous: TextLine, current: TextLine): string {
  // Vision reports normalized coordinates with the origin at the lower left.
  const gap = previous.y - (current.y + current.height);
  const height = Math.max(previous.height, current.height);
  const similar = Math.min(previous.height, current.height) >= height * 0.7;
  if (!similar || gap < -0.25 * height || gap > 0.75 * height) return "\n\n";
  const last = Array.from(previous.text).at(-1) ?? "";
  const first = Array.from(current.text)[0] ?? "";
  return cjk.test(last) && cjk.test(first) ? "" : " ";
}

export function joinLines(lines: TextLine[]): string {
  let text = "";
  let previous: TextLine | undefined;
  for (const line of lines) {
    const current = { ...line, text: line.text.trim() };
    if (!current.text) continue;
    if (previous) text += separator(previous, current);
    text += current.text;
    previous = current;
  }
  return text;
}
