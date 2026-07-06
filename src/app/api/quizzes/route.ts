import { NextRequest } from "next/server";
import { db } from "@/db";
import { quizzes, courses, questions, quizAttempts, teachers, students } from "@/db/schema";
import { eq, and, desc, count, ilike } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const quizSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().optional(),
  instructions: z.string().optional(),
  totalMarks: z.number().min(1).default(100),
  passingMarks: z.number().min(0).optional(),
  timeLimit: z.number().min(1).optional(),
  status: z.enum(["draft", "published", "closed"]).default("draft"),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  negativeMarking: z.boolean().default(false),
  negativeMarkValue: z.number().min(0).default(0),
  randomizeQuestions: z.boolean().default(false),
  showResults: z.boolean().default(true),
  maxAttempts: z.number().min(1).default(1),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const courseId = searchParams.get("courseId");
    const status = searchParams.get("status");
    const search = searchParams.get("search");
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "10");
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (courseId) conditions.push(eq(quizzes.courseId, courseId));
    if (status) conditions.push(eq(quizzes.status, status as "draft" | "published" | "closed"));
    if (search) conditions.push(ilike(quizzes.title, `%${search}%`));

    if (authUser.role === "teacher") {
      conditions.push(eq(quizzes.createdBy, authUser.userId));
    }

    if (authUser.role === "student") {
      conditions.push(eq(quizzes.status, "published"));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalResult] = await db
      .select({ count: count() })
      .from(quizzes)
      .where(whereClause);

    const allQuizzes = await db
      .select({
        id: quizzes.id,
        courseId: quizzes.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        title: quizzes.title,
        description: quizzes.description,
        totalMarks: quizzes.totalMarks,
        passingMarks: quizzes.passingMarks,
        timeLimit: quizzes.timeLimit,
        status: quizzes.status,
        startDate: quizzes.startDate,
        endDate: quizzes.endDate,
        negativeMarking: quizzes.negativeMarking,
        randomizeQuestions: quizzes.randomizeQuestions,
        maxAttempts: quizzes.maxAttempts,
        showResults: quizzes.showResults,
        createdBy: quizzes.createdBy,
        createdAt: quizzes.createdAt,
      })
      .from(quizzes)
      .leftJoin(courses, eq(quizzes.courseId, courses.id))
      .where(whereClause)
      .orderBy(desc(quizzes.createdAt))
      .limit(pageSize)
      .offset(offset);

    const enriched = await Promise.all(
      allQuizzes.map(async (q) => {
        const [qCount] = await db
          .select({ count: count() })
          .from(questions)
          .where(eq(questions.quizId, q.id));
        const [aCount] = await db
          .select({ count: count() })
          .from(quizAttempts)
          .where(eq(quizAttempts.quizId, q.id));
        return {
          ...q,
          questionCount: qCount?.count || 0,
          attemptCount: aCount?.count || 0,
        };
      })
    );

    return successResponse({
      quizzes: enriched,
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
    const parsed = quizSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const data = parsed.data;

    const [quiz] = await db
      .insert(quizzes)
      .values({
        courseId: data.courseId,
        title: data.title,
        description: data.description,
        instructions: data.instructions,
        totalMarks: data.totalMarks.toString(),
        passingMarks: data.passingMarks?.toString(),
        timeLimit: data.timeLimit,
        status: data.status,
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
        negativeMarking: data.negativeMarking,
        negativeMarkValue: data.negativeMarkValue.toString(),
        randomizeQuestions: data.randomizeQuestions,
        showResults: data.showResults,
        maxAttempts: data.maxAttempts,
        createdBy: authUser.userId,
      })
      .returning();

    return successResponse(quiz, "Quiz created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
