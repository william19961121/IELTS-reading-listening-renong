import { desc } from "drizzle-orm";
import { TopNav } from "@/components/TopNav";
import { HomeDashboard } from "@/components/HomeDashboard";
import { getDb } from "@/db";
import { attempts, mistakes } from "@/db/schema";
import { listPracticeItems } from "@/lib/content";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const { items, errors } = listPracticeItems();
  const db = getDb();

  const recentAttempts = db.select().from(attempts).orderBy(desc(attempts.id)).all();
  const activeMistakes = db.select().from(mistakes).all();

  const latestByKey = new Map<
    string,
    {
      lastScore: number;
      lastTotal: number;
      lastAccuracy: number;
      bestAccuracy: number;
      attemptCount: number;
      lastAttemptAt: string;
    }
  >();

  for (const row of recentAttempts) {
    const key = `${row.itemType}:${row.itemSlug}`;
    const existing = latestByKey.get(key);
    if (!existing) {
      latestByKey.set(key, {
        lastScore: row.score,
        lastTotal: row.total,
        lastAccuracy: row.accuracy,
        bestAccuracy: row.accuracy,
        attemptCount: 1,
        lastAttemptAt: row.createdAt,
      });
    } else {
      existing.attemptCount += 1;
      if (row.accuracy > existing.bestAccuracy) {
        existing.bestAccuracy = row.accuracy;
      }
    }
  }

  const enriched = items.map((item) => ({
    ...item,
    stats: latestByKey.get(`${item.type}:${item.slug}`) ?? null,
  }));

  const unmasteredMistakes = activeMistakes.filter((m) => !m.mastered).length;
  const practicedCount = enriched.filter((item) => item.stats !== null).length;
  const totalDurationSeconds = recentAttempts.reduce((acc, r) => acc + r.durationSeconds, 0);
  const totalQuestionsAnswered = recentAttempts.reduce((acc, r) => acc + r.total, 0);
  const avgAccuracy =
    recentAttempts.length > 0
      ? Math.round(
          (recentAttempts.reduce((acc, r) => acc + r.accuracy, 0) / recentAttempts.length) * 10,
        ) / 10
      : null;

  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <TopNav />
      <HomeDashboard
        initialData={{
          items: enriched,
          errors,
          summary: {
            totalItems: items.length,
            practicedCount,
            readingCount: items.filter((i) => i.type === "reading").length,
            listeningCount: items.filter((i) => i.type === "listening").length,
            attemptCount: recentAttempts.length,
            totalDurationSeconds,
            totalQuestionsAnswered,
            avgAccuracy,
            unmasteredMistakes,
          },
        }}
      />
    </div>
  );
}
