import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  grades,
  students,
  users,
  courses,
  enrollments,
  assignmentSubmissions,
  assignments,
  quizAttempts,
  quizzes,
} from "@/db/schema";
import { eq, and, avg } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { calculateGrade } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const courseId = searchParams.get("courseId");
    const studentId = searchParams.get("studentId");

    const conditions = [];
    if (courseId) conditions.push(eq(grades.courseId, courseId));
    if (studentId) conditions.push(eq(grades.studentId, studentId));

    // Student can only see their own grades
    if (authUser.role === "student") {
      const [student] = await db
        .select()
        .from(students)
        .where(eq(students.userId, authUser.userId))
        .limit(1);
      if (student) conditions.push(eq(grades.studentId, student.id));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const allGrades = await db
      .select({
        id: grades.id,
        studentId: grades.studentId,
        studentFirstName: users.firstName,
        studentLastName: users.lastName,
        studentNumber: students.studentId,
        courseId: grades.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        assignmentMarks: grades.assignmentMarks,
        quizMarks: grades.quizMarks,
        attendanceMarks: grades.attendanceMarks,
        totalMarks: grades.totalMarks,
        grade: grades.grade,
        gpa: grades.gpa,
        remarks: grades.remarks,
        createdAt: grades.createdAt,
        updatedAt: grades.updatedAt,
      })
      .from(grades)
      .innerJoin(students, eq(grades.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .innerJoin(courses, eq(grades.courseId, courses.id))
      .where(whereClause);

    return successResponse(allGrades);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    requireRole(req, ["admin", "teacher"]);

    const body = await req.json();
    const { courseId, studentId } = body;

    if (!courseId || !studentId) {
      return errorResponse("courseId and studentId are required", 400);
    }

    // Calculate from submissions
    const submissionsData = await db
      .select({
        marks: assignmentSubmissions.marks,
        totalMarks: assignments.totalMarks,
      })
      .from(assignmentSubmissions)
      .innerJoin(assignments, eq(assignmentSubmissions.assignmentId, assignments.id))
      .where(
        and(
          eq(assignmentSubmissions.studentId, studentId),
          eq(assignments.courseId, courseId),
          eq(assignmentSubmissions.assignmentStatus, "graded")
        )
      );

    let assignmentScore = 0;
    let assignmentTotal = 0;
    for (const sub of submissionsData) {
      if (sub.marks) assignmentScore += parseFloat(sub.marks);
      if (sub.totalMarks) assignmentTotal += parseFloat(sub.totalMarks);
    }

    const assignmentPercentage = assignmentTotal > 0
      ? (assignmentScore / assignmentTotal) * 100
      : 0;

    // Quiz marks
    const courseQuizzes = await db
      .select({ id: quizzes.id, totalMarks: quizzes.totalMarks })
      .from(quizzes)
      .where(eq(quizzes.courseId, courseId));

    let quizScore = 0;
    let quizTotal = 0;
    for (const quiz of courseQuizzes) {
      const [bestAttempt] = await db
        .select()
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.studentId, studentId),
            eq(quizAttempts.isCompleted, true)
          )
        )
        .orderBy(quizAttempts.score)
        .limit(1);

      if (bestAttempt?.score) quizScore += parseFloat(bestAttempt.score);
      if (quiz.totalMarks) quizTotal += parseFloat(quiz.totalMarks);
    }

    const quizPercentage = quizTotal > 0 ? (quizScore / quizTotal) * 100 : 0;

    // Weighted total (assignments 60%, quizzes 40%)
    const totalPercentage = (assignmentPercentage * 0.6) + (quizPercentage * 0.4);
    const letterGrade = calculateGrade(totalPercentage);

    // Upsert grade
    const [existing] = await db
      .select()
      .from(grades)
      .where(and(eq(grades.courseId, courseId), eq(grades.studentId, studentId)))
      .limit(1);

    if (existing) {
      await db
        .update(grades)
        .set({
          assignmentMarks: assignmentPercentage.toFixed(2),
          quizMarks: quizPercentage.toFixed(2),
          totalMarks: totalPercentage.toFixed(2),
          grade: letterGrade,
          updatedAt: new Date(),
        })
        .where(eq(grades.id, existing.id));
    } else {
      await db.insert(grades).values({
        courseId,
        studentId,
        assignmentMarks: assignmentPercentage.toFixed(2),
        quizMarks: quizPercentage.toFixed(2),
        totalMarks: totalPercentage.toFixed(2),
        grade: letterGrade,
      });
    }

    return successResponse(
      { assignmentPercentage, quizPercentage, totalPercentage, grade: letterGrade },
      "Grades calculated and saved"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
