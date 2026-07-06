import { NextRequest } from "next/server";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  isPublished: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin", "teacher"]);
    const { id } = await params;

    const body = await req.json();
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [note] = await db
      .select()
      .from(notes)
      .where(eq(notes.id, id))
      .limit(1);

    if (!note) return notFoundResponse("Note not found");

    await db
      .update(notes)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(notes.id, id));

    return successResponse(null, "Note updated successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin", "teacher"]);
    const { id } = await params;

    const [note] = await db
      .select()
      .from(notes)
      .where(eq(notes.id, id))
      .limit(1);

    if (!note) return notFoundResponse("Note not found");

    await db.delete(notes).where(eq(notes.id, id));

    return successResponse(null, "Note deleted successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);
    const { id } = await params;

    // Increment download count
    const [note] = await db
      .select()
      .from(notes)
      .where(eq(notes.id, id))
      .limit(1);

    if (!note) return notFoundResponse("Note not found");

    await db
      .update(notes)
      .set({ downloadCount: (note.downloadCount || 0) + 1 })
      .where(eq(notes.id, id));

    return successResponse({ fileUrl: note.fileUrl }, "Download tracked");
  } catch (error) {
    return handleApiError(error);
  }
}
