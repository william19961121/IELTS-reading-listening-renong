import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { highlights } from "@/db/schema";
import { ItemTypeSchema } from "@/lib/schema";

export const dynamic = "force-dynamic";

const CreateHighlightSchema = z.object({
  itemId: z.string().min(1),
  itemType: ItemTypeSchema,
  quote: z.string().min(1).max(2000),
  note: z.string().max(4000).default(""),
  color: z.enum(["yellow", "blue"]).default("yellow"),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const itemId = searchParams.get("itemId");
  if (!itemId) {
    return NextResponse.json({ error: "itemId is required" }, { status: 400 });
  }

  const db = getDb();
  const rows = db
    .select()
    .from(highlights)
    .where(eq(highlights.itemId, itemId))
    .orderBy(desc(highlights.id))
    .all();

  return NextResponse.json({ highlights: rows });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = CreateHighlightSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid highlight payload" }, { status: 400 });
  }

  const db = getDb();
  const created = db
    .insert(highlights)
    .values({
      ...parsed.data,
      createdAt: new Date().toISOString(),
    })
    .returning()
    .get();

  return NextResponse.json({ highlight: created }, { status: 201 });
}
