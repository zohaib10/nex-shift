// Copied from web/src/features/assistant/utils/spoken.ts — keep them in step.
/**
 * Nia's reply prepared for speech: no markdown symbols, links or code, lists
 * read as sentences, dates and time ranges said the way people say them,
 * split into short segments (long utterances get cut off or stall in some
 * engines). The chat keeps showing the formatted reply; only speech uses this.
 */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Longest segment handed to the speech engine at once. */
const SEGMENT_MAX = 220;

function sayDate(_: string, y: string, m: string, d: string) {
  const month = MONTHS[Number(m) - 1];
  return month ? `${month} ${Number(d)}, ${y}` : `${y}-${m}-${d}`;
}

/** One line of text, cleaned for speech. */
function cleanLine(line: string): string {
  return (
    line
      // Links: keep the label, drop the address; bare URLs aren't read at all.
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/https?:\/\/\S+/g, "the link")
      // Inline code, emphasis, headings, quotes.
      .replace(/`([^`]*)`/g, "$1")
      .replace(/(\*\*|__)(.*?)\1/g, "$2")
      .replace(/(\*|_)(\S(?:.*?\S)?)\1/g, "$2")
      .replace(/^#{1,6}\s*/, "")
      .replace(/^>\s*/, "")
      // Dates, ranges and symbols people don't say.
      .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, sayDate)
      // "9:00 AM – 5:00 PM" and "9 - 5"; a bare hyphen (555-0101) stays.
      .replace(/(\d)(?:\s*[–—]\s*| - )(\d)/g, "$1 to $2")
      .replace(/(M|m)\s*[–—]\s*(\d)/g, "$1 to $2")
      .replace(/\s+[–—]\s+/g, ", ")
      .replace(/\s*&\s*/g, " and ")
      .replace(/(\d)\s*%/g, "$1 percent")
      .replace(/[*_#`|~<>[\]{}]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

const endSentence = (s: string) => (/[.!?:,;]$/.test(s) ? s : `${s}.`);

/** The whole reply as spoken sentences. */
export function toSpokenText(markdown: string): string {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, " ").replace(/\r/g, "");
  const parts: string[] = [];
  for (const raw of withoutCode.split("\n")) {
    const item = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(raw);
    const line = cleanLine(item ? item[1] : raw);
    if (!line) continue;
    // List items become their own short sentences, which reads naturally.
    parts.push(endSentence(line));
  }
  return parts.join(" ").replace(/\s+([.,!?])/g, "$1").trim();
}

/**
 * Speakable segments of at most SEGMENT_MAX characters, split at sentence
 * ends (then commas, then spaces), so each one sounds complete.
 */
export function toSpokenSegments(markdown: string): string[] {
  const text = toSpokenText(markdown);
  if (!text) return [];
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let current = "";
  const push = (s: string) => {
    const t = s.trim();
    if (t) out.push(t);
  };
  for (const sentence of sentences) {
    if ((current + sentence).length <= SEGMENT_MAX) {
      current += sentence;
      continue;
    }
    push(current);
    current = "";
    if (sentence.length <= SEGMENT_MAX) {
      current = sentence;
      continue;
    }
    // A very long sentence: break at commas, then at spaces.
    let rest = sentence;
    while (rest.length > SEGMENT_MAX) {
      const cut = Math.max(rest.lastIndexOf(", ", SEGMENT_MAX), rest.lastIndexOf(" ", SEGMENT_MAX));
      const at = cut > 40 ? cut + 1 : SEGMENT_MAX;
      push(rest.slice(0, at));
      rest = rest.slice(at);
    }
    current = rest;
  }
  push(current);
  return out;
}
