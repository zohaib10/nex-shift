// Copied from web/src/features/assistant/utils/markdown.ts — keep them in step.
/**
 * The little markdown the assistant writes (paragraphs, bullet and numbered
 * lists, **bold**, *italic*, `code`), parsed into blocks for <Markdown>,
 * which renders them as React elements: never HTML, so nothing in a reply
 * can inject markup.
 */
export type Block =
  | { kind: "p"; lines: string[] }
  | { kind: "ul" | "ol"; items: string[] };

export type Span = { kind: "text" | "bold" | "italic" | "code"; text: string };

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (bullet || numbered) {
      const kind = bullet ? "ul" : "ol";
      const item = (bullet ?? numbered)![1];
      if (last?.kind === kind) last.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (!line.trim()) {
      blocks.push({ kind: "p", lines: [] });
    } else if (last?.kind === "p") {
      last.lines.push(line.replace(/^#+\s*/, ""));
    } else {
      blocks.push({ kind: "p", lines: [line.replace(/^#+\s*/, "")] });
    }
  }
  return blocks.filter((b) => (b.kind === "p" ? b.lines.length > 0 : b.items.length > 0));
}

export function parseSpans(text: string): Span[] {
  const spans: Span[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) spans.push({ kind: "text", text: text.slice(last, m.index) });
    const t = m[0];
    if (t.startsWith("**")) spans.push({ kind: "bold", text: t.slice(2, -2) });
    else if (t.startsWith("`")) spans.push({ kind: "code", text: t.slice(1, -1) });
    else spans.push({ kind: "italic", text: t.slice(1, -1) });
    last = m.index! + t.length;
  }
  if (last < text.length) spans.push({ kind: "text", text: text.slice(last) });
  return spans;
}

/** Plain text for reading aloud: no markdown symbols. */
export function speakable(text: string): string {
  return parseBlocks(text)
    .map((b) => (b.kind === "p" ? b.lines.join(" ") : b.items.join(". ")))
    .join(". ")
    .replace(/\*\*|`|\*|_/g, "")
    .trim();
}
