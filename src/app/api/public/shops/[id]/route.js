// GET /api/public/shops/[id] — returns public_shops + licences + pharmacists + stock.
import { NextResponse } from "next/server";
import { fetchShopStorefront } from "@/lib/publicQueries";

export async function GET(_request, { params }) {
  const { id } = await params;
  const data = await fetchShopStorefront(id);
  if (!data.configured) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }
  if (!data.shop) {
    return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  }
  return NextResponse.json(data);
}
