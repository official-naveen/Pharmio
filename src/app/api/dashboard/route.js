// GET /api/dashboard — loads shop workspace data under the RLS-isolated `shop_app` role.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query, withShopSession } from "@/lib/db";

export async function GET() {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  try {
    const data = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const [
          shopRes,
          stockRes,
          batchesRes,
          licencesRes,
          pharmacistsRes,
          qrRes,
          salesRes,
          saleItemsRes,
          unreadRes,
        ] = await Promise.all([
          client.query(
            `SELECT id, subdomain, type, name, licence_holder, address, district,
                    pincode, phone, email, opening_hours, gstin, status,
                    stock_updated_at, weekly_confirmed_at, created_at, updated_at
             FROM shops LIMIT 1`
          ),
          client.query(
            `SELECT id, shop_id, medicine_name, composition, company, pack, barcode,
                    quantity, mrp, purchase_price, sale_price, updated_at
             FROM stock_items
             ORDER BY updated_at DESC, id DESC`
          ),
          client.query(
            `SELECT id, shop_id, stock_item_id, batch_no, expiry_date, quantity
             FROM stock_batches
             ORDER BY expiry_date ASC, id ASC`
          ),
          client.query(
            `SELECT id, shop_id, form_type, licence_no, valid_until, verified_at, verified_by
             FROM licences
             ORDER BY form_type ASC`
          ),
          client.query(
            `SELECT id, shop_id, name, registration_no, reg_valid_until, photo_key,
                    consent_at, active_from, active_to
             FROM pharmacists
             ORDER BY active_to IS NULL DESC, active_from DESC`
          ),
          client.query(
            `SELECT shop_id, target_url, scan_count, created_at FROM qr_codes LIMIT 1`
          ),
          client.query(
            `SELECT id, shop_id, bill_no, sold_by, patient_name, prescriber, sold_at
             FROM sales
             ORDER BY bill_no DESC
             LIMIT 100`
          ),
          client.query(
            `SELECT si.sale_id, si.batch_id, si.quantity, si.unit_price
             FROM sale_items si
             JOIN sales s ON s.id = si.sale_id`
          ),
          client.query(
            `SELECT COUNT(*)::int AS cnt FROM notifications WHERE read_at IS NULL`
          ),
        ]);

        return {
          shop: shopRes.rows[0] ?? null,
          stock: stockRes.rows,
          batches: batchesRes.rows,
          licences: licencesRes.rows,
          pharmacists: pharmacistsRes.rows,
          qrCode: qrRes.rows[0] ?? null,
          sales: salesRes.rows,
          saleItems: saleItemsRes.rows,
          unreadAlerts: unreadRes.rows[0]?.cnt ?? 0,
        };
      }
    );

    if (!data.shop) {
      return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    }

    // `users` is private from shop_app; fetch shop logins via server role for owner + bill attribution
    const teamRes = await query(
      `SELECT id, shop_id, mobile, role
       FROM users
       WHERE shop_id = $1
       ORDER BY role = 'owner' DESC, id ASC`,
      [user.shopId]
    );

    return NextResponse.json({
      user,
      ...data,
      team: teamRes.rows,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to load dashboard." }, { status: 500 });
  }
}
