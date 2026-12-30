// POST /api/dashboard/stock — creates a stock_items row (quantity defaults to 0 via DB).
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withShopSession } from "@/lib/db";

export async function POST(request) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  try {
    const body = await request.json();
    const medicine_name = String(body.medicine_name ?? "").trim();
    const composition = String(body.composition ?? "").trim() || null;
    const company = String(body.company ?? "").trim();
    const pack = String(body.pack ?? "").trim();
    const barcode = String(body.barcode ?? "").trim() || null;
    const mrp = body.mrp === null || body.mrp === "" || body.mrp === undefined ? null : Number(body.mrp);
    const purchase_price =
      body.purchase_price === null || body.purchase_price === "" || body.purchase_price === undefined
        ? null
        : Number(body.purchase_price);
    const sale_price =
      body.sale_price === null || body.sale_price === "" || body.sale_price === undefined
        ? null
        : Number(body.sale_price);

    if (!medicine_name || !company) {
      return NextResponse.json(
        { error: "medicine_name and company are required." },
        { status: 400 }
      );
    }

    const item = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const res = await client.query(
          `INSERT INTO stock_items (
             shop_id, medicine_name, composition, company, pack, barcode, mrp, purchase_price, sale_price
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           RETURNING id, shop_id, medicine_name, composition, company, pack, barcode,
                     quantity, mrp, purchase_price, sale_price, updated_at`,
          [user.shopId, medicine_name, composition, company, pack, barcode, mrp, purchase_price, sale_price]
        );
        return res.rows[0];
      }
    );

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    if (err.code === "23505") {
      const detail = String(err.detail || "");
      if (detail.includes("barcode")) {
        return NextResponse.json(
          { error: "That barcode is already assigned to another medicine in your shop." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "Duplicate item: (medicine_name, company, pack) already exists for this shop." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: err.message || "Failed to add stock item." }, { status: 400 });
  }
}
