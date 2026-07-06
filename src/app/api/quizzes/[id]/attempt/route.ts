import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  quizzes,
  questions,
  quizAttempts,
  students,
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

const startSchema = z.object({});

const submitSchema = z.object({
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  timeSpent: z.number().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);
    const { id } = await params;

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.userId, authUser.userId))
      .limit(1);

    if (!student) return errorResponse("Student not found", 404);

    const attempts = await db
      .select()
      .from(quizAttempts)
      .where(
        and(
          eq(quizAttempts.quizId, id),
          eq(quizAttempts.studentId, student.id)
        )
      );

    return successResponse(attempts);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = requireRole(req, ["student"]);
    const { id } = await params;

    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.id, id))
      .limit(1);

    if (!quiz) return notFoundResponse("Quiz not found");
    if (quiz.status !== "published") return errorResponse("Quiz is not available", 400);

    const now = new Date();
    if (quiz.startDate && now < new Date(quiz.startDate)) {
      return errorResponse("Quiz has not started yet", 400);
    }
    if (quiz.endDate && now > new Date(quiz.endDate)) {
      return errorResponse("Quiz has ended", 400);
    }

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.userId, authUser.userId))
      .limit(1);

    if (!student) return errorResponse("Student profile not found", 404);

    // Check attempt count
    const [attemptCount] = await db
      .select({ count: count() })
      .from(quizAttempts)
      .where(
        and(
          eq(quizAttempts.quizId, id),
          eq(quizAttempts.studentId, student.id)
        )
      );

    const totalAttempts = attemptCount?.count || 0;
    if (quiz.maxAttempts && totalAttempts >= quiz.maxAttempts) {
      return errorResponse(`Maximum attempts (${quiz.maxAttempts}) reached`, 400);
    }

    const [attempt] = await db
      .insert(quizAttempts)
      .values({
        quizId: id,
        studentId: student.id,
        attemptNumber: totalAttempts + 1,
        startedAt: new Date(),
      })
      .returning();

    return successResponse(attempt, "Quiz started", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = requireRole(req, ["student"]);
    const { id: quizId } = await params;

    const { searchParams } = new URL(req.url);
    const attemptId = searchParams.get("attemptId");

    if (!attemptId) return errorResponse("attemptId is required", 400);

    const body = await req.json();
    const parsed = submitSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [attempt] = await db
      .select()
      .from(quizAttempts)
      .where(eq(quizAttempts.id, attemptId))
      .limit(1);

    if (!attempt) return notFoundResponse("Attempt not found");
    if (attempt.isCompleted) return errorResponse("Attempt already submitted", 400);

    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.id, quizId))
      .limit(1);

    if (!quiz) return notFoundResponse("Quiz not found");

    // Calculate score
    const allQuestions = await db
      .select()
      .from(questions)
      .where(eq(questions.quizId, quizId));

    let score = 0;
    const answers = parsed.data.answers;

    for (const q of allQuestions) {
      const studentAnswer = answers[q.id];
      const marks = parseFloat(q.marks || "1");

      if (q.type === "mcq" || q.type === "true_false") {
        if (q.options) {
          const correctOption = q.options.find((o) => o.isCorrect);
          if (correctOption && studentAnswer === correctOption.id) {
            score += marks;
          } else if (quiz.negativeMarking && studentAnswer) {
            score -= parseFloat(quiz.negativeMarkValue || "0");
          }
        } else if (q.correctAnswer) {
          if (studentAnswer === q.correctAnswer) {
            score += marks;
          }
        }
      } else if (q.type === "short_answer") {
        // Short answers need manual grading, skip auto-scoring
      }
    }

    const totalMarks = parseFloat(quiz.totalMarks || "100");
    const passingMarks = parseFloat(quiz.passingMarks || "50");
    const isPassed = score >= passingMarks;

    await db
      .update(quizAttempts)
      .set({
        answers,
        score: score.toString(),
        totalMarks: totalMarks.toString(),
        isPassed,
        submittedAt: new Date(),
        timeSpent: parsed.data.timeSpent,
        isCompleted: true,
      })
      .where(eq(quizAttempts.id, attemptId));

    return successResponse(
      {
        score,
        totalMarks,
        isPassed,
        percentage: ((score / totalMarks) * 100).toFixed(1),
      },
      "Quiz submitted successfully"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
