// GET /api/public/search — searches public_stock and search_shops(q) via shop_public.
import { NextResponse } from "next/server";
import { fetchPublicDiscovery } from "@/lib/publicQueries";

export async function GET(request) {
  const { searchParams } = request.nextUrl;
  const query = searchParams.get("q") ?? "";
  const district = searchParams.get("district") ?? "all";
  const shopType = searchParams.get("type") ?? "all";

  const data = await fetchPublicDiscovery({ query, district, shopType });
  if (!data.configured) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 }
    );
  }
  return NextResponse.json(data);
}
