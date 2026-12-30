// POST /api/auth/forgot-password — records a password-reset alert for admins
// when an account exists for the given mobile number (without leaking account presence).
import { NextResponse } from "next/server";
import { isDatabaseConfigured, query } from "@/lib/db";
import { isValidMobile } from "@/lib/schema";

export async function POST(request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured. Set DATABASE_URL and run npm run db:init." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const mobile = String(body.mobile ?? "").trim();
    if (!isValidMobile(mobile)) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit registered mobile number." },
        { status: 400 }
      );
    }

    const { rows } = await query(
      `SELECT id, role, shop_id FROM users WHERE mobile = $1`,
      [mobile]
    );
    if (rows[0]) {
      const todayKey = new Date().toISOString().slice(0, 10);
      await query(
        `SELECT notify(NULL, 'admin', 'announcement', $1, $2, $3)`,
        [
          "Password reset requested",
          `User ${mobile} (${rows[0].role}) requested a password reset.`,
          `pwd-reset:${rows[0].id}:${todayKey}`,
        ]
      );
    }

    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that mobile number, a reset request has been logged for verification.",
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Request failed." }, { status: 400 });
  }
}
