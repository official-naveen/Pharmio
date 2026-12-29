// Interactive search mirroring public_stock + search_shops(q) (status = 'live' only)
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  SHOP_TYPES,
  formatCurrency,
  getPublicShops,
  getPublicStock,
  getShopTypeLabel,
  isWeeklyStockConfirmed,
  searchPublicShops,
} from "@/lib/schema";
import styles from "./discovery.module.css";

function stockBadge(quantity) {
  if (quantity === 0) return { label: "Out of stock", cls: styles.badgeOut };
  if (quantity <= 5) return { label: `Low stock (${quantity})`, cls: styles.badgeLow };
  return { label: `In stock (${quantity})`, cls: styles.badgeIn };
}

export default function SearchClient() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [mode, setMode] = useState("medicines");
  const [query, setQuery] = useState(initialQuery);
  const [district, setDistrict] = useState("all");
  const [shopType, setShopType] = useState("all");

  const publicShops = useMemo(() => getPublicShops(), []);
  const liveMap = useMemo(
    () => new Map(publicShops.map((s) => [s.id, s])),
    [publicShops]
  );
  const publicStock = useMemo(() => getPublicStock(), []);

  const districts = useMemo(
    () => [...new Set(publicShops.map((s) => s.district))].sort(),
    [publicShops]
  );

  const medicineResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return publicStock
      .map((item) => ({ item, shop: liveMap.get(item.shop_id) }))
      .filter(({ shop }) => !!shop)
      .filter(({ item, shop }) => {
        if (district !== "all" && shop.district !== district) return false;
        if (shopType !== "all" && shop.type !== shopType) return false;
        if (!q) return true;
        return [item.medicine_name, item.composition ?? "", item.company, item.pack]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const priceA = a.item.sale_price ?? a.item.mrp ?? Number.MAX_SAFE_INTEGER;
        const priceB = b.item.sale_price ?? b.item.mrp ?? Number.MAX_SAFE_INTEGER;
        return priceA - priceB;
      });
  }, [query, district, shopType, liveMap, publicStock]);

  const shopResults = useMemo(() => {
    // search_shops(q) requires at least 2 characters; show all live shops when empty
    const base = query.trim().length >= 2 ? searchPublicShops(query) : query.trim().length === 0 ? publicShops : [];
    return base.filter((s) => {
      if (district !== "all" && s.district !== district) return false;
      if (shopType !== "all" && s.type !== shopType) return false;
      return true;
    });
  }, [query, district, shopType, publicShops]);

  return (
    <>
      <div className={styles.modeTabs} role="tablist" aria-label="Search target">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "medicines"}
          className={mode === "medicines" ? styles.modeActive : styles.modeTab}
          onClick={() => setMode("medicines")}
        >
          Medicines (public_stock)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "shops"}
          className={mode === "shops" ? styles.modeActive : styles.modeTab}
          onClick={() => setMode("shops")}
        >
          Pharmacies (search_shops)
        </button>
      </div>

      <div className={styles.controls}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search query"
          placeholder={
            mode === "medicines"
              ? "Search medicine_name, composition, or company..."
              : "Search name, subdomain, district, or 6-digit pincode..."
          }
        />
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          aria-label="Filter by district"
        >
          <option value="all">All districts</option>
          {districts.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={shopType}
          onChange={(e) => setShopType(e.target.value)}
          aria-label="Filter by pharmacy type"
        >
          <option value="all">All pharmacy types</option>
          {SHOP_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={() => {
            setQuery("");
            setDistrict("all");
            setShopType("all");
          }}
        >
          Clear
        </button>
      </div>

      {mode === "medicines" ? (
        <>
          <p className={styles.count}>
            Showing {medicineResults.length} listing
            {medicineResults.length === 1 ? "" : "s"} from <code>public_stock</code>
          </p>

          {medicineResults.length === 0 ? (
            <div className={styles.empty}>
              No matching stock items found. Try another medicine name or clear filters.
            </div>
          ) : (
            <div className={styles.list}>
              {medicineResults.map(({ item, shop }) => {
                const badge = stockBadge(item.quantity);
                const isHospital = shop.type === "hospital";
                return (
                  <article key={item.id} className={styles.card}>
                    <div className={styles.cardMain}>
                      <div className={styles.cardTitleRow}>
                        <Link href={`/medicine/${item.id}`} className={styles.cardTitle}>
                          {item.medicine_name}
                        </Link>
                        <span className={badge.cls}>{badge.label}</span>
                        <span className={styles.badgeNeutral}>
                          {getShopTypeLabel(shop.type)}
                        </span>
                      </div>

                      <p className={styles.meta}>
                        {item.composition ? `${item.composition} · ` : ""}
                        {item.company}
                        {item.pack ? ` · ${item.pack}` : ""}
                      </p>

                      <div className={styles.shopMeta}>
                        <Link href={`/shops/${shop.subdomain}`} className={styles.shopLink}>
                          {shop.name}
                        </Link>
                        <span>
                          {shop.district} — {shop.pincode}
                        </span>
                        <span>Updated {item.updated_at}</span>
                      </div>
                    </div>

                    <div className={styles.priceBlock}>
                      {isHospital ? (
                        <>
                          <strong className={styles.salePrice}>
                            {formatCurrency(item.sale_price ?? item.mrp)}
                          </strong>
                          <span className={styles.mrp}>
                            MRP {formatCurrency(item.mrp)}
                            {item.purchase_price !== null
                              ? ` · Cost ${formatCurrency(item.purchase_price)}`
                              : ""}
                          </span>
                        </>
                      ) : (
                        <>
                          <strong className={styles.salePrice}>
                            {formatCurrency(item.mrp)}
                          </strong>
                          <span className={styles.mrp}>MRP (retail view)</span>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <p className={styles.count}>
            {query.trim().length === 1
              ? "Type at least 2 characters (matches search_shops(q) rule)."
              : `Showing ${shopResults.length} live pharmac${shopResults.length === 1 ? "y" : "ies"}`}
          </p>

          {shopResults.length === 0 ? (
            <div className={styles.empty}>
              No live pharmacies matched your search.
            </div>
          ) : (
            <div className={styles.list}>
              {shopResults.map((shop) => {
                const confirmed = isWeeklyStockConfirmed(shop);
                return (
                  <article key={shop.id} className={styles.card}>
                    <div className={styles.cardMain}>
                      <div className={styles.cardTitleRow}>
                        <Link href={`/shops/${shop.subdomain}`} className={styles.cardTitle}>
                          {shop.name}
                        </Link>
                        <span className={styles.badgeNeutral}>
                          {getShopTypeLabel(shop.type)}
                        </span>
                        <span className={confirmed ? styles.badgeIn : styles.badgeLow}>
                          {confirmed
                            ? `Stock confirmed ${shop.weekly_confirmed_at}`
                            : "Stock hidden — confirmation overdue"}
                        </span>
                      </div>
                      <p className={styles.meta}>
                        {shop.address}, {shop.district} — {shop.pincode}
                      </p>
                      <div className={styles.shopMeta}>
                        <span>{shop.subdomain}.pharmio.in</span>
                        <span>{shop.phone}</span>
                        {shop.opening_hours && <span>{shop.opening_hours}</span>}
                      </div>
                    </div>
                    <Link href={`/shops/${shop.subdomain}`} className={styles.primaryBtn}>
                      View shop
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
