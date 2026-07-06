import { NextRequest } from "next/server";
import { db } from "@/db";
import { courses, enrollments, students, users } from "@/db/schema";
import { eq, and, count } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const enrollSchema = z.object({
  studentIds: z.array(z.string().uuid()).min(1),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const enrolledStudents = await db
      .select({
        enrollmentId: enrollments.id,
        studentId: students.id,
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        avatar: users.avatar,
        studentNumber: students.studentId,
        semester: students.semester,
        batch: students.batch,
        enrolledAt: enrollments.enrolledAt,
        grade: enrollments.grade,
      })
      .from(enrollments)
      .innerJoin(students, eq(enrollments.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .where(and(eq(enrollments.courseId, id), eq(enrollments.isActive, true)));

    return successResponse(enrolledStudents);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin", "teacher"]);
    const { id } = await params;

    const body = await req.json();
    const parsed = enrollSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [course] = await db
      .select()
      .from(courses)
      .where(eq(courses.id, id))
      .limit(1);

    if (!course) return notFoundResponse("Course not found");

    const results = [];

    for (const studentId of parsed.data.studentIds) {
      const [existing] = await db
        .select()
        .from(enrollments)
        .where(
          and(eq(enrollments.courseId, id), eq(enrollments.studentId, studentId))
        )
        .limit(1);

      if (existing) {
        // Reactivate if inactive
        if (!existing.isActive) {
          await db
            .update(enrollments)
            .set({ isActive: true })
            .where(eq(enrollments.id, existing.id));
          results.push({ studentId, status: "reactivated" });
        } else {
          results.push({ studentId, status: "already_enrolled" });
        }
      } else {
        await db.insert(enrollments).values({
          courseId: id,
          studentId,
        });
        results.push({ studentId, status: "enrolled" });
      }
    }

    return successResponse(results, "Enrollment processed successfully");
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

    const { searchParams } = new URL(req.url);
    const studentId = searchParams.get("studentId");

    if (!studentId) {
      return errorResponse("studentId is required", 400);
    }

    await db
      .update(enrollments)
      .set({ isActive: false })
      .where(
        and(eq(enrollments.courseId, id), eq(enrollments.studentId, studentId))
      );

    return successResponse(null, "Student unenrolled successfully");
  } catch (error) {
    return handleApiError(error);
  }
}
