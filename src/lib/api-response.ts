import { NextResponse } from "next/server";

export function successResponse<T>(
  data: T,
  message: string = "Success",
  status: number = 200
) {
  return NextResponse.json({ success: true, message, data }, { status });
}

export function errorResponse(
  message: string,
  status: number = 400,
  errors?: unknown
) {
  return NextResponse.json(
    { success: false, message, errors: errors || null },
    { status }
  );
}

export function unauthorizedResponse(message: string = "Unauthorized") {
  return errorResponse(message, 401);
}

export function forbiddenResponse(message: string = "Forbidden") {
  return errorResponse(message, 403);
}

export function notFoundResponse(message: string = "Not found") {
  return errorResponse(message, 404);
}

export function handleApiError(error: unknown) {
  if (error instanceof Error) {
    if (error.message === "UNAUTHORIZED") return unauthorizedResponse();
    if (error.message === "FORBIDDEN") return forbiddenResponse();
    if (error.message === "NOT_FOUND") return notFoundResponse();
    return errorResponse(error.message, 500);
  }
  return errorResponse("Internal server error", 500);
}
