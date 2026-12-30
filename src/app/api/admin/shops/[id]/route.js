// PATCH /api/admin/shops/[id] — admin updates shop status (fires shops_status trigger)
// or edits shop identity fields; auto-creates qr_codes row when going live.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import {
  SHOP_STATUSES,
  isValidGstin,
  isValidPincode,
  isValidSubdomain,
} from "@/lib/schema";

export async function PATCH(request, { params }) {
  const { error } = await requireSession(["admin"]);
  if (error) return error;

  const { id } = await params;
  const shopId = Number(id);
  if (!Number.isInteger(shopId)) {
    return NextResponse.json({ error: "Invalid shop id." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const baseDomain = process.env.APP_BASE_DOMAIN || "pharmio.in";

    const updated = await withTransaction(async (client) => {
      if (body.status !== undefined) {
        if (!SHOP_STATUSES.some((s) => s.value === body.status)) {
          throw new Error("Invalid shop status.");
        }
        const res = await client.query(
          `UPDATE shops SET status = $1 WHERE id = $2
           RETURNING id, subdomain, type, name, status, updated_at`,
          [body.status, shopId]
        );
        const shop = res.rows[0];
        if (!shop) return null;

        if (body.status === "live") {
          await client.query(
            `INSERT INTO qr_codes (shop_id, target_url)
             VALUES ($1, $2)
             ON CONFLICT (shop_id) DO NOTHING`,
            [shopId, `https://${shop.subdomain}.${baseDomain}`]
          );
        }
        return shop;
      }

      // Metadata edit
      const name = String(body.name ?? "").trim();
      const type = String(body.type ?? "").trim();
      const subdomain = String(body.subdomain ?? "").trim().toLowerCase();
      const licence_holder = String(body.licence_holder ?? "").trim();
      const address = String(body.address ?? "").trim();
      const district = String(body.district ?? "").trim();
      const pincode = String(body.pincode ?? "").trim();
      const gstin = String(body.gstin ?? "").trim().toUpperCase() || null;

      if (!name || !licence_holder || !address || !district) {
        throw new Error("Name, licence holder, address, and district are required.");
      }
      if (!["retail", "hospital"].includes(type)) {
        throw new Error("Invalid pharmacy type.");
      }
      if (!isValidSubdomain(subdomain)) {
        throw new Error("Invalid or reserved subdomain.");
      }
      if (!isValidPincode(pincode)) {
        throw new Error("Pincode must be 6 digits.");
      }
      if (gstin && !isValidGstin(gstin)) {
        throw new Error("Invalid 15-character GSTIN.");
      }

      const res = await client.query(
        `UPDATE shops
         SET name = $1, type = $2, subdomain = $3, licence_holder = $4,
             address = $5, district = $6, pincode = $7, gstin = $8
         WHERE id = $9
         RETURNING id, subdomain, type, name, licence_holder, address, district, pincode, gstin, status, updated_at`,
        [name, type, subdomain, licence_holder, address, district, pincode, gstin, shopId]
      );
      return res.rows[0] ?? null;
    });

    if (!updated) {
      return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    }
    return NextResponse.json({ shop: updated });
  } catch (err) {
    if (err.code === "23505") {
      return NextResponse.json({ error: "Subdomain is already taken." }, { status: 409 });
    }
    return NextResponse.json({ error: err.message || "Update failed." }, { status: 400 });
  }
}
