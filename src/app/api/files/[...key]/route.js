// GET /api/files/[...key] — serves stored uploads with strict access checks.
// Pharmacist photos on live shops are public; drug licences and certificates are private
// to platform admins and users of the owning shop.
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isDatabaseConfigured, query } from "@/lib/db";
import { readStoredFile } from "@/lib/uploads";

export async function GET(_request, { params }) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const { key } = await params;
  const relativeKey = Array.isArray(key) ? key.join("/") : String(key || "");
  if (!relativeKey) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  // Allow public access only to active pharmacist photos of live shops
  const publicPhotoRes = await query(
    `SELECT 1 FROM public_pharmacists WHERE photo_key = $1 LIMIT 1`,
    [relativeKey]
  );

  if (publicPhotoRes.rowCount === 0) {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (user.role !== "admin") {
      const ownsRes = await query(
        `SELECT 1 FROM licences WHERE shop_id = $1 AND file_key = $2
         UNION ALL
         SELECT 1 FROM pharmacists WHERE shop_id = $1 AND (photo_key = $2 OR certificate_key = $2)
         LIMIT 1`,
        [user.shopId, relativeKey]
      );
      if (ownsRes.rowCount === 0) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
    }
  }

  const stored = await readStoredFile(relativeKey);
  if (!stored) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  return new NextResponse(stored.buffer, {
    headers: {
      "Content-Type": stored.contentType,
      "Cache-Control": "private, max-age=300",
    },
  });
}
