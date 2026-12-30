// POST /api/admin/notify — sends targeted or broadcast notifications and queues delivery channel.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { DELIVERY_CHANNELS, NOTIFICATION_TYPES } from "@/lib/schema";

export async function POST(request) {
  const { error } = await requireSession(["admin"]);
  if (error) return error;

  try {
    const body = await request.json();
    const target = String(body.target ?? "all_owners");
    const type = String(body.type ?? "announcement");
    const channel = String(body.channel ?? "sms");
    const title = String(body.title ?? "").trim();
    const messageBody = String(body.body ?? "").trim();
    const dedupeKey = String(body.dedupeKey ?? "").trim() || null;

    if (!title || !messageBody) {
      return NextResponse.json({ error: "Title and message body are required." }, { status: 400 });
    }
    if (!NOTIFICATION_TYPES.some((t) => t.value === type)) {
      return NextResponse.json({ error: "Invalid notification type." }, { status: 400 });
    }
    if (!DELIVERY_CHANNELS.includes(channel)) {
      return NextResponse.json({ error: "Invalid delivery channel." }, { status: 400 });
    }

    const sentCount = await withTransaction(async (client) => {
      let whereClause = "";
      const params = [];

      if (target === "all_owners") {
        whereClause = `u.role = 'owner'`;
      } else if (target === "live_owners") {
        whereClause = `u.role = 'owner' AND s.status = 'live'`;
      } else if (target === "all_admins") {
        whereClause = `u.role = 'admin'`;
      } else if (target.startsWith("shop:")) {
        const shopId = Number(target.slice(5));
        if (!Number.isInteger(shopId)) throw new Error("Invalid shop target.");
        params.push(shopId);
        whereClause = `u.role = 'owner' AND u.shop_id = $${params.length}`;
      } else {
        throw new Error("Invalid target.");
      }

      const titleIdx = params.push(title);
      const bodyIdx = params.push(messageBody);
      const typeIdx = params.push(type);
      const keyIdx = params.push(dedupeKey);

      const inserted = await client.query(
        `INSERT INTO notifications (user_id, type, title, body, dedupe_key)
         SELECT u.id, $${typeIdx}, $${titleIdx}, $${bodyIdx}, $${keyIdx}
         FROM users u
         LEFT JOIN shops s ON s.id = u.shop_id
         WHERE ${whereClause}
         ON CONFLICT (user_id, dedupe_key) DO NOTHING
         RETURNING id`,
        params
      );

      for (const row of inserted.rows) {
        await client.query(
          `INSERT INTO notification_deliveries (notification_id, channel)
           VALUES ($1, $2)`,
          [row.id, channel]
        );
      }

      return inserted.rowCount;
    });

    return NextResponse.json({ ok: true, sentCount });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to send notification." }, { status: 400 });
  }
}
