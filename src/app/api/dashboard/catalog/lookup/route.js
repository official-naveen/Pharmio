// GET /api/dashboard/catalog/lookup?barcode=...&q=...
// Helps shop owners & staff auto-fill medicine details fast when adding stock,
// using existing Pharmio catalog items (product metadata only) + curated Indian medicines.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { searchIndianCatalog } from "@/lib/medicine-catalog";

export async function GET(request) {
  const { error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const barcode = String(searchParams.get("barcode") ?? "").trim();
  const q = String(searchParams.get("q") ?? "").trim();

  try {
    let matchByBarcode = null;

    if (barcode) {
      const res = await query(
        `SELECT medicine_name, composition, company, pack, mrp, barcode
         FROM stock_items
         WHERE lower(barcode) = lower($1)
         ORDER BY updated_at DESC
         LIMIT 1`,
        [barcode]
      );
      matchByBarcode = res.rows[0] ?? null;
    }

    const suggestions = [];
    const seen = new Set();

    const addUnique = (row, source) => {
      const key = `${String(row.medicine_name).toLowerCase()}|${String(row.company).toLowerCase()}|${String(row.pack ?? "").toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      suggestions.push({
        medicine_name: row.medicine_name,
        composition: row.composition ?? "",
        company: row.company,
        pack: row.pack ?? "",
        mrp: row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null,
        barcode: row.barcode ?? null,
        source,
      });
    };

    if (q.length >= 2) {
      const dbRes = await query(
        `SELECT DISTINCT ON (lower(medicine_name), lower(company), lower(pack))
                medicine_name, composition, company, pack, mrp, barcode
         FROM stock_items
         WHERE medicine_name ILIKE '%' || $1 || '%'
            OR composition ILIKE '%' || $1 || '%'
            OR company ILIKE '%' || $1 || '%'
         ORDER BY lower(medicine_name), lower(company), lower(pack), updated_at DESC
         LIMIT 8`,
        [q]
      );
      for (const row of dbRes.rows) {
        addUnique(row, "pharmio");
      }
      for (const row of searchIndianCatalog(q)) {
        addUnique(row, "reference");
      }
    }

    return NextResponse.json({
      matchByBarcode: matchByBarcode
        ? {
            medicine_name: matchByBarcode.medicine_name,
            composition: matchByBarcode.composition ?? "",
            company: matchByBarcode.company,
            pack: matchByBarcode.pack ?? "",
            mrp: matchByBarcode.mrp !== null ? Number(matchByBarcode.mrp) : null,
            barcode: matchByBarcode.barcode,
            source: "pharmio",
          }
        : null,
      suggestions: suggestions.slice(0, 12),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Catalog lookup failed." },
      { status: 500 }
    );
  }
}
