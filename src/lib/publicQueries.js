// Server-side PostgreSQL queries for public buyer pages (/, /search, /shops/[id], /medicine/[id]).
// Always executes through the read-only `shop_public` role against `public_*` views and `search_shops(q)`.

import { isDatabaseConfigured, withPublicRole } from "./db";

export async function fetchPublicDiscovery({
  query = "",
  district = "all",
  shopType = "all",
} = {}) {
  if (!isDatabaseConfigured()) {
    return { configured: false, shops: [], stock: [], districts: [] };
  }

  try {
    return await withPublicRole(async (client) => {
      const q = String(query ?? "").trim();

      const allLiveShopsRes = await client.query(
        `SELECT id, subdomain, type, name, licence_holder, address, district, pincode,
                phone, email, opening_hours, gstin, stock_updated_at, weekly_confirmed_at
         FROM public_shops
         ORDER BY name`
      );

      let shops = allLiveShopsRes.rows;
      if (q.length >= 2) {
        const searchRes = await client.query(
          `SELECT id, subdomain, type, name, licence_holder, address, district, pincode,
                  phone, email, opening_hours, gstin, stock_updated_at, weekly_confirmed_at
           FROM search_shops($1)`,
          [q]
        );
        shops = searchRes.rows;
      } else if (q.length === 1) {
        shops = [];
      }

      if (district !== "all") {
        shops = shops.filter((s) => s.district === district);
      }
      if (shopType !== "all") {
        shops = shops.filter((s) => s.type === shopType);
      }

      const params = [];
      const where = [];
      if (q) {
        params.push(`%${q}%`);
        where.push(
          `(ps.medicine_name ILIKE $${params.length} OR COALESCE(ps.composition, '') ILIKE $${params.length} OR ps.company ILIKE $${params.length} OR ps.pack ILIKE $${params.length})`
        );
      }
      if (district !== "all") {
        params.push(district);
        where.push(`sh.district = $${params.length}`);
      }
      if (shopType !== "all") {
        params.push(shopType);
        where.push(`sh.type = $${params.length}`);
      }

      const stockSql = `
        SELECT ps.shop_id, ps.medicine_name, ps.composition, ps.company, ps.pack,
               ps.quantity, ps.mrp, ps.purchase_price, ps.sale_price, ps.updated_at,
               sh.subdomain AS shop_subdomain, sh.name AS shop_name, sh.type AS shop_type,
               sh.district AS shop_district, sh.pincode AS shop_pincode
        FROM public_stock ps
        JOIN public_shops sh ON sh.id = ps.shop_id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY COALESCE(ps.sale_price, ps.mrp, 99999999) ASC, ps.medicine_name ASC
        LIMIT 200
      `;
      const stockRes = await client.query(stockSql, params);

      const districts = [
        ...new Set(allLiveShopsRes.rows.map((s) => s.district).filter(Boolean)),
      ].sort();

      return {
        configured: true,
        shops,
        stock: stockRes.rows,
        districts,
      };
    });
  } catch (err) {
    return {
      configured: true,
      error: err.message,
      shops: [],
      stock: [],
      districts: [],
    };
  }
}

export async function fetchShopStorefront(idOrSubdomain) {
  if (!isDatabaseConfigured()) return { configured: false, shop: null };

  const key = String(idOrSubdomain ?? "").trim().toLowerCase();
  const numericId = /^[0-9]+$/.test(key) ? Number(key) : null;

  return withPublicRole(async (client) => {
    const shopRes = await client.query(
      `SELECT id, subdomain, type, name, licence_holder, address, district, pincode,
              phone, email, opening_hours, gstin, stock_updated_at, weekly_confirmed_at
       FROM public_shops
       WHERE subdomain = $1 OR ($2::bigint IS NOT NULL AND id = $2)
       LIMIT 1`,
      [key, numericId]
    );
    const shop = shopRes.rows[0];
    if (!shop) return { configured: true, shop: null };

    const [licRes, phRes, stockRes] = await Promise.all([
      client.query(
        `SELECT shop_id, form_type, licence_no
         FROM public_licences
         WHERE shop_id = $1
         ORDER BY form_type`,
        [shop.id]
      ),
      client.query(
        `SELECT shop_id, name, registration_no, photo_key
         FROM public_pharmacists
         WHERE shop_id = $1
         ORDER BY name`,
        [shop.id]
      ),
      client.query(
        `SELECT shop_id, medicine_name, composition, company, pack,
                quantity, mrp, purchase_price, sale_price, updated_at
         FROM public_stock
         WHERE shop_id = $1
         ORDER BY medicine_name ASC`,
        [shop.id]
      ),
    ]);

    return {
      configured: true,
      shop,
      licences: licRes.rows,
      pharmacists: phRes.rows,
      stock: stockRes.rows,
    };
  });
}

export async function fetchMedicineComparison(rawMedicineParam) {
  if (!isDatabaseConfigured()) return { configured: false, offers: [] };

  const medicineName = decodeURIComponent(String(rawMedicineParam ?? "")).trim();
  if (!medicineName) return { configured: true, offers: [] };

  return withPublicRole(async (client) => {
    const res = await client.query(
      `SELECT ps.shop_id, ps.medicine_name, ps.composition, ps.company, ps.pack,
              ps.quantity, ps.mrp, ps.purchase_price, ps.sale_price, ps.updated_at,
              sh.subdomain AS shop_subdomain, sh.name AS shop_name, sh.type AS shop_type,
              sh.district AS shop_district, sh.pincode AS shop_pincode
       FROM public_stock ps
       JOIN public_shops sh ON sh.id = ps.shop_id
       WHERE lower(ps.medicine_name) = lower($1)
       ORDER BY COALESCE(ps.sale_price, ps.mrp, 99999999) ASC, sh.name ASC`,
      [medicineName]
    );
    return {
      configured: true,
      medicineName: res.rows[0]?.medicine_name ?? medicineName,
      offers: res.rows,
    };
  });
}

// Fetch live listings for the home page hero preview (returns empty if DB not initialized yet)
export async function fetchHomeLivePreview() {
  if (!isDatabaseConfigured()) return { liveShopCount: 0, liveItemCount: 0, featuredOffers: [] };

  try {
    return await withPublicRole(async (client) => {
      const [shopCountRes, stockCountRes, offersRes] = await Promise.all([
        client.query(`SELECT COUNT(*)::int AS cnt FROM public_shops`),
        client.query(`SELECT COUNT(*)::int AS cnt FROM public_stock`),
        client.query(
          `SELECT ps.medicine_name, ps.company, ps.pack, ps.quantity,
                  ps.mrp, ps.sale_price, sh.name AS shop_name, sh.subdomain AS shop_subdomain,
                  sh.district AS shop_district, sh.type AS shop_type
           FROM public_stock ps
           JOIN public_shops sh ON sh.id = ps.shop_id
           WHERE ps.quantity > 0
           ORDER BY ps.updated_at DESC
           LIMIT 3`
        ),
      ]);
      return {
        liveShopCount: shopCountRes.rows[0]?.cnt ?? 0,
        liveItemCount: stockCountRes.rows[0]?.cnt ?? 0,
        featuredOffers: offersRes.rows,
      };
    });
  } catch {
    return { liveShopCount: 0, liveItemCount: 0, featuredOffers: [] };
  }
}
