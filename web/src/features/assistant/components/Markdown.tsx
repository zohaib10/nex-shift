import { parseBlocks, parseSpans } from "../utils/markdown";

/** The assistant's reply as React elements (no HTML): paragraphs, lists, bold, italic, code. */
export function Markdown({ text }: { text: string }) {
  const inline = (line: string) =>
    parseSpans(line).map((s, i) =>
      s.kind === "bold" ? (
        <strong key={i} className="font-semibold text-tx">{s.text}</strong>
      ) : s.kind === "italic" ? (
        <em key={i}>{s.text}</em>
      ) : s.kind === "code" ? (
        <code key={i} className="rounded bg-surf px-1 py-[1px] text-[0.78rem]">{s.text}</code>
      ) : (
        <span key={i}>{s.text}</span>
      ),
    );
  return (
    <div className="space-y-1.5">
      {parseBlocks(text).map((b, i) =>
        b.kind === "p" ? (
          <p key={i}>
            {b.lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </span>
            ))}
          </p>
        ) : b.kind === "ul" ? (
          <ul key={i} className="list-disc pl-4 space-y-0.5">
            {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
          </ul>
        ) : (
          <ol key={i} className="list-decimal pl-4 space-y-0.5">
            {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
          </ol>
        ),
      )}
    </div>
  );
}
