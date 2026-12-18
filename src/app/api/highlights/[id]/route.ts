import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { highlights } from "@/db/schema";

export const dynamic = "force-dynamic";

const PatchHighlightSchema = z.object({
  note: z.string().max(4000),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await context.params;
  const id = Number.parseInt(rawId, 10);
  if (Number.isNaN(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid highlight id" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = PatchHighlightSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const db = getDb();
  const updated = db
    .update(highlights)
    .set({ note: parsed.data.note })
    .where(eq(highlights.id, id))
    .returning()
    .get();

  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ highlight: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await context.params;
  const id = Number.parseInt(rawId, 10);
  if (Number.isNaN(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid highlight id" }, { status: 400 });
  }

  const db = getDb();
  db.delete(highlights).where(eq(highlights.id, id)).run();
  return NextResponse.json({ ok: true });
}
