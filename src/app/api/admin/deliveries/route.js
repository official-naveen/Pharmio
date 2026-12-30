// PATCH /api/admin/deliveries — marks a queued or failed delivery as sent.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function PATCH(request) {
  const { error } = await requireSession(["admin"]);
  if (error) return error;

  try {
    const body = await request.json();
    const notificationId = Number(body.notification_id);
    const channel = String(body.channel ?? "");

    if (!Number.isInteger(notificationId) || !channel) {
      return NextResponse.json({ error: "notification_id and channel are required." }, { status: 400 });
    }

    const { rows } = await query(
      `UPDATE notification_deliveries
       SET status = 'sent', attempts = attempts + 1, sent_at = now()
       WHERE notification_id = $1 AND channel = $2
       RETURNING notification_id, channel, status, attempts, sent_at`,
      [notificationId, channel]
    );
    if (!rows[0]) {
      return NextResponse.json({ error: "Delivery row not found." }, { status: 404 });
    }
    return NextResponse.json({ delivery: rows[0] });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update delivery." }, { status: 400 });
  }
}
