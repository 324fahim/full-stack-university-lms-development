import { NextRequest } from "next/server";
import { db } from "@/db";
import { attendance, students, users, courses } from "@/db/schema";
import { eq, and, desc, between } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const attendanceSchema = z.object({
  courseId: z.string().uuid(),
  date: z.string(),
  records: z.array(
    z.object({
      studentId: z.string().uuid(),
      status: z.enum(["present", "absent", "late", "excused"]),
      remarks: z.string().optional(),
    })
  ),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const courseId = searchParams.get("courseId");
    const studentId = searchParams.get("studentId");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    if (!courseId) return errorResponse("courseId is required", 400);

    const conditions = [eq(attendance.courseId, courseId)];
    if (studentId) conditions.push(eq(attendance.studentId, studentId));
    if (startDate && endDate) {
      conditions.push(
        between(
          attendance.date,
          new Date(startDate),
          new Date(endDate)
        )
      );
    }

    const records = await db
      .select({
        id: attendance.id,
        courseId: attendance.courseId,
        studentId: attendance.studentId,
        studentFirstName: users.firstName,
        studentLastName: users.lastName,
        studentEmail: users.email,
        studentNumber: students.studentId,
        date: attendance.date,
        status: attendance.status,
        remarks: attendance.remarks,
        createdAt: attendance.createdAt,
      })
      .from(attendance)
      .innerJoin(students, eq(attendance.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .where(and(...conditions))
      .orderBy(desc(attendance.date));

    return successResponse(records);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = requireRole(req, ["teacher", "admin"]);

    const body = await req.json();
    const parsed = attendanceSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const { courseId, date, records } = parsed.data;
    const attendanceDate = new Date(date);

    // Delete existing records for this date/course
    const existingRecords = await db
      .select()
      .from(attendance)
      .where(
        and(
          eq(attendance.courseId, courseId),
          between(
            attendance.date,
            new Date(attendanceDate.setHours(0, 0, 0, 0)),
            new Date(attendanceDate.setHours(23, 59, 59, 999))
          )
        )
      );

    for (const rec of existingRecords) {
      await db.delete(attendance).where(eq(attendance.id, rec.id));
    }

    // Insert new records
    const inserted = await db
      .insert(attendance)
      .values(
        records.map((r) => ({
          courseId,
          studentId: r.studentId,
          date: new Date(date),
          status: r.status,
          remarks: r.remarks,
          markedBy: authUser.userId,
        }))
      )
      .returning();

    return successResponse(inserted, "Attendance recorded successfully");
  } catch (error) {
    return handleApiError(error);
  }
}
