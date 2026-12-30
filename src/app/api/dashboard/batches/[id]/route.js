// PATCH / DELETE /api/dashboard/batches/[id] — updates batch quantity or calls delete_stock_batch().
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withShopSession } from "@/lib/db";

export async function PATCH(request, { params }) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  const { id } = await params;
  const batchId = Number(id);
  if (!Number.isInteger(batchId)) {
    return NextResponse.json({ error: "Invalid batch id." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity < 0) {
      return NextResponse.json({ error: "quantity must be an integer >= 0." }, { status: 400 });
    }

    const batch = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const res = await client.query(
          `UPDATE stock_batches
           SET quantity = $1
           WHERE id = $2
           RETURNING id, shop_id, stock_item_id, batch_no, expiry_date, quantity`,
          [quantity, batchId]
        );
        return res.rows[0] ?? null;
      }
    );

    if (!batch) {
      return NextResponse.json({ error: "Batch not found." }, { status: 404 });
    }
    return NextResponse.json({ batch });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update batch." }, { status: 400 });
  }
}

export async function DELETE(_request, { params }) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  const { id } = await params;
  const batchId = Number(id);
  if (!Number.isInteger(batchId)) {
    return NextResponse.json({ error: "Invalid batch id." }, { status: 400 });
  }

  try {
    await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        await client.query(`SELECT delete_stock_batch($1)`, [batchId]);
      }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to delete batch." }, { status: 400 });
  }
}
