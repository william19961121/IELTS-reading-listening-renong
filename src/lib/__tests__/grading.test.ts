import { describe, expect, it } from "vitest";
import {
  gradeItem,
  gradeQuestion,
  normalizeBooleanAnswer,
  normalizeFillBlank,
} from "../grading";
import type { ReadingItem } from "../schema";

describe("normalizeFillBlank", () => {
  it("handles case, whitespace, quotes, currency, and trailing punctuation", () => {
    expect(normalizeFillBlank("  Argentina. ")).toBe("argentina");
    expect(normalizeFillBlank("£21.50")).toBe("21.50");
    expect(normalizeFillBlank("  two   weeks, ")).toBe("two weeks");
    expect(normalizeFillBlank("Hector’s")).toBe("hector's");
  });
});

describe("normalizeBooleanAnswer", () => {
  it("normalizes shorthand and full T/F/NG and Y/N/NG values", () => {
    expect(normalizeBooleanAnswer("t")).toBe("TRUE");
    expect(normalizeBooleanAnswer("False")).toBe("FALSE");
    expect(normalizeBooleanAnswer("ng")).toBe("NOT GIVEN");
    expect(normalizeBooleanAnswer("not   given")).toBe("NOT GIVEN");
    expect(normalizeBooleanAnswer("y")).toBe("YES");
    expect(normalizeBooleanAnswer("n")).toBe("NO");
  });
});

describe("gradeQuestion", () => {
  it("grades fill_blank with numeric equivalence and slash alternatives", () => {
    const qNumeric = { id: "q1", number: 1, answer: "21.50" };
    expect(gradeQuestion(qNumeric, "fill_blank", "21.5").isCorrect).toBe(true);
    expect(gradeQuestion(qNumeric, "fill_blank", "£21.50").isCorrect).toBe(true);
    expect(gradeQuestion(qNumeric, "fill_blank", "21.05").isCorrect).toBe(false);
    expect(gradeQuestion(qNumeric, "fill_blank", "   ").isCorrect).toBe(false);

    const qAlt = {
      id: "q2",
      number: 2,
      answer: "colour / color",
      acceptableAnswers: ["colours"],
    };
    expect(gradeQuestion(qAlt, "fill_blank", "Color").isCorrect).toBe(true);
    expect(gradeQuestion(qAlt, "fill_blank", "colours").isCorrect).toBe(true);
    expect(gradeQuestion(qAlt, "fill_blank", "paint").isCorrect).toBe(false);
  });

  it("grades multiple_choice order-independently and rejects partial matches", () => {
    const q = { id: "q3", number: 3, answer: ["B", "E"] };
    expect(gradeQuestion(q, "multiple_choice", ["e", "b"]).isCorrect).toBe(true);
    expect(gradeQuestion(q, "multiple_choice", "E, B").isCorrect).toBe(true);
    expect(gradeQuestion(q, "multiple_choice", ["B"]).isCorrect).toBe(false);
    expect(gradeQuestion(q, "multiple_choice", ["B", "E", "A"]).isCorrect).toBe(false);
  });

  it("grades heading_matching and tfng case-insensitively", () => {
    const qHeading = { id: "q4", number: 4, answer: "viii" };
    expect(gradeQuestion(qHeading, "heading_matching", "VIII").isCorrect).toBe(true);
    expect(gradeQuestion(qHeading, "heading_matching", "vii").isCorrect).toBe(false);

    const qTfng = { id: "q5", number: 5, answer: "NOT GIVEN" };
    expect(gradeQuestion(qTfng, "tfng", "ng").isCorrect).toBe(true);
    expect(gradeQuestion(qTfng, "tfng", "FALSE").isCorrect).toBe(false);
  });
});

describe("gradeItem", () => {
  it("computes total score, accuracy, and per-question results", () => {
    const sampleReading: ReadingItem = {
      id: "sample-unit",
      type: "reading",
      title: "Sample Unit",
      part: "P1",
      tags: ["test"],
      durationMinutes: 20,
      passage: {
        title: "Sample Passage",
        paragraphs: [{ label: "A", text: "Tea started in ancient China." }],
      },
      questionGroups: [
        {
          id: "g1",
          title: "Questions 1-2",
          instructions: "Answer below.",
          type: "fill_blank",
          questions: [
            { id: "q1", number: 1, answer: "China" },
            { id: "q2", number: 2, answer: "tea" },
          ],
        },
        {
          id: "g2",
          title: "Question 3",
          instructions: "Choose TRUE/FALSE/NOT GIVEN",
          type: "tfng",
          questions: [{ id: "q3", number: 3, answer: "TRUE" }],
        },
      ],
    };

    const summary = gradeItem(sampleReading, {
      q1: " china ",
      q2: "coffee",
      q3: "t",
    });

    expect(summary.score).toBe(2);
    expect(summary.total).toBe(3);
    expect(summary.accuracy).toBe(66.7);
    expect(summary.results.map((r) => r.isCorrect)).toEqual([true, false, true]);
  });
});
