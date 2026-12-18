import { z } from "zod";

export const ItemTypeSchema = z.enum(["reading", "listening"]);
export type ItemType = z.infer<typeof ItemTypeSchema>;

export const ReadingPartSchema = z.enum(["P1", "P2", "P3"]);
export const ListeningPartSchema = z.enum(["P1", "P2", "P3", "P4"]);
export const PartSchema = z.enum(["P1", "P2", "P3", "P4"]);
export type PracticePart = z.infer<typeof PartSchema>;

export const DifficultySchema = z.enum(["easy", "medium", "hard"]);
export type PracticeDifficulty = z.infer<typeof DifficultySchema>;

export const FrequencySchema = z.enum(["high", "medium", "low"]);
export type PracticeFrequency = z.infer<typeof FrequencySchema>;

export const OptionSchema = z.object({
  key: z.string().min(1),
  text: z.string(),
});
export type QuestionOption = z.infer<typeof OptionSchema>;

export const QuestionTypeSchema = z.enum([
  "fill_blank",
  "single_choice",
  "multiple_choice",
  "tfng",
  "ynng",
  "matching",
  "heading_matching",
]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const ContentBlockSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("heading"),
    text: z.string(),
  }),
  z.object({
    kind: z.literal("paragraph"),
    text: z.string(),
  }),
  z.object({
    kind: z.literal("bullets"),
    items: z.array(z.string()),
  }),
  z.object({
    kind: z.literal("table"),
    headers: z.array(z.string()).optional(),
    rows: z.array(z.array(z.string())),
  }),
]);
export type ContentBlock = z.infer<typeof ContentBlockSchema>;

export const QuestionSchema = z.object({
  id: z.string().min(1),
  number: z.number().int().positive(),
  prompt: z.string().optional(),
  options: z.array(OptionSchema).optional(),
  answer: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  acceptableAnswers: z.array(z.string().min(1)).optional(),
  evidence: z.string().optional(),
  evidenceParagraph: z.string().optional(),
  explanation: z.string().optional(),
});
export type PracticeQuestion = z.infer<typeof QuestionSchema>;

export const QuestionGroupSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  instructions: z.string().default(""),
  type: QuestionTypeSchema,
  optionsTitle: z.string().optional(),
  options: z.array(OptionSchema).optional(),
  bodyBlocks: z.array(ContentBlockSchema).optional(),
  image: z.string().optional(),
  questions: z.array(QuestionSchema).min(1),
});
export type QuestionGroup = z.infer<typeof QuestionGroupSchema>;

const SlugSchema = z
  .string()
  .min(1)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9-_]*$/, "id 仅允许字母、数字、连字符和下划线");

export const ReadingParagraphSchema = z.object({
  label: z.string().optional(),
  text: z.string().min(1),
  translationZh: z.string().optional(),
});

export const ReadingItemSchema = z.object({
  id: SlugSchema,
  type: z.literal("reading"),
  title: z.string().min(1),
  titleZh: z.string().optional(),
  part: ReadingPartSchema,
  source: z.string().optional(),
  difficulty: DifficultySchema.optional(),
  difficultyScore: z.number().min(0).max(5).optional(),
  frequency: FrequencySchema.optional(),
  tags: z.array(z.string()).default([]),
  durationMinutes: z.number().int().positive().default(20),
  passage: z.object({
    title: z.string().min(1),
    subtitle: z.string().optional(),
    paragraphs: z.array(ReadingParagraphSchema).min(1),
  }),
  questionGroups: z.array(QuestionGroupSchema).min(1),
});
export type ReadingItem = z.infer<typeof ReadingItemSchema>;

export const TranscriptLineSchema = z.object({
  start: z.string(),
  end: z.string(),
  text: z.string(),
  highlights: z.array(z.string()).optional(),
});
export type TranscriptLine = z.infer<typeof TranscriptLineSchema>;

export const ListeningItemSchema = z.object({
  id: SlugSchema,
  type: z.literal("listening"),
  title: z.string().min(1),
  titleZh: z.string().optional(),
  part: ListeningPartSchema,
  source: z.string().optional(),
  difficulty: DifficultySchema.optional(),
  difficultyScore: z.number().min(0).max(5).optional(),
  frequency: FrequencySchema.optional(),
  tags: z.array(z.string()).default([]),
  durationMinutes: z.number().int().positive().default(10),
  audio: z.string().min(1).default("audio.mp3"),
  transcript: z.array(TranscriptLineSchema).default([]),
  questionGroups: z.array(QuestionGroupSchema).min(1),
});
export type ListeningItem = z.infer<typeof ListeningItemSchema>;

export const PracticeItemSchema = z.discriminatedUnion("type", [
  ReadingItemSchema,
  ListeningItemSchema,
]);
export type PracticeItem = z.infer<typeof PracticeItemSchema>;

export interface QuestionGroupSummary {
  id: string;
  title: string;
  type: QuestionType;
  questionCount: number;
}

export interface PracticeItemSummary {
  id: string;
  slug: string;
  type: ItemType;
  title: string;
  titleZh?: string;
  part: PracticePart;
  source?: string;
  difficulty?: PracticeDifficulty;
  difficultyScore?: number;
  frequency?: PracticeFrequency;
  tags: string[];
  questionTypes: QuestionType[];
  questionGroupsSummary: QuestionGroupSummary[];
  durationMinutes: number;
  questionCount: number;
  hasTranscript: boolean;
  isSample: boolean;
}

export interface ContentValidationError {
  filePath: string;
  type: ItemType;
  message: string;
}

export function getAllQuestions(item: PracticeItem): Array<{
  group: QuestionGroup;
  question: PracticeQuestion;
}> {
  const flat: Array<{ group: QuestionGroup; question: PracticeQuestion }> = [];
  for (const group of item.questionGroups) {
    for (const question of group.questions) {
      flat.push({ group, question });
    }
  }
  return flat.sort((a, b) => a.question.number - b.question.number);
}
