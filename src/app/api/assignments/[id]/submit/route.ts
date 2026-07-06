import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  assignments,
  assignmentSubmissions,
  students,
} from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const submitSchema = z.object({
  submittedFiles: z.array(
    z.object({
      name: z.string(),
      url: z.string(),
      type: z.string(),
      size: z.number(),
    })
  ).min(1, "At least one file is required"),
  comments: z.string().optional(),
});

const gradeSchema = z.object({
  marks: z.number().min(0),
  feedback: z.string().optional(),
  status: z.enum(["approved", "rejected"]),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = requireRole(req, ["student"]);
    const { id } = await params;

    const body = await req.json();
    const parsed = submitSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [assignment] = await db
      .select()
      .from(assignments)
      .where(eq(assignments.id, id))
      .limit(1);

    if (!assignment) return notFoundResponse("Assignment not found");
    if (!assignment.isPublished) return errorResponse("Assignment is not available", 400);

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.userId, authUser.userId))
      .limit(1);

    if (!student) return errorResponse("Student profile not found", 404);

    const isLate = new Date() > new Date(assignment.dueDate);
    if (isLate && !assignment.allowLateSubmission) {
      return errorResponse("Submission deadline has passed", 400);
    }

    // Check if already submitted
    const [existing] = await db
      .select()
      .from(assignmentSubmissions)
      .where(
        and(
          eq(assignmentSubmissions.assignmentId, id),
          eq(assignmentSubmissions.studentId, student.id)
        )
      )
      .limit(1);

    if (existing) {
      // Update existing submission
      await db
        .update(assignmentSubmissions)
        .set({
          submittedFiles: parsed.data.submittedFiles,
          comments: parsed.data.comments,
          isLate,
          assignmentStatus: "submitted",
          status: "pending",
          submittedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(assignmentSubmissions.id, existing.id));

      return successResponse(null, "Assignment resubmitted successfully");
    }

    const [submission] = await db
      .insert(assignmentSubmissions)
      .values({
        assignmentId: id,
        studentId: student.id,
        submittedFiles: parsed.data.submittedFiles,
        comments: parsed.data.comments,
        isLate,
        assignmentStatus: "submitted",
        status: "pending",
      })
      .returning();

    return successResponse(submission, "Assignment submitted successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = requireRole(req, ["teacher", "admin"]);
    const { id: assignmentId } = await params;

    const { searchParams } = new URL(req.url);
    const submissionId = searchParams.get("submissionId");

    if (!submissionId) return errorResponse("submissionId is required", 400);

    const body = await req.json();
    const parsed = gradeSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [submission] = await db
      .select()
      .from(assignmentSubmissions)
      .where(eq(assignmentSubmissions.id, submissionId))
      .limit(1);

    if (!submission) return notFoundResponse("Submission not found");

    await db
      .update(assignmentSubmissions)
      .set({
        marks: parsed.data.marks.toString(),
        feedback: parsed.data.feedback,
        status: parsed.data.status,
        assignmentStatus: "graded",
        gradedAt: new Date(),
        gradedBy: authUser.userId,
        updatedAt: new Date(),
      })
      .where(eq(assignmentSubmissions.id, submissionId));

    return successResponse(null, "Submission graded successfully");
  } catch (error) {
    return handleApiError(error);
  }
}
