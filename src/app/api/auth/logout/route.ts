import { NextRequest } from "next/server";
import { successResponse } from "@/lib/api-response";

export async function POST(_req: NextRequest) {
  const response = successResponse(null, "Logged out successfully");
  response.cookies.delete("auth_token");
  return response;
}
