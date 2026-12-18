import type { ItemType, QuestionType } from "./schema";

export interface QueuedPracticeEntry {
  type: ItemType;
  slug: string;
  title?: string;
  part?: string;
  questionTypes?: QuestionType[];
}

export interface PracticeSessionContext {
  queue: QueuedPracticeEntry[];
  currentIndex: number;
  timed: boolean;
  review: boolean;
  activeQuestionTypes: QuestionType[];
}

/**
 * Encode queue entries into a compact URL-safe token:
 * e.g. "reading:p1-a-brief-history|reading:p1-tea@tfng,fill_blank"
 */
export function encodeQueueParam(entries: QueuedPracticeEntry[]): string {
  return entries
    .map((entry) => {
      const base = `${entry.type}:${entry.slug}`;
      if (entry.questionTypes && entry.questionTypes.length > 0) {
        return `${base}@${entry.questionTypes.join(",")}`;
      }
      return base;
    })
    .join("|");
}

const VALID_QUESTION_TYPES = new Set<string>([
  "fill_blank",
  "single_choice",
  "multiple_choice",
  "tfng",
  "ynng",
  "matching",
  "heading_matching",
]);

export function decodeQueueParam(raw: string | null | undefined): QueuedPracticeEntry[] {
  if (!raw) return [];
  const entries: QueuedPracticeEntry[] = [];
  for (const segment of raw.split("|")) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const [base, typesPart] = trimmed.split("@");
    const colonIdx = base.indexOf(":");
    if (colonIdx <= 0) continue;
    const type = base.slice(0, colonIdx);
    const slug = base.slice(colonIdx + 1);
    if ((type !== "reading" && type !== "listening") || !slug) continue;

    const questionTypes = typesPart
      ? (typesPart
          .split(",")
          .map((t) => t.trim())
          .filter((t) => VALID_QUESTION_TYPES.has(t)) as QuestionType[])
      : undefined;

    entries.push({
      type,
      slug,
      ...(questionTypes && questionTypes.length > 0 ? { questionTypes } : {}),
    });
  }
  return entries;
}

export function buildPracticeUrl(
  entry: QueuedPracticeEntry,
  options?: {
    queue?: QueuedPracticeEntry[];
    index?: number;
    timed?: boolean;
    review?: boolean;
  },
): string {
  const params = new URLSearchParams();
  if (options?.timed !== undefined) {
    params.set("timed", options.timed ? "1" : "0");
  }
  if (options?.review) {
    params.set("review", "1");
  }
  if (options?.queue && options.queue.length > 1) {
    params.set("queue", encodeQueueParam(options.queue));
    params.set("idx", String(options.index ?? 0));
  }
  if (entry.questionTypes && entry.questionTypes.length > 0) {
    params.set("types", entry.questionTypes.join(","));
  }
  const qs = params.toString();
  const base = `/practice/${entry.type}/${encodeURIComponent(entry.slug)}`;
  return qs ? `${base}?${qs}` : base;
}

export function parsePracticeSearchParams(searchParams: {
  timed?: string | string[];
  review?: string | string[];
  queue?: string | string[];
  idx?: string | string[];
  types?: string | string[];
}): PracticeSessionContext {
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const timedRaw = pick(searchParams.timed);
  const timed = timedRaw === undefined ? true : timedRaw === "1" || timedRaw === "true";

  const reviewRaw = pick(searchParams.review);
  const review = reviewRaw === "1" || reviewRaw === "true";

  const queue = decodeQueueParam(pick(searchParams.queue));
  const idxNum = Number(pick(searchParams.idx) ?? 0);
  const currentIndex =
    Number.isInteger(idxNum) && idxNum >= 0 && idxNum < queue.length ? idxNum : 0;

  const typesRaw = pick(searchParams.types);
  const activeQuestionTypes = typesRaw
    ? (typesRaw
        .split(",")
        .map((t) => t.trim())
        .filter((t) => VALID_QUESTION_TYPES.has(t)) as QuestionType[])
    : [];

  return {
    queue,
    currentIndex,
    timed,
    review,
    activeQuestionTypes,
  };
}
