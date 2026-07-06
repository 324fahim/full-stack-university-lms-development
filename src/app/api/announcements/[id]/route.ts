import { NextRequest } from "next/server";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  content: z.string().min(1).optional(),
  isPinned: z.boolean().optional(),
  isGlobal: z.boolean().optional(),
  expiresAt: z.string().optional().nullable(),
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

    const [ann] = await db
      .select()
      .from(announcements)
      .where(eq(announcements.id, id))
      .limit(1);

    if (!ann) return notFoundResponse("Announcement not found");

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.title) updateData.title = parsed.data.title;
    if (parsed.data.content) updateData.content = parsed.data.content;
    if (parsed.data.isPinned !== undefined) updateData.isPinned = parsed.data.isPinned;
    if (parsed.data.isGlobal !== undefined) updateData.isGlobal = parsed.data.isGlobal;
    if (parsed.data.expiresAt !== undefined) updateData.expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;

    await db.update(announcements).set(updateData).where(eq(announcements.id, id));

    return successResponse(null, "Announcement updated");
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

    await db.delete(announcements).where(eq(announcements.id, id));

    return successResponse(null, "Announcement deleted");
  } catch (error) {
    return handleApiError(error);
  }
}
