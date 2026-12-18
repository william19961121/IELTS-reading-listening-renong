import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mistakes } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeFilter = searchParams.get("type");
  const statusFilter = searchParams.get("status"); // "active" | "mastered" | "all"

  const db = getDb();
  const conditions = [];
  if (typeFilter === "reading" || typeFilter === "listening") {
    conditions.push(eq(mistakes.itemType, typeFilter));
  }
  if (statusFilter === "active") {
    conditions.push(eq(mistakes.mastered, false));
  } else if (statusFilter === "mastered") {
    conditions.push(eq(mistakes.mastered, true));
  }

  const rows =
    conditions.length > 0
      ? db
          .select()
          .from(mistakes)
          .where(and(...conditions))
          .orderBy(desc(mistakes.updatedAt))
          .all()
      : db.select().from(mistakes).orderBy(desc(mistakes.updatedAt)).all();

  return NextResponse.json({ mistakes: rows });
}
