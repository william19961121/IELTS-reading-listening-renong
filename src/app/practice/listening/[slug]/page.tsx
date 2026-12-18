import { and, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ListeningPracticeClient } from "@/components/ListeningPracticeClient";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { getPracticeItem } from "@/lib/content";
import type { GradingSummary, UserAnswersMap } from "@/lib/grading";
import { parsePracticeSearchParams } from "@/lib/practiceSession";

export const dynamic = "force-dynamic";

export default async function ListeningPracticePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const resolvedSearch = await searchParams;
  const decodedSlug = decodeURIComponent(slug);
  const loaded = getPracticeItem("listening", decodedSlug);
  if (!loaded || loaded.item.type !== "listening") {
    notFound();
  }

  const session = parsePracticeSearchParams(resolvedSearch);

  let activeItem = loaded.item;
  if (session.activeQuestionTypes.length > 0) {
    const typeSet = new Set(session.activeQuestionTypes);
    const filteredGroups = loaded.item.questionGroups.filter((g) => typeSet.has(g.type));
    if (filteredGroups.length > 0) {
      activeItem = {
        ...loaded.item,
        questionGroups: filteredGroups,
      };
    }
  }

  let initialReviewAttempt: {
    answers: UserAnswersMap;
    grading: GradingSummary;
    durationSeconds: number;
    createdAt: string;
  } | null = null;

  if (session.review) {
    const db = getDb();
    const latest = db
      .select()
      .from(attempts)
      .where(and(eq(attempts.itemType, "listening"), eq(attempts.itemSlug, loaded.slug)))
      .orderBy(desc(attempts.id))
      .limit(1)
      .get();

    if (latest) {
      initialReviewAttempt = {
        answers: JSON.parse(latest.answersJson) as UserAnswersMap,
        grading: JSON.parse(latest.gradingJson) as GradingSummary,
        durationSeconds: latest.durationSeconds,
        createdAt: latest.createdAt,
      };
    }
  }

  return (
    <ListeningPracticeClient
      item={activeItem}
      slug={loaded.slug}
      mediaBaseUrl={loaded.mediaBaseUrl}
      session={session}
      initialReviewAttempt={initialReviewAttempt}
    />
  );
}
