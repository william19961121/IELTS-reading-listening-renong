import type { QuestionType } from "./schema";

export const QUESTION_TYPE_LABELS: Record<QuestionType, { en: string; zh: string }> = {
  tfng: { en: "TRUE / FALSE / NOT GIVEN", zh: "判断题 (T/F/NG)" },
  ynng: { en: "YES / NO / NOT GIVEN", zh: "观点判断 (Y/N/NG)" },
  fill_blank: { en: "Notes / Summary Completion", zh: "填空题" },
  single_choice: { en: "Multiple Choice (Single)", zh: "单选题" },
  multiple_choice: { en: "Multiple Choice (Multi)", zh: "多选题" },
  matching: { en: "Matching Features", zh: "匹配题" },
  heading_matching: { en: "Matching Headings", zh: "段落标题匹配" },
};

export const ALL_QUESTION_TYPES: QuestionType[] = [
  "tfng",
  "ynng",
  "fill_blank",
  "matching",
  "heading_matching",
  "single_choice",
  "multiple_choice",
];

export function formatQuestionTypeEn(type: QuestionType): string {
  return QUESTION_TYPE_LABELS[type]?.en ?? type;
}

export function formatQuestionTypeZh(type: QuestionType): string {
  return QUESTION_TYPE_LABELS[type]?.zh ?? type;
}

export const FREQUENCY_LABELS = {
  high: "高频",
  medium: "中频",
  low: "低频",
} as const;

export const DIFFICULTY_LABELS = {
  easy: "偏易",
  medium: "标准",
  hard: "偏难",
} as const;

export const DIFFICULTY_RANK: Record<"easy" | "medium" | "hard", number> = {
  easy: 1,
  medium: 2,
  hard: 3,
};

export const PART_RANK: Record<string, number> = {
  P1: 1,
  P2: 2,
  P3: 3,
  P4: 4,
};
