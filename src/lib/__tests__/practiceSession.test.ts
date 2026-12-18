import { describe, expect, it } from "vitest";
import {
  buildPracticeUrl,
  decodeQueueParam,
  encodeQueueParam,
  parsePracticeSearchParams,
} from "../practiceSession";
import { gradeItem } from "../grading";
import type { ReadingItem } from "../schema";

describe("practiceSession URL helpers", () => {
  it("encodes and decodes multi-passage queue with question type filters", () => {
    const queue = [
      { type: "reading" as const, slug: "p1-food", questionTypes: ["tfng" as const, "fill_blank" as const] },
      { type: "listening" as const, slug: "p1-film-club" },
    ];
    const encoded = encodeQueueParam(queue);
    expect(encoded).toBe("reading:p1-food@tfng,fill_blank|listening:p1-film-club");
    expect(decodeQueueParam(encoded)).toEqual(queue);
  });

  it("ignores malformed queue segments and unknown question types", () => {
    const decoded = decodeQueueParam(
      "invalid|reading:p1-tea@tfng,not_a_type|other:bad|listening:p2-tour@",
    );
    expect(decoded).toEqual([
      { type: "reading", slug: "p1-tea", questionTypes: ["tfng"] },
      { type: "listening", slug: "p2-tour" },
    ]);
  });

  it("builds practice URL with timed, review, queue and types parameters", () => {
    const queue = [
      { type: "reading" as const, slug: "p1-food", questionTypes: ["tfng" as const] },
      { type: "reading" as const, slug: "p1-tea" },
    ];
    const url = buildPracticeUrl(queue[0], { queue, index: 0, timed: false });
    expect(url).toContain("/practice/reading/p1-food?");
    expect(url).toContain("timed=0");
    expect(url).toContain("idx=0");
    expect(url).toContain("types=tfng");
    expect(url).toContain("queue=");

    const reviewUrl = buildPracticeUrl(queue[1], { review: true });
    expect(reviewUrl).toBe("/practice/reading/p1-tea?review=1");
  });

  it("parses searchParams safely with out-of-range index clamped to 0", () => {
    const ctx = parsePracticeSearchParams({
      timed: "0",
      review: "1",
      queue: "reading:p1-food|reading:p1-tea",
      idx: "9",
      types: "tfng,invalid_type,matching",
    });
    expect(ctx.timed).toBe(false);
    expect(ctx.review).toBe(true);
    expect(ctx.queue).toHaveLength(2);
    expect(ctx.currentIndex).toBe(0);
    expect(ctx.activeQuestionTypes).toEqual(["tfng", "matching"]);
  });
});

describe("gradeItem with activeQuestionTypes filter", () => {
  const sampleItem: ReadingItem = {
    id: "sample-multi",
    type: "reading",
    title: "Sample Multi",
    part: "P1",
    tags: [],
    durationMinutes: 20,
    passage: {
      title: "Sample",
      paragraphs: [{ label: "A", text: "Hello world." }],
    },
    questionGroups: [
      {
        id: "g1",
        title: "Q1",
        instructions: "",
        type: "tfng",
        questions: [{ id: "q1", number: 1, answer: "TRUE" }],
      },
      {
        id: "g2",
        title: "Q2",
        instructions: "",
        type: "fill_blank",
        questions: [{ id: "q2", number: 2, answer: "apple" }],
      },
    ],
  };

  it("grades only selected question types when provided", () => {
    const summary = gradeItem(sampleItem, { q1: "TRUE" }, ["tfng"]);
    expect(summary.total).toBe(1);
    expect(summary.score).toBe(1);
    expect(summary.accuracy).toBe(100);
    expect(summary.results.map((r) => r.questionId)).toEqual(["q1"]);
  });
});
