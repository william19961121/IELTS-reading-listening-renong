export interface HighlightRecord {
  id: number;
  itemId: string;
  itemType: string;
  quote: string;
  note: string;
  color: string;
  createdAt: string;
}

export interface TextSegment {
  text: string;
  highlightId?: number;
  color?: "yellow" | "blue" | "evidence" | "answer";
  questionNumbers?: number[];
}

export interface EvidenceEntry {
  questionId: string;
  questionNumber: number;
  evidence: string;
  evidenceParagraph?: string;
}

function cleanEvidenceNeedle(raw: string): string {
  return raw
    .trim()
    .replace(/^["“']?第?\s*[A-Z]\s*段[….\s:：-]*/i, "")
    .replace(/^["“']+/, "")
    .replace(/["”']+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-");
}

/**
 * Splits a reading paragraph after submission so that all matching evidence sentences
 * are highlighted in light green with their question numbers attached (merging overlapping
 * evidence ranges cleanly), while preserving non-overlapping user highlights.
 */
export function splitParagraphWithEvidence(
  text: string,
  paragraphLabel: string | undefined,
  evidenceEntries: EvidenceEntry[],
  userHighlights: HighlightRecord[],
): TextSegment[] {
  if (!text) return [{ text }];

  const normText = normalizeForMatch(text);
  const rawEvidenceRanges: Array<{
    start: number;
    end: number;
    questionNumbers: number[];
  }> = [];

  for (const entry of evidenceEntries) {
    if (
      entry.evidenceParagraph &&
      paragraphLabel &&
      entry.evidenceParagraph.trim().toUpperCase() !== paragraphLabel.trim().toUpperCase()
    ) {
      continue;
    }

    const cleaned = cleanEvidenceNeedle(entry.evidence);
    if (cleaned.length < 4) continue;

    // Split by ellipsis in case evidence quotes two non-adjacent snippets ("... ")
    const parts = cleaned
      .split(/\.{3,}|…+/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 6);
    const candidates = parts.length > 0 ? parts : [cleaned];

    for (const cand of candidates) {
      const normCand = normalizeForMatch(cand);
      let idx = normText.indexOf(normCand);
      let matchLen = normCand.length;

      // Fallback: try matching first 48 chars if trailing punctuation differs
      if (idx === -1 && normCand.length > 36) {
        const prefix = normCand.slice(0, 48).replace(/[.,;:!?]+$/, "");
        idx = normText.indexOf(prefix);
        matchLen = prefix.length;
      }

      if (idx !== -1) {
        rawEvidenceRanges.push({
          start: idx,
          end: idx + matchLen,
          questionNumbers: [entry.questionNumber],
        });
      }
    }
  }

  // Merge overlapping evidence ranges and union their question numbers
  rawEvidenceRanges.sort((a, b) => a.start - b.start || b.end - a.end);
  const mergedEvidence: Array<{
    start: number;
    end: number;
    questionNumbers: number[];
  }> = [];

  for (const range of rawEvidenceRanges) {
    const prev = mergedEvidence[mergedEvidence.length - 1];
    if (prev && range.start <= prev.end) {
      prev.end = Math.max(prev.end, range.end);
      for (const qn of range.questionNumbers) {
        if (!prev.questionNumbers.includes(qn)) {
          prev.questionNumbers.push(qn);
        }
      }
      prev.questionNumbers.sort((a, b) => a - b);
    } else {
      mergedEvidence.push({
        start: range.start,
        end: range.end,
        questionNumbers: [...range.questionNumbers],
      });
    }
  }

  // Mark occupied slots for evidence ranges first, then place non-overlapping user highlights
  const occupied = new Uint8Array(text.length);
  const allRanges: Array<{
    start: number;
    end: number;
    color: "yellow" | "blue" | "evidence";
    highlightId?: number;
    questionNumbers?: number[];
  }> = [];

  for (const ev of mergedEvidence) {
    for (let i = ev.start; i < ev.end; i++) occupied[i] = 1;
    allRanges.push({
      start: ev.start,
      end: ev.end,
      color: "evidence",
      questionNumbers: ev.questionNumbers,
    });
  }

  const sortedHighlights = [...userHighlights]
    .filter((h) => h.quote.trim().length > 0)
    .sort((a, b) => b.quote.length - a.quote.length);

  for (const hl of sortedHighlights) {
    const target = normalizeForMatch(hl.quote.trim());
    if (!target) continue;
    let searchFrom = 0;
    while (searchFrom < normText.length) {
      const idx = normText.indexOf(target, searchFrom);
      if (idx === -1) break;
      const end = idx + target.length;
      let overlaps = false;
      for (let i = idx; i < end; i++) {
        if (occupied[i] === 1) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        for (let i = idx; i < end; i++) occupied[i] = 1;
        allRanges.push({
          start: idx,
          end,
          color: hl.color === "blue" ? "blue" : "yellow",
          highlightId: hl.id,
        });
      }
      searchFrom = idx + 1;
    }
  }

  if (allRanges.length === 0) {
    return [{ text }];
  }

  allRanges.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const r of allRanges) {
    if (r.start > cursor) {
      segments.push({ text: text.slice(cursor, r.start) });
    }
    segments.push({
      text: text.slice(r.start, r.end),
      color: r.color,
      highlightId: r.highlightId,
      questionNumbers: r.questionNumbers,
    });
    cursor = r.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

interface HighlightNeedle {
  text: string;
  highlightId?: number;
  color: "yellow" | "blue" | "evidence" | "answer";
}

/**
 * Splits plain text into non-overlapping highlighted and plain segments.
 * Longer quotes take precedence when matches overlap.
 */
export function splitTextByHighlights(
  text: string,
  needles: HighlightNeedle[],
): TextSegment[] {
  if (!text || needles.length === 0) {
    return [{ text }];
  }

  const validNeedles = needles
    .filter((n) => n.text.trim().length > 0)
    .sort((a, b) => b.text.length - a.text.length);

  if (validNeedles.length === 0) {
    return [{ text }];
  }

  const lower = text.toLowerCase();
  const occupied = new Uint8Array(text.length);
  const ranges: Array<{
    start: number;
    end: number;
    highlightId?: number;
    color: "yellow" | "blue" | "evidence" | "answer";
  }> = [];

  for (const needle of validNeedles) {
    const target = needle.text.trim().toLowerCase();
    if (!target) continue;
    let searchFrom = 0;
    while (searchFrom < lower.length) {
      const idx = lower.indexOf(target, searchFrom);
      if (idx === -1) break;
      const end = idx + target.length;
      let overlaps = false;
      for (let i = idx; i < end; i++) {
        if (occupied[i] === 1) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        for (let i = idx; i < end; i++) {
          occupied[i] = 1;
        }
        ranges.push({
          start: idx,
          end,
          highlightId: needle.highlightId,
          color: needle.color,
        });
      }
      searchFrom = idx + 1;
    }
  }

  if (ranges.length === 0) {
    return [{ text }];
  }

  ranges.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({ text: text.slice(cursor, range.start) });
    }
    segments.push({
      text: text.slice(range.start, range.end),
      highlightId: range.highlightId,
      color: range.color,
    });
    cursor = range.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

/**
 * Extract the English/alphanumeric word under a cursor offset inside a text string.
 */
export function extractWordAroundOffset(text: string, offset: number): string {
  if (!text || offset < 0 || offset > text.length) return "";
  const isWordChar = (ch: string) => /[A-Za-z0-9'-]/.test(ch);

  let pos = offset;
  if (pos === text.length || !isWordChar(text[pos])) {
    if (pos > 0 && isWordChar(text[pos - 1])) {
      pos -= 1;
    } else {
      return "";
    }
  }

  let start = pos;
  while (start > 0 && isWordChar(text[start - 1])) start--;
  let end = pos + 1;
  while (end < text.length && isWordChar(text[end])) end++;

  return text.slice(start, end).replace(/^['-]+|['-]+$/g, "").trim();
}
