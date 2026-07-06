import { NextRequest } from "next/server";
import { db } from "@/db";
import { quizzes, courses, questions } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  instructions: z.string().optional(),
  totalMarks: z.number().min(1).optional(),
  passingMarks: z.number().min(0).optional(),
  timeLimit: z.number().min(1).optional().nullable(),
  status: z.enum(["draft", "published", "closed"]).optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  negativeMarking: z.boolean().optional(),
  negativeMarkValue: z.number().min(0).optional(),
  randomizeQuestions: z.boolean().optional(),
  showResults: z.boolean().optional(),
  maxAttempts: z.number().min(1).optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const [quiz] = await db
      .select({
        id: quizzes.id,
        courseId: quizzes.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        title: quizzes.title,
        description: quizzes.description,
        instructions: quizzes.instructions,
        totalMarks: quizzes.totalMarks,
        passingMarks: quizzes.passingMarks,
        timeLimit: quizzes.timeLimit,
        status: quizzes.status,
        startDate: quizzes.startDate,
        endDate: quizzes.endDate,
        negativeMarking: quizzes.negativeMarking,
        negativeMarkValue: quizzes.negativeMarkValue,
        randomizeQuestions: quizzes.randomizeQuestions,
        showResults: quizzes.showResults,
        maxAttempts: quizzes.maxAttempts,
        createdBy: quizzes.createdBy,
        createdAt: quizzes.createdAt,
      })
      .from(quizzes)
      .leftJoin(courses, eq(quizzes.courseId, courses.id))
      .where(eq(quizzes.id, id))
      .limit(1);

    if (!quiz) return notFoundResponse("Quiz not found");

    // Get questions (hide correct answers for students)
    const allQuestions = await db
      .select()
      .from(questions)
      .where(eq(questions.quizId, id))
      .orderBy(asc(questions.orderIndex));

    const questionsData =
      authUser.role === "student"
        ? allQuestions.map((q) => ({
            ...q,
            correctAnswer: undefined,
            explanation: undefined,
            options: q.options?.map((o) => ({ id: o.id, text: o.text })),
          }))
        : allQuestions;

    return successResponse({ ...quiz, questions: questionsData });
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

    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.id, id))
      .limit(1);

    if (!quiz) return notFoundResponse("Quiz not found");

    const data = parsed.data;
    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (data.title) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.instructions !== undefined) updateData.instructions = data.instructions;
    if (data.totalMarks) updateData.totalMarks = data.totalMarks.toString();
    if (data.passingMarks !== undefined) updateData.passingMarks = data.passingMarks.toString();
    if (data.timeLimit !== undefined) updateData.timeLimit = data.timeLimit;
    if (data.status) updateData.status = data.status;
    if (data.startDate !== undefined) updateData.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.endDate !== undefined) updateData.endDate = data.endDate ? new Date(data.endDate) : null;
    if (data.negativeMarking !== undefined) updateData.negativeMarking = data.negativeMarking;
    if (data.negativeMarkValue !== undefined) updateData.negativeMarkValue = data.negativeMarkValue.toString();
    if (data.randomizeQuestions !== undefined) updateData.randomizeQuestions = data.randomizeQuestions;
    if (data.showResults !== undefined) updateData.showResults = data.showResults;
    if (data.maxAttempts !== undefined) updateData.maxAttempts = data.maxAttempts;

    await db.update(quizzes).set(updateData).where(eq(quizzes.id, id));

    return successResponse(null, "Quiz updated successfully");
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

    await db.delete(quizzes).where(eq(quizzes.id, id));

    return successResponse(null, "Quiz deleted successfully");
  } catch (error) {
    return handleApiError(error);
  }
}
