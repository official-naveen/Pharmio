// Interactive search backed by /api/public/search (PostgreSQL public_stock & search_shops).
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  SHOP_TYPES,
  formatCurrency,
  formatShortDate,
  getShopTypeLabel,
  isWeeklyStockConfirmed,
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
  const [data, setData] = useState({ shops: [], stock: [], districts: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (district !== "all") params.set("district", district);
        if (shopType !== "all") params.set("type", shopType);

        const res = await fetch(`/api/public/search?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Failed to load search results.");
        }
        setData({
          shops: json.shops ?? [],
          stock: json.stock ?? [],
          districts: json.districts ?? [],
        });
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, district, shopType]);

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
          Medicines
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "shops"}
          className={mode === "shops" ? styles.modeActive : styles.modeTab}
          onClick={() => setMode("shops")}
        >
          Pharmacies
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
              ? "Search medicine name, salt composition, or manufacturer..."
              : "Search pharmacy name, subdomain, district, or 6-digit pincode..."
          }
        />
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          aria-label="Filter by district"
        >
          <option value="all">All districts</option>
          {data.districts.map((d) => (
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

      {error && <div className={styles.empty}>{error}</div>}

      {!error && mode === "medicines" && (
        <>
          <p className={styles.count}>
            {loading
              ? "Searching available stock…"
              : `Showing ${data.stock.length} listing${data.stock.length === 1 ? "" : "s"}`}
          </p>

          {!loading && data.stock.length === 0 ? (
            <div className={styles.empty}>
              No matching medicines found. Try another medicine name or clear filters.
            </div>
          ) : (
            <div className={styles.list}>
              {data.stock.map((item) => {
                const badge = stockBadge(item.quantity);
                const isHospital = item.shop_type === "hospital";
                return (
                  <article
                    key={`${item.shop_id}-${item.medicine_name}-${item.company}-${item.pack}`}
                    className={styles.card}
                  >
                    <div className={styles.cardMain}>
                      <div className={styles.cardTitleRow}>
                        <Link
                          href={`/medicine/${encodeURIComponent(item.medicine_name)}`}
                          className={styles.cardTitle}
                        >
                          {item.medicine_name}
                        </Link>
                        <span className={badge.cls}>{badge.label}</span>
                        <span className={styles.badgeNeutral}>
                          {getShopTypeLabel(item.shop_type)}
                        </span>
                      </div>

                      <p className={styles.meta}>
                        {item.composition ? `${item.composition} · ` : ""}
                        {item.company}
                        {item.pack ? ` · ${item.pack}` : ""}
                      </p>

                      <div className={styles.shopMeta}>
                        <Link href={`/shops/${item.shop_subdomain}`} className={styles.shopLink}>
                          {item.shop_name}
                        </Link>
                        <span>
                          {item.shop_district} — {item.shop_pincode}
                        </span>
                        <span>Updated {formatShortDate(item.updated_at)}</span>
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
                          <span className={styles.mrp}>MRP</span>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {!error && mode === "shops" && (
        <>
          <p className={styles.count}>
            {query.trim().length === 1
              ? "Type at least 2 characters to search pharmacies."
              : loading
              ? "Searching pharmacies…"
              : `Showing ${data.shops.length} live pharmac${data.shops.length === 1 ? "y" : "ies"}`}
          </p>

          {!loading && data.shops.length === 0 ? (
            <div className={styles.empty}>No live pharmacies matched your search.</div>
          ) : (
            <div className={styles.list}>
              {data.shops.map((shop) => {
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
                            ? `Stock confirmed ${formatShortDate(shop.weekly_confirmed_at)}`
                            : "Stock confirmation overdue"}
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
