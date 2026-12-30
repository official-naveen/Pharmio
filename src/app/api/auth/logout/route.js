// POST /api/auth/logout — clears the HTTP-only session cookie.
import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST() {
  return clearSessionCookie(NextResponse.json({ ok: true }));
}
