import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  courses,
  teachers,
  departments,
  users,
  enrollments,
  students,
  assignments,
  quizzes,
  notes,
} from "@/db/schema";
import { eq, and, count } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  code: z.string().optional(),
  description: z.string().optional(),
  departmentId: z.string().uuid().optional().nullable(),
  teacherId: z.string().uuid().optional().nullable(),
  credits: z.number().min(1).max(6).optional(),
  semester: z.number().min(1).max(8).optional(),
  status: z.enum(["active", "inactive", "archived"]).optional(),
  maxStudents: z.number().min(1).optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  syllabus: z.string().optional(),
  thumbnail: z.string().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authUser = getUserFromRequest(req);

    const [course] = await db
      .select({
        id: courses.id,
        name: courses.name,
        code: courses.code,
        description: courses.description,
        credits: courses.credits,
        semester: courses.semester,
        status: courses.status,
        thumbnail: courses.thumbnail,
        maxStudents: courses.maxStudents,
        startDate: courses.startDate,
        endDate: courses.endDate,
        syllabus: courses.syllabus,
        departmentId: courses.departmentId,
        departmentName: departments.name,
        teacherId: courses.teacherId,
        teacherFirstName: users.firstName,
        teacherLastName: users.lastName,
        teacherAvatar: users.avatar,
        createdAt: courses.createdAt,
      })
      .from(courses)
      .leftJoin(departments, eq(courses.departmentId, departments.id))
      .leftJoin(teachers, eq(courses.teacherId, teachers.id))
      .leftJoin(users, eq(teachers.userId, users.id))
      .where(eq(courses.id, id))
      .limit(1);

    if (!course) return notFoundResponse("Course not found");

    const [enrollmentCount] = await db
      .select({ count: count() })
      .from(enrollments)
      .where(and(eq(enrollments.courseId, id), eq(enrollments.isActive, true)));

    const [assignmentCount] = await db
      .select({ count: count() })
      .from(assignments)
      .where(eq(assignments.courseId, id));

    const [quizCount] = await db
      .select({ count: count() })
      .from(quizzes)
      .where(eq(quizzes.courseId, id));

    const [noteCount] = await db
      .select({ count: count() })
      .from(notes)
      .where(eq(notes.courseId, id));

    return successResponse({
      ...course,
      enrollmentCount: enrollmentCount?.count || 0,
      assignmentCount: assignmentCount?.count || 0,
      quizCount: quizCount?.count || 0,
      noteCount: noteCount?.count || 0,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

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

    const [course] = await db
      .select()
      .from(courses)
      .where(eq(courses.id, id))
      .limit(1);

    if (!course) return notFoundResponse("Course not found");

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name) updateData.name = parsed.data.name;
    if (parsed.data.code) updateData.code = parsed.data.code.toUpperCase();
    if (parsed.data.description !== undefined) updateData.description = parsed.data.description;
    if (parsed.data.departmentId !== undefined) updateData.departmentId = parsed.data.departmentId;
    if (parsed.data.teacherId !== undefined) updateData.teacherId = parsed.data.teacherId;
    if (parsed.data.credits) updateData.credits = parsed.data.credits;
    if (parsed.data.semester) updateData.semester = parsed.data.semester;
    if (parsed.data.status) updateData.status = parsed.data.status;
    if (parsed.data.maxStudents) updateData.maxStudents = parsed.data.maxStudents;
    if (parsed.data.startDate !== undefined) updateData.startDate = parsed.data.startDate ? new Date(parsed.data.startDate) : null;
    if (parsed.data.endDate !== undefined) updateData.endDate = parsed.data.endDate ? new Date(parsed.data.endDate) : null;
    if (parsed.data.syllabus !== undefined) updateData.syllabus = parsed.data.syllabus;
    if (parsed.data.thumbnail !== undefined) updateData.thumbnail = parsed.data.thumbnail;

    await db.update(courses).set(updateData).where(eq(courses.id, id));

    return successResponse(null, "Course updated successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin"]);
    const { id } = await params;

    const [course] = await db
      .select()
      .from(courses)
      .where(eq(courses.id, id))
      .limit(1);

    if (!course) return notFoundResponse("Course not found");

    await db.delete(courses).where(eq(courses.id, id));

    return successResponse(null, "Course deleted successfully");
  } catch (error) {
    return handleApiError(error);
  }
}
