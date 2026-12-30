// DELETE /api/dashboard/staff/[id] — owner-only removal of a staff login belonging to this shop.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function DELETE(_request, { params }) {
  const { user, error } = await requireSession(["owner"]);
  if (error) return error;

  const { id } = await params;
  const staffId = Number(id);
  if (!Number.isInteger(staffId)) {
    return NextResponse.json({ error: "Invalid user id." }, { status: 400 });
  }

  try {
    const res = await query(
      `DELETE FROM users WHERE id = $1 AND shop_id = $2 AND role = 'staff'`,
      [staffId, user.shopId]
    );
    if (res.rowCount === 0) {
      return NextResponse.json(
        { error: "Staff account not found or cannot be deleted." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Cannot delete staff account referenced by past bills." },
      { status: 400 }
    );
  }
}
