// PATCH / DELETE /api/dashboard/stock/[id] — updates allowed columns or calls delete_stock_item().
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withShopSession } from "@/lib/db";

export async function PATCH(request, { params }) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  const { id } = await params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId)) {
    return NextResponse.json({ error: "Invalid stock item id." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const composition = String(body.composition ?? "").trim() || null;
    const barcode =
      body.barcode === undefined ? undefined : String(body.barcode ?? "").trim() || null;
    const mrp = body.mrp === null || body.mrp === "" || body.mrp === undefined ? null : Number(body.mrp);
    const purchase_price =
      body.purchase_price === null || body.purchase_price === "" || body.purchase_price === undefined
        ? null
        : Number(body.purchase_price);
    const sale_price =
      body.sale_price === null || body.sale_price === "" || body.sale_price === undefined
        ? null
        : Number(body.sale_price);

    const item = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const res = await client.query(
          `UPDATE stock_items
           SET composition = $1,
               barcode = CASE WHEN $2::boolean THEN $3 ELSE barcode END,
               mrp = $4,
               purchase_price = COALESCE($5, purchase_price),
               sale_price = $6
           WHERE id = $7
           RETURNING id, shop_id, medicine_name, composition, company, pack, barcode,
                     quantity, mrp, purchase_price, sale_price, updated_at`,
          [composition, barcode !== undefined, barcode ?? null, mrp, purchase_price, sale_price, itemId]
        );
        return res.rows[0] ?? null;
      }
    );

    if (!item) {
      return NextResponse.json({ error: "Stock item not found." }, { status: 404 });
    }
    return NextResponse.json({ item });
  } catch (err) {
    if (err.code === "23505" && String(err.detail || "").includes("barcode")) {
      return NextResponse.json(
        { error: "That barcode is already assigned to another medicine in your shop." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: err.message || "Update failed." }, { status: 400 });
  }
}

export async function DELETE(_request, { params }) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  const { id } = await params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId)) {
    return NextResponse.json({ error: "Invalid stock item id." }, { status: 400 });
  }

  try {
    await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        await client.query(`SELECT delete_stock_item($1)`, [itemId]);
      }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Delete failed." }, { status: 400 });
  }
}
