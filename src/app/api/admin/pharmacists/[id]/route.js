// PATCH /api/admin/pharmacists/[id] — ends a pharmacist's appointment (sets active_to).
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function PATCH(_request, { params }) {
  const { error } = await requireSession(["admin"]);
  if (error) return error;

  const { id } = await params;
  const pharmacistId = Number(id);
  if (!Number.isInteger(pharmacistId)) {
    return NextResponse.json({ error: "Invalid pharmacist id." }, { status: 400 });
  }

  try {
    const { rows } = await query(
      `UPDATE pharmacists
       SET active_to = GREATEST(active_from, CURRENT_DATE)
       WHERE id = $1
       RETURNING id, shop_id, name, registration_no, reg_valid_until, consent_at, active_from, active_to`,
      [pharmacistId]
    );
    if (!rows[0]) {
      return NextResponse.json({ error: "Pharmacist not found." }, { status: 404 });
    }
    return NextResponse.json({ pharmacist: rows[0] });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to end tenure." }, { status: 400 });
  }
}
