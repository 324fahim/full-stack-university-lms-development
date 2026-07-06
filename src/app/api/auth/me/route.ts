import { NextRequest } from "next/server";
import { db } from "@/db";
import { users, teachers, students, departments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  unauthorizedResponse,
  errorResponse,
} from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return unauthorizedResponse();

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
      })
      .from(users)
      .where(eq(users.id, authUser.userId))
      .limit(1);

    if (!user) return unauthorizedResponse("User not found");

    let profile = null;

    if (user.role === "teacher") {
      const [teacher] = await db
        .select({
          id: teachers.id,
          employeeId: teachers.employeeId,
          qualification: teachers.qualification,
          specialization: teachers.specialization,
          officeHours: teachers.officeHours,
          departmentId: teachers.departmentId,
          departmentName: departments.name,
        })
        .from(teachers)
        .leftJoin(departments, eq(teachers.departmentId, departments.id))
        .where(eq(teachers.userId, user.id))
        .limit(1);
      profile = teacher || null;
    } else if (user.role === "student") {
      const [student] = await db
        .select({
          id: students.id,
          studentId: students.studentId,
          semester: students.semester,
          batch: students.batch,
          gpa: students.gpa,
          departmentId: students.departmentId,
          departmentName: departments.name,
        })
        .from(students)
        .leftJoin(departments, eq(students.departmentId, departments.id))
        .where(eq(students.userId, user.id))
        .limit(1);
      profile = student || null;
    }

    return successResponse({ ...user, profile });
  } catch (error) {
    console.error("Me error:", error);
    return errorResponse("Internal server error", 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return unauthorizedResponse();

    const body = await req.json();
    const { firstName, lastName, phone, bio, avatar } = body;

    await db
      .update(users)
      .set({
        ...(firstName && { firstName }),
        ...(lastName && { lastName }),
        ...(phone !== undefined && { phone }),
        ...(bio !== undefined && { bio }),
        ...(avatar !== undefined && { avatar }),
        updatedAt: new Date(),
      })
      .where(eq(users.id, authUser.userId));

    if (authUser.role === "teacher") {
      const { qualification, specialization, officeHours } = body;
      await db
        .update(teachers)
        .set({
          ...(qualification !== undefined && { qualification }),
          ...(specialization !== undefined && { specialization }),
          ...(officeHours !== undefined && { officeHours }),
          updatedAt: new Date(),
        })
        .where(eq(teachers.userId, authUser.userId));
    }

    if (authUser.role === "student") {
      const { batch } = body;
      await db
        .update(students)
        .set({
          ...(batch !== undefined && { batch }),
          updatedAt: new Date(),
        })
        .where(eq(students.userId, authUser.userId));
    }

    return successResponse(null, "Profile updated successfully");
  } catch (error) {
    console.error("Profile update error:", error);
    return errorResponse("Internal server error", 500);
  }
}
