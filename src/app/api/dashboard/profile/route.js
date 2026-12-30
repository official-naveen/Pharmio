// PATCH /api/dashboard/profile — owner-only update of (phone, email, opening_hours).
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withShopSession } from "@/lib/db";
import { EMAIL_REGEX } from "@/lib/schema";

export async function PATCH(request) {
  const { user, error } = await requireSession(["owner"]);
  if (error) return error;

  try {
    const body = await request.json();
    const phone = String(body.phone ?? "").trim();
    const email = String(body.email ?? "").trim() || null;
    const opening_hours = String(body.opening_hours ?? "").trim() || null;

    if (!phone) {
      return NextResponse.json({ error: "Public phone is required." }, { status: 400 });
    }
    if (email && !EMAIL_REGEX.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }

    const shop = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const res = await client.query(
          `UPDATE shops
           SET phone = $1, email = $2, opening_hours = $3
           WHERE id = $4
           RETURNING phone, email, opening_hours, updated_at`,
          [phone, email, opening_hours, user.shopId]
        );
        return res.rows[0];
      }
    );

    return NextResponse.json({ shop });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Update failed." }, { status: 400 });
  }
}
