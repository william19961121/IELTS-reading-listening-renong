import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { attempts, mistakes } from "@/db/schema";
import { getPracticeItem } from "@/lib/content";
import { gradeItem } from "@/lib/grading";
import { ItemTypeSchema, QuestionTypeSchema } from "@/lib/schema";

export const dynamic = "force-dynamic";

const SubmitAttemptSchema = z.object({
  type: ItemTypeSchema,
  slug: z.string().min(1),
  durationSeconds: z.number().int().min(0).default(0),
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  questionTypes: z.array(QuestionTypeSchema).optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeFilter = searchParams.get("type");
  const slugFilter = searchParams.get("slug");

  const db = getDb();
  const conditions = [];
  if (typeFilter === "reading" || typeFilter === "listening") {
    conditions.push(eq(attempts.itemType, typeFilter));
  }
  if (slugFilter) {
    conditions.push(eq(attempts.itemSlug, slugFilter));
  }

  const rows =
    conditions.length > 0
      ? db
          .select()
          .from(attempts)
          .where(and(...conditions))
          .orderBy(desc(attempts.id))
          .limit(100)
          .all()
      : db.select().from(attempts).orderBy(desc(attempts.id)).limit(100).all();

  return NextResponse.json({
    attempts: rows.map((r) => ({
      ...r,
      answers: JSON.parse(r.answersJson),
      grading: JSON.parse(r.gradingJson),
    })),
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = SubmitAttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "参数校验失败", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const { type, slug, durationSeconds, answers, questionTypes } = parsed.data;
  const loaded = getPracticeItem(type, slug);
  if (!loaded) {
    return NextResponse.json({ error: "未找到对应题库单篇" }, { status: 404 });
  }

  const { item } = loaded;
  const grading = gradeItem(item, answers, questionTypes);
  const now = new Date().toISOString();
  const db = getDb();

  const inserted = db
    .insert(attempts)
    .values({
      itemId: item.id,
      itemSlug: slug,
      itemType: item.type,
      itemTitle: item.title,
      part: item.part,
      score: grading.score,
      total: grading.total,
      accuracy: grading.accuracy,
      durationSeconds,
      answersJson: JSON.stringify(answers),
      gradingJson: JSON.stringify(grading),
      createdAt: now,
    })
    .returning()
    .get();

  // Upsert wrong answers into mistakes notebook
  for (const res of grading.results) {
    if (!res.isCorrect) {
      db.insert(mistakes)
        .values({
          itemId: item.id,
          itemSlug: slug,
          itemType: item.type,
          itemTitle: item.title,
          part: item.part,
          questionId: res.questionId,
          questionNumber: res.questionNumber,
          questionType: res.questionType,
          userAnswer: res.userAnswer || "(未作答)",
          correctAnswer: res.correctAnswer,
          evidence: res.evidence ?? null,
          explanation: res.explanation ?? null,
          wrongCount: 1,
          mastered: false,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [mistakes.itemId, mistakes.questionId],
          set: {
            userAnswer: res.userAnswer || "(未作答)",
            correctAnswer: res.correctAnswer,
            evidence: res.evidence ?? null,
            explanation: res.explanation ?? null,
            wrongCount: sql`${mistakes.wrongCount} + 1`,
            mastered: false,
            updatedAt: now,
          },
        })
        .run();
    }
  }

  return NextResponse.json({
    attemptId: inserted.id,
    createdAt: inserted.createdAt,
    grading,
  });
}

export async function DELETE() {
  const db = getDb();
  const result = db.delete(attempts).run();
  return NextResponse.json({ deleted: result.changes });
}
