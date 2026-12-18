import { desc } from "drizzle-orm";
import { TopNav } from "@/components/TopNav";
import { MistakesClient } from "@/components/MistakesClient";
import { getDb } from "@/db";
import { mistakes } from "@/db/schema";

export const dynamic = "force-dynamic";

export default function MistakesPage() {
  const db = getDb();
  const rows = db.select().from(mistakes).orderBy(desc(mistakes.updatedAt)).all();

  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <TopNav />
      <MistakesClient initialMistakes={rows} />
    </div>
  );
}
