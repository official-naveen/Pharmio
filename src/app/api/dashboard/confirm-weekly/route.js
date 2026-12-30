// POST /api/dashboard/confirm-weekly — calls confirm_weekly_stock() as shop_app.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withShopSession } from "@/lib/db";

export async function POST() {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  try {
    const shop = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        await client.query(`SELECT confirm_weekly_stock()`);
        const res = await client.query(
          `SELECT weekly_confirmed_at, updated_at FROM shops LIMIT 1`
        );
        return res.rows[0];
      }
    );
    return NextResponse.json({ shop });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Confirmation failed." }, { status: 400 });
  }
}
