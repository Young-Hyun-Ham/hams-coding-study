import { sessionResponse } from "@/lib/session-user";

export async function GET(request) {
  return sessionResponse(request);
}
