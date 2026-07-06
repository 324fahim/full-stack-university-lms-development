import { NextRequest } from "next/server";
import { db } from "@/db";
import { departments, users, teachers, students, courses } from "@/db/schema";
import { eq, count, desc, ilike } from "drizzle-orm";
import { requireRole, getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";
import { z } from "zod";

const departmentSchema = z.object({
  name: z.string().min(1, "Name is required"),
  code: z.string().min(1, "Code is required").max(20),
  description: z.string().optional(),
  headId: z.string().uuid().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) {
      const { searchParams } = new URL(req.url);
      const search = searchParams.get("search");
      const allDepts = await db
        .select()
        .from(departments)
        .where(search ? ilike(departments.name, `%${search}%`) : undefined)
        .orderBy(departments.name);
      return successResponse(allDepts);
    }

    const allDepts = await db
      .select({
        id: departments.id,
        name: departments.name,
        code: departments.code,
        description: departments.description,
        headId: departments.headId,
        isActive: departments.isActive,
        createdAt: departments.createdAt,
      })
      .from(departments)
      .orderBy(departments.name);

    return successResponse(allDepts);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    requireRole(req, ["admin"]);

    const body = await req.json();
    const parsed = departmentSchema.safeParse(body);

    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const [existing] = await db
      .select({ id: departments.id })
      .from(departments)
      .where(eq(departments.code, parsed.data.code.toUpperCase()))
      .limit(1);

    if (existing) {
      return errorResponse("Department code already exists", 400);
    }

    const [dept] = await db
      .insert(departments)
      .values({
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        description: parsed.data.description,
        headId: parsed.data.headId,
      })
      .returning();

    return successResponse(dept, "Department created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
