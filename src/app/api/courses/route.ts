import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  courses,
  teachers,
  departments,
  users,
  enrollments,
  students,
} from "@/db/schema";
import { eq, ilike, or, and, desc, count } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const courseSchema = z.object({
  name: z.string().min(1, "Course name is required"),
  code: z.string().min(1, "Course code is required"),
  description: z.string().optional(),
  departmentId: z.string().uuid().optional().nullable(),
  teacherId: z.string().uuid().optional().nullable(),
  credits: z.number().min(1).max(6).optional(),
  semester: z.number().min(1).max(8).optional(),
  maxStudents: z.number().min(1).optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  syllabus: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search");
    const departmentId = searchParams.get("departmentId");
    const semester = searchParams.get("semester");
    const status = searchParams.get("status");
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "10");
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (search) {
      conditions.push(
        or(
          ilike(courses.name, `%${search}%`),
          ilike(courses.code, `%${search}%`)
        )
      );
    }
    if (departmentId) conditions.push(eq(courses.departmentId, departmentId));
    if (semester) conditions.push(eq(courses.semester, parseInt(semester)));
    if (status) conditions.push(eq(courses.status, status as "active" | "inactive" | "archived"));

    // If teacher, only show their courses
    if (authUser?.role === "teacher") {
      const [teacher] = await db
        .select()
        .from(teachers)
        .where(eq(teachers.userId, authUser.userId))
        .limit(1);
      if (teacher) conditions.push(eq(courses.teacherId, teacher.id));
    }

    // If student, only show enrolled courses
    if (authUser?.role === "student") {
      const [student] = await db
        .select()
        .from(students)
        .where(eq(students.userId, authUser.userId))
        .limit(1);

      if (student) {
        const enrolledCourseIds = await db
          .select({ courseId: enrollments.courseId })
          .from(enrollments)
          .where(and(eq(enrollments.studentId, student.id), eq(enrollments.isActive, true)));

        const ids = enrolledCourseIds.map((e) => e.courseId);
        if (ids.length === 0) {
          return successResponse({ courses: [], total: 0, page, pageSize, totalPages: 0 });
        }
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalResult] = await db
      .select({ count: count() })
      .from(courses)
      .where(whereClause);

    const allCourses = await db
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
      .where(whereClause)
      .orderBy(desc(courses.createdAt))
      .limit(pageSize)
      .offset(offset);

    return successResponse({
      courses: allCourses,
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
    requireRole(req, ["admin", "teacher"]);

    const body = await req.json();
    const parsed = courseSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [existing] = await db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.code, parsed.data.code.toUpperCase()))
      .limit(1);

    if (existing) {
      return errorResponse("Course code already exists", 400);
    }

    const [course] = await db
      .insert(courses)
      .values({
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        description: parsed.data.description,
        departmentId: parsed.data.departmentId,
        teacherId: parsed.data.teacherId,
        credits: parsed.data.credits || 3,
        semester: parsed.data.semester,
        maxStudents: parsed.data.maxStudents || 50,
        startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
        endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
        syllabus: parsed.data.syllabus,
      })
      .returning();

    return successResponse(course, "Course created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
