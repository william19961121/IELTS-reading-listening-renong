import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const attempts = sqliteTable("attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemId: text("item_id").notNull(),
  itemSlug: text("item_slug").notNull(),
  itemType: text("item_type").notNull(), // "reading" | "listening"
  itemTitle: text("item_title").notNull(),
  part: text("part").notNull(),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  accuracy: real("accuracy").notNull(),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  answersJson: text("answers_json").notNull(),
  gradingJson: text("grading_json").notNull(),
  createdAt: text("created_at").notNull(),
});

export const mistakes = sqliteTable("mistakes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemId: text("item_id").notNull(),
  itemSlug: text("item_slug").notNull(),
  itemType: text("item_type").notNull(),
  itemTitle: text("item_title").notNull(),
  part: text("part").notNull(),
  questionId: text("question_id").notNull(),
  questionNumber: integer("question_number").notNull(),
  questionType: text("question_type").notNull(),
  userAnswer: text("user_answer").notNull(),
  correctAnswer: text("correct_answer").notNull(),
  evidence: text("evidence"),
  explanation: text("explanation"),
  wrongCount: integer("wrong_count").notNull().default(1),
  mastered: integer("mastered", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at").notNull(),
});

export const highlights = sqliteTable("highlights", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemId: text("item_id").notNull(),
  itemType: text("item_type").notNull(),
  quote: text("quote").notNull(),
  note: text("note").notNull().default(""),
  color: text("color").notNull().default("yellow"), // "yellow" | "blue"
  createdAt: text("created_at").notNull(),
});

export type AttemptRow = typeof attempts.$inferSelect;
export type MistakeRow = typeof mistakes.$inferSelect;
export type HighlightRow = typeof highlights.$inferSelect;
