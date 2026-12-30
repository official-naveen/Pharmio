// POST /api/dashboard/staff — owner-only staff login creation (via server role).
import { NextResponse } from "next/server";
import { hashPassword, requireSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { isValidMobile } from "@/lib/schema";

export async function POST(request) {
  const { user, error } = await requireSession(["owner"]);
  if (error) return error;

  try {
    const body = await request.json();
    const mobile = String(body.mobile ?? "").trim();
    const password = String(body.password ?? "");

    if (!isValidMobile(mobile)) {
      return NextResponse.json({ error: "Enter a valid 10-digit Indian mobile number." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    }

    const hash = hashPassword(password);
    const { rows } = await query(
      `INSERT INTO users (shop_id, mobile, password_hash, role)
       VALUES ($1, $2, $3, 'staff')
       RETURNING id, shop_id, mobile, role`,
      [user.shopId, mobile, hash]
    );

    return NextResponse.json({ member: rows[0] }, { status: 201 });
  } catch (err) {
    if (err.code === "23505") {
      return NextResponse.json(
        { error: "That mobile number is already registered." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: err.message || "Failed to add staff." }, { status: 400 });
  }
}
