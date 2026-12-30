// GET /api/admin — loads platform-wide shops, licences, pharmacists, QR codes,
// users, notifications, and deliveries for platform admins (`role = 'admin'`).
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function GET() {
  const { user, error } = await requireSession(["admin"]);
  if (error) return error;

  try {
    const [
      shopsRes,
      usersRes,
      licencesRes,
      pharmacistsRes,
      qrRes,
      notificationsRes,
      deliveriesRes,
    ] = await Promise.all([
      query(
        `SELECT id, subdomain, type, name, licence_holder, address, district,
                pincode, phone, email, opening_hours, gstin, status,
                stock_updated_at, weekly_confirmed_at, created_at, updated_at
         FROM shops
         ORDER BY created_at DESC, id DESC`
      ),
      query(`SELECT id, shop_id, mobile, role FROM users ORDER BY id ASC`),
      query(
        `SELECT id, shop_id, form_type, licence_no, valid_until, file_key,
                verified_at, verified_by
         FROM licences
         ORDER BY shop_id ASC, form_type ASC`
      ),
      query(
        `SELECT id, shop_id, name, registration_no, reg_valid_until, photo_key,
                certificate_key, consent_at, active_from, active_to
         FROM pharmacists
         ORDER BY shop_id ASC, active_to IS NULL DESC, active_from DESC`
      ),
      query(
        `SELECT shop_id, target_url, scan_count, created_at FROM qr_codes ORDER BY shop_id ASC`
      ),
      query(
        `SELECT id, user_id, type, title, body, dedupe_key, read_at, created_at
         FROM notifications
         ORDER BY created_at DESC, id DESC
         LIMIT 200`
      ),
      query(
        `SELECT notification_id, channel, status, attempts, sent_at
         FROM notification_deliveries
         ORDER BY notification_id DESC`
      ),
    ]);

    return NextResponse.json({
      user,
      shops: shopsRes.rows,
      users: usersRes.rows,
      licences: licencesRes.rows,
      pharmacists: pharmacistsRes.rows,
      qrCodes: qrRes.rows,
      notifications: notificationsRes.rows,
      deliveries: deliveriesRes.rows,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to load admin console." }, { status: 500 });
  }
}
