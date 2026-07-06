import { NextRequest } from "next/server";
import { db } from "@/db";
import { questions, quizzes } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";

const questionSchema = z.object({
  type: z.enum(["mcq", "true_false", "short_answer"]),
  questionText: z.string().min(1),
  options: z.array(z.object({
    id: z.string(),
    text: z.string(),
    isCorrect: z.boolean(),
  })).optional(),
  correctAnswer: z.string().optional(),
  marks: z.number().min(0.5).default(1),
  explanation: z.string().optional(),
  orderIndex: z.number().default(0),
});

const bulkSchema = z.object({
  questions: z.array(questionSchema),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin", "teacher"]);
    const { id } = await params;

    const allQuestions = await db
      .select()
      .from(questions)
      .where(eq(questions.quizId, id))
      .orderBy(asc(questions.orderIndex));

    return successResponse(allQuestions);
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

    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.id, id))
      .limit(1);

    if (!quiz) return notFoundResponse("Quiz not found");

    const body = await req.json();

    // Handle bulk or single
    if (body.questions) {
      const parsed = bulkSchema.safeParse(body);
      if (!parsed.success) {
        return errorResponse("Validation failed", 400, parsed.error.flatten());
      }

      // Delete existing and re-insert
      await db.delete(questions).where(eq(questions.quizId, id));

      const inserted = await db
        .insert(questions)
        .values(
          parsed.data.questions.map((q, idx) => ({
            quizId: id,
            type: q.type,
            questionText: q.questionText,
            options: q.options?.map((o) => ({
              id: o.id || uuidv4(),
              text: o.text,
              isCorrect: o.isCorrect,
            })),
            correctAnswer: q.correctAnswer,
            marks: q.marks.toString(),
            explanation: q.explanation,
            orderIndex: q.orderIndex || idx,
          }))
        )
        .returning();

      return successResponse(inserted, "Questions saved successfully");
    }

    const parsed = questionSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [question] = await db
      .insert(questions)
      .values({
        quizId: id,
        type: parsed.data.type,
        questionText: parsed.data.questionText,
        options: parsed.data.options,
        correctAnswer: parsed.data.correctAnswer,
        marks: parsed.data.marks.toString(),
        explanation: parsed.data.explanation,
        orderIndex: parsed.data.orderIndex,
      })
      .returning();

    return successResponse(question, "Question added successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
