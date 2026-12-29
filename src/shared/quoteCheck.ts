/**
 * Quote verification: pure, dependency-free, shared by the server function,
 * the frontend and the tests.
 *
 * A quote counts as verified only when it appears in the request text on word
 * boundaries after normalising whitespace, capitalisation and quote marks.
 * Verification returns positions in the ORIGINAL text so the UI can highlight
 * the exact source words.
 */

export interface QuoteMatch {
  start: number;
  end: number;
}

export interface QuoteCheckResult {
  verified: boolean;
  match: QuoteMatch | null;
}

interface NormalisationMap {
  /** normalised text */
  text: string;
  /** map from normalised index -> original index */
  map: number[];
}

/**
 * Lowercase, collapse whitespace, straighten curly quotes and dashes, then
 * remember where each surviving character came from in the original string.
 */
export function normaliseWithMap(original: string): NormalisationMap {
  let text = "";
  const map: number[] = [];
  let lastWasSpace = true;

  for (let i = 0; i < original.length; i++) {
    let ch = original[i];
    let isSpace = /\s/.test(ch);

    if (isSpace) {
      if (lastWasSpace) continue;
      text += " ";
      map.push(i);
      lastWasSpace = true;
      continue;
    }

    // Curly quotes and dashes get straightened but keep their original position.
    if ("“”«»„".includes(ch)) ch = '"';
    else if ("‘’‹›".includes(ch)) ch = "'";
    else if (ch === "–" || ch === "—") ch = "-";
    else if (ch === "…") ch = "...";
    else ch = ch.toLowerCase();

    for (const _ of ch) {
      text += ch;
      map.push(i);
    }
    lastWasSpace = false;
  }

  return { text: text.replace(/\s+$/, ""), map };
}

export function normaliseText(original: string): string {
  return normaliseWithMap(original).text;
}

/** True when the character just before `index` is not a word character. */
function isWordBoundary(text: string, index: number): boolean {
  if (index === 0) return true;
  const before = text[index - 1];
  return !/[a-z0-9]/i.test(before);
}

function isWordBoundaryEnd(text: string, index: number): boolean {
  if (index >= text.length) return true;
  const after = text[index];
  return !/[a-z0-9]/i.test(after);
}

/**
 * Verify a quote against the original request. Returns positions in the
 * original text, or verified: false when the quote cannot be found.
 */
export function checkQuote(requestText: string, quote: string): QuoteCheckResult {
  const trimmedQuote = quote.trim();
  if (trimmedQuote.length === 0) {
    return { verified: false, match: null };
  }

  const request = normaliseWithMap(requestText);
  const needle = normaliseText(trimmedQuote);

  if (needle.length === 0 || needle.length > request.text.length) {
    return { verified: false, match: null };
  }

  let from = 0;
  while (from <= request.text.length - needle.length) {
    const idx = request.text.indexOf(needle, from);
    if (idx === -1) break;

    const end = idx + needle.length;
    if (isWordBoundary(request.text, idx) && isWordBoundaryEnd(request.text, end)) {
      const startOrig = request.map[idx];
      const endOrig = request.map[end - 1] + 1;
      return { verified: true, match: { start: startOrig, end: endOrig } };
    }
    from = idx + 1;
  }

  return { verified: false, match: null };
}
