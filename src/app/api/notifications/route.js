// GET / PATCH /api/notifications — reads and marks notifications read for the signed-in user.
// Shop users execute under shop_app RLS (app.user_id); admins read their own admin notifications.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query, withShopSession } from "@/lib/db";

export async function GET() {
  const { user, error } = await requireSession();
  if (error) return error;

  try {
    if (user.role === "admin") {
      const [notesRes, delRes] = await Promise.all([
        query(
          `SELECT id, user_id, type, title, body, dedupe_key, read_at, created_at
           FROM notifications
           WHERE user_id = $1
           ORDER BY created_at DESC, id DESC`,
          [user.id]
        ),
        query(
          `SELECT nd.notification_id, nd.channel, nd.status, nd.attempts, nd.sent_at
           FROM notification_deliveries nd
           JOIN notifications n ON n.id = nd.notification_id
           WHERE n.user_id = $1`,
          [user.id]
        ),
      ]);
      return NextResponse.json({
        user,
        notifications: notesRes.rows,
        deliveries: delRes.rows,
      });
    }

    const result = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const notesRes = await client.query(
          `SELECT id, user_id, type, title, body, dedupe_key, read_at, created_at
           FROM notifications
           ORDER BY created_at DESC, id DESC`
        );
        return notesRes.rows;
      }
    );

    const ids = result.map((n) => n.id);
    const delRes =
      ids.length > 0
        ? await query(
            `SELECT notification_id, channel, status, attempts, sent_at
             FROM notification_deliveries
             WHERE notification_id = ANY($1::bigint[])`,
            [ids]
          )
        : { rows: [] };

    return NextResponse.json({
      user,
      notifications: result,
      deliveries: delRes.rows,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to load notifications." }, { status: 500 });
  }
}

export async function PATCH(request) {
  const { user, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const markAll = Boolean(body.markAll);
    const id = body.id ? Number(body.id) : null;
    const read = body.read !== undefined ? Boolean(body.read) : true;

    if (user.role === "admin") {
      if (markAll) {
        await query(
          `UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE user_id = $1`,
          [user.id]
        );
      } else if (id) {
        await query(
          read
            ? `UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2`
            : `UPDATE notifications SET read_at = NULL WHERE id = $1 AND user_id = $2`,
          [id, user.id]
        );
      }
      return NextResponse.json({ ok: true });
    }

    await withShopSession({ shopId: user.shopId, userId: user.id }, async (client) => {
      if (markAll) {
        await client.query(
          `UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE read_at IS NULL`
        );
      } else if (id) {
        await client.query(
          read
            ? `UPDATE notifications SET read_at = now() WHERE id = $1`
            : `UPDATE notifications SET read_at = NULL WHERE id = $1`,
          [id]
        );
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update notification." }, { status: 400 });
  }
}
