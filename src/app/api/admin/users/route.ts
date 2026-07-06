import { NextRequest } from "next/server";
import { db } from "@/db";
import { users, teachers, students, departments } from "@/db/schema";
import { eq, ilike, or, and, desc, count } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { hashPassword } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";
import { generateStudentId, generateEmployeeId } from "@/lib/utils";

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["admin", "teacher", "student"]),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  bio: z.string().optional(),
  departmentId: z.string().uuid().optional(),
  // Teacher specific
  qualification: z.string().optional(),
  specialization: z.string().optional(),
  officeHours: z.string().optional(),
  // Student specific
  semester: z.number().min(1).max(8).optional(),
  batch: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    requireRole(req, ["admin"]);

    const { searchParams } = new URL(req.url);
    const role = searchParams.get("role");
    const search = searchParams.get("search");
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "10");
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (role) conditions.push(eq(users.role, role as "admin" | "teacher" | "student"));
    if (search) {
      conditions.push(
        or(
          ilike(users.email, `%${search}%`),
          ilike(users.firstName, `%${search}%`),
          ilike(users.lastName, `%${search}%`)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalResult] = await db
      .select({ count: count() })
      .from(users)
      .where(whereClause);

    const allUsers = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        firstName: users.firstName,
        lastName: users.lastName,
        avatar: users.avatar,
        phone: users.phone,
        isActive: users.isActive,
        lastLogin: users.lastLogin,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(whereClause)
      .orderBy(desc(users.createdAt))
      .limit(pageSize)
      .offset(offset);

    return successResponse({
      users: allUsers,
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
    requireRole(req, ["admin"]);

    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const data = parsed.data;

    // Check duplicate email
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, data.email.toLowerCase()))
      .limit(1);

    if (existing) {
      return errorResponse("Email already in use", 400);
    }

    const hashedPassword = await hashPassword(data.password);

    const [newUser] = await db
      .insert(users)
      .values({
        email: data.email.toLowerCase(),
        password: hashedPassword,
        role: data.role,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
        bio: data.bio,
      })
      .returning();

    if (data.role === "teacher") {
      await db.insert(teachers).values({
        userId: newUser.id,
        departmentId: data.departmentId,
        employeeId: generateEmployeeId(),
        qualification: data.qualification,
        specialization: data.specialization,
        officeHours: data.officeHours,
      });
    } else if (data.role === "student") {
      await db.insert(students).values({
        userId: newUser.id,
        departmentId: data.departmentId,
        studentId: generateStudentId(),
        semester: data.semester || 1,
        batch: data.batch,
      });
    }

    return successResponse(
      {
        id: newUser.id,
        email: newUser.email,
        role: newUser.role,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
      },
      "User created successfully",
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
