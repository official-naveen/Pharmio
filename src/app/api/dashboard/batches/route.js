// POST /api/dashboard/batches — inserts a batch into stock_batches (triggers sync_quantity()).
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withShopSession } from "@/lib/db";

export async function POST(request) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  try {
    const body = await request.json();
    const stock_item_id = Number(body.stock_item_id);
    const batch_no = String(body.batch_no ?? "").trim();
    const expiry_date = String(body.expiry_date ?? "").trim();
    const quantity = Number(body.quantity);

    if (!Number.isInteger(stock_item_id) || !batch_no || !expiry_date) {
      return NextResponse.json(
        { error: "stock_item_id, batch_no, and expiry_date are required." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      return NextResponse.json(
        { error: "quantity must be an integer >= 0." },
        { status: 400 }
      );
    }

    const batch = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const res = await client.query(
          `INSERT INTO stock_batches (shop_id, stock_item_id, batch_no, expiry_date, quantity)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, shop_id, stock_item_id, batch_no, expiry_date, quantity`,
          [user.shopId, stock_item_id, batch_no, expiry_date, quantity]
        );
        return res.rows[0];
      }
    );

    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    if (err.code === "23505") {
      return NextResponse.json(
        { error: "Duplicate batch_no for this stock item." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: err.message || "Failed to add batch." }, { status: 400 });
  }
}
