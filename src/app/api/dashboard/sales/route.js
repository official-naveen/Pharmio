// POST /api/dashboard/sales — issues an atomic bill via create_sale().
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withShopSession } from "@/lib/db";

export async function POST(request) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  try {
    const body = await request.json();
    const items = Array.isArray(body.items) ? body.items : [];
    const patient_name = String(body.patient_name ?? "").trim() || null;
    const prescriber = String(body.prescriber ?? "").trim() || null;

    if (items.length === 0) {
      return NextResponse.json({ error: "Empty bill." }, { status: 400 });
    }

    const created = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const res = await client.query(
          `SELECT create_sale($1::jsonb, $2, $3) AS sale_id`,
          [JSON.stringify(items), patient_name, prescriber]
        );
        const saleId = res.rows[0].sale_id;
        const saleRes = await client.query(
          `SELECT id, shop_id, bill_no, sold_by, patient_name, prescriber, sold_at
           FROM sales WHERE id = $1`,
          [saleId]
        );
        return saleRes.rows[0];
      }
    );

    return NextResponse.json({ sale: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Billing failed." }, { status: 400 });
  }
}
