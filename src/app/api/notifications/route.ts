import { NextRequest } from "next/server";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { eq, and, desc, count } from "drizzle-orm";
import { getUserFromRequest } from "@/lib/auth";
import {
  successResponse,
  errorResponse,
  handleApiError,
} from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "20");
    const offset = (page - 1) * pageSize;
    const unreadOnly = searchParams.get("unreadOnly") === "true";

    const conditions = [eq(notifications.userId, authUser.userId)];
    if (unreadOnly) conditions.push(eq(notifications.isRead, false));

    const whereClause = and(...conditions);

    const [totalResult] = await db
      .select({ count: count() })
      .from(notifications)
      .where(whereClause);

    const [unreadCount] = await db
      .select({ count: count() })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, authUser.userId),
          eq(notifications.isRead, false)
        )
      );

    const allNotifs = await db
      .select()
      .from(notifications)
      .where(whereClause)
      .orderBy(desc(notifications.createdAt))
      .limit(pageSize)
      .offset(offset);

    return successResponse({
      notifications: allNotifs,
      total: totalResult?.count || 0,
      unreadCount: unreadCount?.count || 0,
      page,
      pageSize,
      totalPages: Math.ceil((totalResult?.count || 0) / pageSize),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authUser = getUserFromRequest(req);
    if (!authUser) return errorResponse("Unauthorized", 401);

    const body = await req.json();
    const { ids, markAll } = body;

    if (markAll) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userId, authUser.userId));
    } else if (ids && Array.isArray(ids)) {
      for (const id of ids) {
        await db
          .update(notifications)
          .set({ isRead: true })
          .where(
            and(
              eq(notifications.id, id),
              eq(notifications.userId, authUser.userId)
            )
          );
      }
    }

    return successResponse(null, "Notifications marked as read");
  } catch (error) {
    return handleApiError(error);
  }
}
