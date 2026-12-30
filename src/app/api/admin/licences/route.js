// POST /api/admin/licences — admin adds and immediately verifies a drug licence.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { LICENCE_FORM_TYPES } from "@/lib/schema";

export async function POST(request) {
  const { user, error } = await requireSession(["admin"]);
  if (error) return error;

  try {
    const body = await request.json();
    const shop_id = Number(body.shop_id);
    const form_type = String(body.form_type ?? "").trim();
    const licence_no = String(body.licence_no ?? "").trim();
    const valid_until = String(body.valid_until ?? "").trim() || null;

    if (!Number.isInteger(shop_id) || !LICENCE_FORM_TYPES.includes(form_type) || !licence_no) {
      return NextResponse.json(
        { error: "Valid shop_id, form_type, and licence_no are required." },
        { status: 400 }
      );
    }

    const { rows } = await query(
      `INSERT INTO licences (shop_id, form_type, licence_no, valid_until, verified_at, verified_by)
       VALUES ($1, $2, $3, $4, now(), $5)
       RETURNING id, shop_id, form_type, licence_no, valid_until, verified_at, verified_by`,
      [shop_id, form_type, licence_no, valid_until, user.id]
    );
    return NextResponse.json({ licence: rows[0] }, { status: 201 });
  } catch (err) {
    if (err.code === "23505") {
      return NextResponse.json({ error: "Duplicate (form_type, licence_no)." }, { status: 409 });
    }
    return NextResponse.json({ error: err.message || "Failed to add licence." }, { status: 400 });
  }
}
