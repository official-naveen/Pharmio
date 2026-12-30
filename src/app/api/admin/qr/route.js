// POST /api/admin/qr — creates a qr_codes row for a shop if missing.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request) {
  const { error } = await requireSession(["admin"]);
  if (error) return error;

  try {
    const body = await request.json();
    const shopId = Number(body.shop_id);
    if (!Number.isInteger(shopId)) {
      return NextResponse.json({ error: "Valid shop_id is required." }, { status: 400 });
    }

    const shopRes = await query(`SELECT id, subdomain FROM shops WHERE id = $1`, [shopId]);
    const shop = shopRes.rows[0];
    if (!shop) {
      return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    }

    const baseDomain = process.env.APP_BASE_DOMAIN || "pharmio.in";
    const { rows } = await query(
      `INSERT INTO qr_codes (shop_id, target_url)
       VALUES ($1, $2)
       ON CONFLICT (shop_id) DO UPDATE SET target_url = EXCLUDED.target_url
       RETURNING shop_id, target_url, scan_count, created_at`,
      [shop.id, `https://${shop.subdomain}.${baseDomain}`]
    );

    return NextResponse.json({ qrCode: rows[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to issue QR code." }, { status: 400 });
  }
}
