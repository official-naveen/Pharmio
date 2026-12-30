// POST /api/admin/pharmacists — appoints a registered pharmacist to a shop.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request) {
  const { error } = await requireSession(["admin"]);
  if (error) return error;

  try {
    const body = await request.json();
    const shop_id = Number(body.shop_id);
    const name = String(body.name ?? "").trim();
    const registration_no = String(body.registration_no ?? "").trim();
    const reg_valid_until = String(body.reg_valid_until ?? "").trim() || null;

    if (!Number.isInteger(shop_id) || !name || !registration_no) {
      return NextResponse.json(
        { error: "shop_id, name, and registration_no are required." },
        { status: 400 }
      );
    }

    const { rows } = await query(
      `INSERT INTO pharmacists (
         shop_id, name, registration_no, reg_valid_until, consent_at, active_from
       ) VALUES ($1, $2, $3, $4, now(), CURRENT_DATE)
       RETURNING id, shop_id, name, registration_no, reg_valid_until, consent_at, active_from, active_to`,
      [shop_id, name, registration_no, reg_valid_until]
    );
    return NextResponse.json({ pharmacist: rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to appoint pharmacist." }, { status: 400 });
  }
}
