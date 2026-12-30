// GET /api/auth/me — returns the signed-in user and unread notification count.
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isDatabaseConfigured, query, withShopSession } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null, unreadCount: 0 });
  }

  let unreadCount = 0;
  if (isDatabaseConfigured()) {
    try {
      if (user.role === "admin") {
        const res = await query(
          `SELECT COUNT(*)::int AS cnt FROM notifications WHERE user_id = $1 AND read_at IS NULL`,
          [user.id]
        );
        unreadCount = res.rows[0]?.cnt ?? 0;
      } else if (user.shopId) {
        unreadCount = await withShopSession(
          { shopId: user.shopId, userId: user.id },
          async (client) => {
            const res = await client.query(
              `SELECT COUNT(*)::int AS cnt FROM notifications WHERE read_at IS NULL`
            );
            return res.rows[0]?.cnt ?? 0;
          }
        );
      }
    } catch {
      unreadCount = 0;
    }
  }

  return NextResponse.json({ user, unreadCount });
}
