import { NextRequest } from "next/server";
import { db } from "@/db";
import { announcements, users, courses } from "@/db/schema";
import { eq, and, desc, count, or, isNull, gt } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const announcementSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  courseId: z.string().uuid().optional().nullable(),
  isPinned: z.boolean().default(false),
  isGlobal: z.boolean().default(false),
  expiresAt: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const courseId = searchParams.get("courseId");
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "10");
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (courseId) {
      conditions.push(
        or(
          eq(announcements.courseId, courseId),
          eq(announcements.isGlobal, true)
        )
      );
    } else {
      conditions.push(eq(announcements.isGlobal, true));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalResult] = await db
      .select({ count: count() })
      .from(announcements)
      .where(whereClause);

    const allAnnouncements = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        content: announcements.content,
        courseId: announcements.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        isPinned: announcements.isPinned,
        isGlobal: announcements.isGlobal,
        expiresAt: announcements.expiresAt,
        authorId: announcements.authorId,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
        authorAvatar: users.avatar,
        createdAt: announcements.createdAt,
      })
      .from(announcements)
      .leftJoin(users, eq(announcements.authorId, users.id))
      .leftJoin(courses, eq(announcements.courseId, courses.id))
      .where(whereClause)
      .orderBy(desc(announcements.isPinned), desc(announcements.createdAt))
      .limit(pageSize)
      .offset(offset);

    return successResponse({
      announcements: allAnnouncements,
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
    const parsed = announcementSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [announcement] = await db
      .insert(announcements)
      .values({
        title: parsed.data.title,
        content: parsed.data.content,
        courseId: parsed.data.courseId,
        isPinned: parsed.data.isPinned,
        isGlobal: parsed.data.isGlobal,
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
        authorId: authUser.userId,
      })
      .returning();

    return successResponse(announcement, "Announcement created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
