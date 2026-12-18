import { describe, expect, it } from "vitest";
import {
  extractWordAroundOffset,
  splitParagraphWithEvidence,
  splitTextByHighlights,
} from "../highlight";

describe("splitTextByHighlights", () => {
  it("highlights multiple non-overlapping terms case-insensitively", () => {
    const result = splitTextByHighlights(
      "Club meets every 2 weeks on Thursday nights.",
      [
        { text: "club", highlightId: 1, color: "yellow" },
        { text: "Thursday", highlightId: 2, color: "yellow" },
      ],
    );

    expect(result).toEqual([
      { text: "Club", highlightId: 1, color: "yellow" },
      { text: " meets every 2 weeks on " },
      { text: "Thursday", highlightId: 2, color: "yellow" },
      { text: " nights." },
    ]);
  });

  it("prefers longer phrases when highlights overlap", () => {
    const result = splitTextByHighlights("The ancient Chinese tea ceremony", [
      { text: "tea", highlightId: 1, color: "yellow" },
      { text: "tea ceremony", highlightId: 2, color: "blue" },
    ]);

    expect(result).toEqual([
      { text: "The ancient Chinese " },
      { text: "tea ceremony", highlightId: 2, color: "blue" },
    ]);
  });

  it("handles empty needles and unmatched text gracefully", () => {
    expect(splitTextByHighlights("Hello world", [])).toEqual([{ text: "Hello world" }]);
    expect(
      splitTextByHighlights("Hello world", [{ text: "missing", color: "yellow" }]),
    ).toEqual([{ text: "Hello world" }]);
  });
});

describe("extractWordAroundOffset", () => {
  it("extracts full word under caret offset including hyphenated words", () => {
    const line = "self-catering flats near coast";
    expect(extractWordAroundOffset(line, 6)).toBe("self-catering");
    expect(extractWordAroundOffset(line, 16)).toBe("flats");
    expect(extractWordAroundOffset(line, 13)).toBe("self-catering");
  });

  it("returns empty string on whitespace or invalid offsets", () => {
    expect(extractWordAroundOffset("hello   world", 6)).toBe("");
    expect(extractWordAroundOffset("", 0)).toBe("");
    expect(extractWordAroundOffset("hello", -1)).toBe("");
  });
});

describe("splitParagraphWithEvidence", () => {
  it("highlights evidence in matching paragraph and merges overlapping question numbers", () => {
    const paraF =
      "As consumption increased, doctors and university authorities in Holland argued as to its benefits or drawbacks. The public largely ignored the scholarly debate and enjoyed tea.";

    const segments = splitParagraphWithEvidence(
      paraF,
      "F",
      [
        {
          questionId: "q6",
          questionNumber: 6,
          evidenceParagraph: "F",
          evidence:
            "doctors and university authorities in Holland argued as to its benefits or drawbacks.",
        },
        {
          questionId: "q9",
          questionNumber: 9,
          evidenceParagraph: "F",
          evidence:
            "doctors and university authorities in Holland argued as to its benefits or drawbacks. The public largely ignored the scholarly debate",
        },
        {
          questionId: "q1",
          questionNumber: 1,
          evidenceParagraph: "A",
          evidence: "consumption increased",
        },
      ],
      [
        {
          id: 99,
          itemId: "tea",
          itemType: "reading",
          quote: "enjoyed tea",
          note: "",
          color: "yellow",
          createdAt: "2026-12-08",
        },
      ],
    );

    const evidenceSeg = segments.find((s) => s.color === "evidence");
    expect(evidenceSeg?.questionNumbers).toEqual([6, 9]);
    expect(evidenceSeg?.text).toBe(
      "doctors and university authorities in Holland argued as to its benefits or drawbacks. The public largely ignored the scholarly debate",
    );

    // Paragraph A evidence must not match paragraph F
    expect(segments.some((s) => s.questionNumbers?.includes(1))).toBe(false);

    // Non-overlapping user yellow highlight is preserved
    const yellowSeg = segments.find((s) => s.color === "yellow");
    expect(yellowSeg?.text).toBe("enjoyed tea");
  });
});
