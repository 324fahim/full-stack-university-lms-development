import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  assignments,
  courses,
  users,
  teachers,
  students,
  enrollments,
  assignmentSubmissions,
} from "@/db/schema";
import { eq, and, desc, count, ilike, or } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const assignmentSchema = z.object({
  courseId: z.string().uuid("Invalid course ID"),
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  instructions: z.string().optional(),
  totalMarks: z.number().min(1).default(100),
  passingMarks: z.number().min(0).optional(),
  dueDate: z.string().min(1, "Due date is required"),
  allowLateSubmission: z.boolean().default(false),
  attachments: z
    .array(
      z.object({
        name: z.string(),
        url: z.string(),
        type: z.string(),
        size: z.number(),
      })
    )
    .optional()
    .default([]),
  isPublished: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const courseId = searchParams.get("courseId");
    const search = searchParams.get("search");
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "10");
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (courseId) conditions.push(eq(assignments.courseId, courseId));
    if (search) conditions.push(ilike(assignments.title, `%${search}%`));

    if (authUser.role === "teacher") {
      const [teacher] = await db
        .select()
        .from(teachers)
        .where(eq(teachers.userId, authUser.userId))
        .limit(1);
      if (teacher) {
        const teacherCourses = await db
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.teacherId, teacher.id));
        const courseIds = teacherCourses.map((c) => c.id);
        if (courseIds.length > 0 && !courseId) {
          // Filter to teacher's courses only if no specific courseId requested
        }
        conditions.push(eq(assignments.createdBy, authUser.userId));
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalResult] = await db
      .select({ count: count() })
      .from(assignments)
      .where(whereClause);

    const allAssignments = await db
      .select({
        id: assignments.id,
        courseId: assignments.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        title: assignments.title,
        description: assignments.description,
        totalMarks: assignments.totalMarks,
        passingMarks: assignments.passingMarks,
        dueDate: assignments.dueDate,
        allowLateSubmission: assignments.allowLateSubmission,
        attachments: assignments.attachments,
        isPublished: assignments.isPublished,
        createdBy: assignments.createdBy,
        createdAt: assignments.createdAt,
      })
      .from(assignments)
      .leftJoin(courses, eq(assignments.courseId, courses.id))
      .where(whereClause)
      .orderBy(desc(assignments.createdAt))
      .limit(pageSize)
      .offset(offset);

    // Add submission count for teacher
    const enriched = await Promise.all(
      allAssignments.map(async (a) => {
        const [subCount] = await db
          .select({ count: count() })
          .from(assignmentSubmissions)
          .where(eq(assignmentSubmissions.assignmentId, a.id));
        return { ...a, submissionCount: subCount?.count || 0 };
      })
    );

    return successResponse({
      assignments: enriched,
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
    const parsed = assignmentSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const data = parsed.data;

    const [course] = await db
      .select()
      .from(courses)
      .where(eq(courses.id, data.courseId))
      .limit(1);

    if (!course) return errorResponse("Course not found", 404);

    const [assignment] = await db
      .insert(assignments)
      .values({
        courseId: data.courseId,
        title: data.title,
        description: data.description,
        instructions: data.instructions,
        totalMarks: data.totalMarks.toString(),
        passingMarks: data.passingMarks?.toString(),
        dueDate: new Date(data.dueDate),
        allowLateSubmission: data.allowLateSubmission,
        attachments: data.attachments,
        isPublished: data.isPublished,
        createdBy: authUser.userId,
      })
      .returning();

    return successResponse(assignment, "Assignment created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
