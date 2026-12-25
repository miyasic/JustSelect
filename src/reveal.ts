// Plan display-only updates. Keep the full response available to actions and storage.
export function revealFrames(raw: string, previous = ""): string[] {
  if (raw === previous) return [];
  const start = raw.startsWith(previous) ? previous.length : 0;
  const separator = /^[ \t]*===[ \t]*\r?$/m.exec(raw);
  const end = separator?.index ?? raw.length;
  const frames: string[] = [];
  if (end > start) {
    const body = raw.slice(start, end).trimEnd();
    // Bound work for long documents and never split a composed character.
    if (body.length <= 3000) {
      const segments = Array.from(new Intl.Segmenter().segment(body), ({ index }) => index);
      const step = Math.max(2, Math.ceil(segments.length / 12));
      for (let i = step; i < segments.length; i += step) {
        frames.push(raw.slice(0, start + segments[i]));
      }
    }
    if (separator && body) frames.push(raw.slice(0, end).trimEnd());
  }
  // Reveal complete rows together with their descriptions, never the protocol marker.
  if (separator) {
    const rows = Array.from(raw.matchAll(/^[ \t]*[-・*+>] /gm), (m) => m.index).filter((i) => i > end && i > start);
    for (let i = 1; i < rows.length && i < 6; i++) frames.push(raw.slice(0, rows[i]).trimEnd());
  }
  frames.push(raw);
  return frames;
}
