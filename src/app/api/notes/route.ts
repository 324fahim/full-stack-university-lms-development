import { NextRequest } from "next/server";
import { db } from "@/db";
import { notes, courses, users } from "@/db/schema";
import { eq, and, desc, count, ilike, or } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const noteSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().optional(),
  fileUrl: z.string().min(1),
  fileName: z.string().min(1),
  fileType: z.enum(["pdf", "word", "powerpoint", "video", "image", "other"]),
  fileSize: z.number().optional(),
  mimeType: z.string().optional(),
  isPublished: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const courseId = searchParams.get("courseId");
    const fileType = searchParams.get("fileType");
    const search = searchParams.get("search");
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "20");
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (courseId) conditions.push(eq(notes.courseId, courseId));
    if (fileType) conditions.push(eq(notes.fileType, fileType as "pdf" | "word" | "powerpoint" | "video" | "image" | "other"));
    if (search) {
      conditions.push(
        or(
          ilike(notes.title, `%${search}%`),
          ilike(notes.fileName, `%${search}%`)
        )
      );
    }

    // Only published for students
    if (authUser.role === "student") {
      conditions.push(eq(notes.isPublished, true));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalResult] = await db
      .select({ count: count() })
      .from(notes)
      .where(whereClause);

    const allNotes = await db
      .select({
        id: notes.id,
        courseId: notes.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        title: notes.title,
        description: notes.description,
        fileUrl: notes.fileUrl,
        fileName: notes.fileName,
        fileType: notes.fileType,
        fileSize: notes.fileSize,
        mimeType: notes.mimeType,
        isPublished: notes.isPublished,
        downloadCount: notes.downloadCount,
        createdBy: notes.createdBy,
        createdByName: users.firstName,
        createdAt: notes.createdAt,
        updatedAt: notes.updatedAt,
      })
      .from(notes)
      .leftJoin(courses, eq(notes.courseId, courses.id))
      .leftJoin(users, eq(notes.createdBy, users.id))
      .where(whereClause)
      .orderBy(desc(notes.createdAt))
      .limit(pageSize)
      .offset(offset);

    return successResponse({
      notes: allNotes,
      total: totalResult?.count || 0,
      page,
      pageSize,
      totalPages: Math.ceil((totalResult?.count || 0) / pageSize),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = requireRole(req, ["admin", "teacher"]);

    const body = await req.json();
    const parsed = noteSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [note] = await db
      .insert(notes)
      .values({
        ...parsed.data,
        createdBy: authUser.userId,
      })
      .returning();

    return successResponse(note, "Note uploaded successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
