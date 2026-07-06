import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  users,
  courses,
  enrollments,
  assignments,
  quizzes,
  assignmentSubmissions,
  departments,
} from "@/db/schema";
import { eq, count, desc } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { successResponse, handleApiError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    requireRole(req, ["admin"]);

    const [totalStudents] = await db
      .select({ count: count() })
      .from(users)
      .where(eq(users.role, "student"));

    const [totalTeachers] = await db
      .select({ count: count() })
      .from(users)
      .where(eq(users.role, "teacher"));

    const [totalCourses] = await db.select({ count: count() }).from(courses);

    const [totalDepartments] = await db
      .select({ count: count() })
      .from(departments);

    const [totalEnrollments] = await db
      .select({ count: count() })
      .from(enrollments);

    const [totalAssignments] = await db
      .select({ count: count() })
      .from(assignments);

    const [totalQuizzes] = await db.select({ count: count() }).from(quizzes);

    const [pendingSubmissions] = await db
      .select({ count: count() })
      .from(assignmentSubmissions)
      .where(eq(assignmentSubmissions.status, "pending"));

    // Recent users
    const recentUsers = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        role: users.role,
        avatar: users.avatar,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(5);

    // Recent courses
    const recentCourses = await db
      .select({
        id: courses.id,
        name: courses.name,
        code: courses.code,
        status: courses.status,
        createdAt: courses.createdAt,
      })
      .from(courses)
      .orderBy(desc(courses.createdAt))
      .limit(5);

    return successResponse({
      stats: {
        totalStudents: totalStudents?.count || 0,
        totalTeachers: totalTeachers?.count || 0,
        totalCourses: totalCourses?.count || 0,
        totalDepartments: totalDepartments?.count || 0,
        totalEnrollments: totalEnrollments?.count || 0,
        totalAssignments: totalAssignments?.count || 0,
        totalQuizzes: totalQuizzes?.count || 0,
        pendingSubmissions: pendingSubmissions?.count || 0,
      },
      recentUsers,
      recentCourses,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
