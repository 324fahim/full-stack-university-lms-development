import { NextRequest } from "next/server";
import { db } from "@/db";
import { assignments, courses, assignmentSubmissions, students, users } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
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
  dueDate: z.string().optional(),
  allowLateSubmission: z.boolean().optional(),
  attachments: z.array(z.object({
    name: z.string(),
    url: z.string(),
    type: z.string(),
    size: z.number(),
  })).optional(),
  isPublished: z.boolean().optional(),
});

interface SubmissionRow {
  id: string;
  studentId: string;
  studentFirstName: string;
  studentLastName: string;
  studentEmail: string;
  studentNumber: string | null;
  status: string;
  assignmentStatus: string;
  marks: string | null;
  feedback: string | null;
  submittedFiles: unknown;
  isLate: boolean;
  submittedAt: Date;
  gradedAt: Date | null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const [assignment] = await db
      .select({
        id: assignments.id,
        courseId: assignments.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        title: assignments.title,
        description: assignments.description,
        instructions: assignments.instructions,
        totalMarks: assignments.totalMarks,
        passingMarks: assignments.passingMarks,
        dueDate: assignments.dueDate,
        allowLateSubmission: assignments.allowLateSubmission,
        attachments: assignments.attachments,
        isPublished: assignments.isPublished,
        createdBy: assignments.createdBy,
        createdAt: assignments.createdAt,
        updatedAt: assignments.updatedAt,
      })
      .from(assignments)
      .leftJoin(courses, eq(assignments.courseId, courses.id))
      .where(eq(assignments.id, id))
      .limit(1);

    if (!assignment) return notFoundResponse("Assignment not found");

    let submissionsData: SubmissionRow[] = [];
    if (authUser.role === "teacher" || authUser.role === "admin") {
      submissionsData = await db
        .select({
          id: assignmentSubmissions.id,
          studentId: assignmentSubmissions.studentId,
          studentFirstName: users.firstName,
          studentLastName: users.lastName,
          studentEmail: users.email,
          studentNumber: students.studentId,
          status: assignmentSubmissions.status,
          assignmentStatus: assignmentSubmissions.assignmentStatus,
          marks: assignmentSubmissions.marks,
          feedback: assignmentSubmissions.feedback,
          submittedFiles: assignmentSubmissions.submittedFiles,
          isLate: assignmentSubmissions.isLate,
          submittedAt: assignmentSubmissions.submittedAt,
          gradedAt: assignmentSubmissions.gradedAt,
        })
        .from(assignmentSubmissions)
        .innerJoin(students, eq(assignmentSubmissions.studentId, students.id))
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(assignmentSubmissions.assignmentId, id))
        .orderBy(desc(assignmentSubmissions.submittedAt));
    }

    return successResponse({ ...assignment, submissions: submissionsData });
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

    const [assignment] = await db
      .select()
      .from(assignments)
      .where(eq(assignments.id, id))
      .limit(1);

    if (!assignment) return notFoundResponse("Assignment not found");

    const data = parsed.data;
    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (data.title) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.instructions !== undefined) updateData.instructions = data.instructions;
    if (data.totalMarks) updateData.totalMarks = data.totalMarks.toString();
    if (data.passingMarks !== undefined) updateData.passingMarks = data.passingMarks.toString();
    if (data.dueDate) updateData.dueDate = new Date(data.dueDate);
    if (data.allowLateSubmission !== undefined) updateData.allowLateSubmission = data.allowLateSubmission;
    if (data.attachments !== undefined) updateData.attachments = data.attachments;
    if (data.isPublished !== undefined) updateData.isPublished = data.isPublished;

    await db.update(assignments).set(updateData).where(eq(assignments.id, id));

    return successResponse(null, "Assignment updated successfully");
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

    await db.delete(assignments).where(eq(assignments.id, id));

    return successResponse(null, "Assignment deleted successfully");
  } catch (error) {
    return handleApiError(error);
  }
}
