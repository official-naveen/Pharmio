// PATCH /api/admin/licences/[id] — verify or revoke verification (sets verified_at + verified_by together).
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function PATCH(request, { params }) {
  const { user, error } = await requireSession(["admin"]);
  if (error) return error;

  const { id } = await params;
  const licenceId = Number(id);
  if (!Number.isInteger(licenceId)) {
    return NextResponse.json({ error: "Invalid licence id." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const verify = Boolean(body.verify);

    const { rows } = await query(
      verify
        ? `UPDATE licences SET verified_at = now(), verified_by = $1 WHERE id = $2
           RETURNING id, shop_id, form_type, licence_no, valid_until, verified_at, verified_by`
        : `UPDATE licences SET verified_at = NULL, verified_by = NULL WHERE id = $1
           RETURNING id, shop_id, form_type, licence_no, valid_until, verified_at, verified_by`,
      verify ? [user.id, licenceId] : [licenceId]
    );

    if (!rows[0]) {
      return NextResponse.json({ error: "Licence not found." }, { status: 404 });
    }
    return NextResponse.json({ licence: rows[0] });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update licence." }, { status: 400 });
  }
}
