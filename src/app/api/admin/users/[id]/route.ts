import { NextRequest } from "next/server";
import { db } from "@/db";
import { users, teachers, students } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole, hashPassword } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const updateSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  bio: z.string().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).optional(),
  departmentId: z.string().uuid().optional().nullable(),
  qualification: z.string().optional(),
  specialization: z.string().optional(),
  officeHours: z.string().optional(),
  semester: z.number().min(1).max(8).optional(),
  batch: z.string().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin"]);
    const { id } = await params;

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        firstName: users.firstName,
        lastName: users.lastName,
        avatar: users.avatar,
        phone: users.phone,
        bio: users.bio,
        isActive: users.isActive,
        lastLogin: users.lastLogin,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) return notFoundResponse("User not found");

    let profile = null;
    if (user.role === "teacher") {
      const [teacher] = await db
        .select()
        .from(teachers)
        .where(eq(teachers.userId, id))
        .limit(1);
      profile = teacher;
    } else if (user.role === "student") {
      const [student] = await db
        .select()
        .from(students)
        .where(eq(students.userId, id))
        .limit(1);
      profile = student;
    }

    return successResponse({ ...user, profile });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin"]);
    const { id } = await params;

    const body = await req.json();
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const data = parsed.data;

    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!user) return notFoundResponse("User not found");

    const updateData: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (data.firstName) updateData.firstName = data.firstName;
    if (data.lastName) updateData.lastName = data.lastName;
    if (data.email) updateData.email = data.email.toLowerCase();
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.bio !== undefined) updateData.bio = data.bio;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;
    if (data.password) updateData.password = await hashPassword(data.password);

    await db.update(users).set(updateData).where(eq(users.id, id));

    if (user.role === "teacher") {
      const teacherUpdate: Partial<typeof teachers.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (data.departmentId !== undefined) teacherUpdate.departmentId = data.departmentId;
      if (data.qualification !== undefined) teacherUpdate.qualification = data.qualification;
      if (data.specialization !== undefined) teacherUpdate.specialization = data.specialization;
      if (data.officeHours !== undefined) teacherUpdate.officeHours = data.officeHours;

      await db.update(teachers).set(teacherUpdate).where(eq(teachers.userId, id));
    } else if (user.role === "student") {
      const studentUpdate: Partial<typeof students.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (data.departmentId !== undefined) studentUpdate.departmentId = data.departmentId;
      if (data.semester !== undefined) studentUpdate.semester = data.semester;
      if (data.batch !== undefined) studentUpdate.batch = data.batch;

      await db.update(students).set(studentUpdate).where(eq(students.userId, id));
    }

    return successResponse(null, "User updated successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requireRole(req, ["admin"]);
    const { id } = await params;

    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!user) return notFoundResponse("User not found");

    await db.delete(users).where(eq(users.id, id));

    return successResponse(null, "User deleted successfully");
  } catch (error) {
    return handleApiError(error);
  }
}
