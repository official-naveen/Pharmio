// Public pharmacy storefront for /shops/[id] (subdomain pages).
// Designed so every piece of information appears ONCE — no duplicated cards:
//   1. Hero strip        -> Shop name, type, address, hours, phone/email, GSTIN
//   2. Statutory bar     -> Indian regulatory details (Licence Holder, Drug Licences, Registered Pharmacist, Schedule H/H1/X notice)
//   3. Main workspace    -> Searchable & sortable live inventory + Counter QR sidebar
// Powered strictly by public_* views (never exposes private user/file fields).
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatCurrency, formatShortDate, getShopTypeLabel } from "@/lib/schema";
import QrPreviewIcon from "@/components/QrPreviewIcon";
import styles from "./shop.module.css";

function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Rx";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function stockBadge(quantity) {
  if (quantity === 0) return { label: "Out of stock", cls: styles.badgeOut };
  if (quantity <= 5) return { label: `Low stock (${quantity})`, cls: styles.badgeLow };
  return { label: `In stock (${quantity})`, cls: styles.badgeIn };
}

export default function ShopStorefront({
  shop,
  licences,
  pharmacists,
  stock,
  confirmed,
}) {
  const [query, setQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState("name");
  const [copied, setCopied] = useState(false);

  const isHospital = shop.type === "hospital";
  const publicUrl = `https://${shop.subdomain}.pharmio.in`;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${shop.name}, ${shop.address}, ${shop.district} ${shop.pincode}`
  )}`;

  // Unique brand list for quick manufacturer filter chips
  const companies = useMemo(
    () => [...new Set(stock.map((i) => i.company))].sort(),
    [stock]
  );

  const inStockCount = useMemo(
    () => stock.filter((item) => item.quantity > 0).length,
    [stock]
  );

  // Filter and sort medicines in memory
  const filteredStock = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = stock.filter((item) => {
      if (inStockOnly && item.quantity <= 0) return false;
      if (companyFilter !== "all" && item.company !== companyFilter) return false;
      if (!q) return true;
      return [item.medicine_name, item.composition ?? "", item.company, item.pack]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "price") {
        const pa = a.sale_price ?? a.mrp ?? Number.MAX_SAFE_INTEGER;
        const pb = b.sale_price ?? b.mrp ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      if (sortBy === "qty") return b.quantity - a.quantity;
      return a.medicine_name.localeCompare(b.medicine_name);
    });
  }, [stock, query, companyFilter, inStockOnly, sortBy]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.topBar}>
        <Link href="/search" className={styles.backLink}>
          ← Back to search
        </Link>
        <span className={styles.domainChip}>
          <span className={styles.domainDot} aria-hidden="true" />
          {shop.subdomain}.pharmio.in
        </span>
      </div>

      {/* 1. Hero: shop identity + contact & premises */}
      <section className={styles.hero}>
        <div className={styles.heroTop}>
          <div className={styles.brandBlock}>
            <div className={styles.avatar} aria-hidden="true">
              {getInitials(shop.name)}
            </div>
            <div>
              <div className={styles.badgesRow}>
                <span className={styles.heroPillLive}>Licensed &amp; Verified</span>
                <span className={styles.heroPillType}>
                  {getShopTypeLabel(shop.type)}
                </span>
                <span className={confirmed ? styles.heroPillFresh : styles.heroPillWarn}>
                  {confirmed
                    ? `Stock confirmed ${formatShortDate(shop.weekly_confirmed_at)}`
                    : "Weekly confirmation overdue"}
                </span>
              </div>
              <h1 className={styles.shopName}>{shop.name}</h1>
            </div>
          </div>

          <div className={styles.heroActions}>
            <a href={`tel:${shop.phone}`} className={styles.ctaCall}>
              Call shop
            </a>
            <a href={mapsUrl} target="_blank" rel="noreferrer" className={styles.ctaGhost}>
              Directions
            </a>
            <button type="button" className={styles.ctaGhost} onClick={handleCopyLink}>
              {copied ? "Link copied!" : "Copy link"}
            </button>
          </div>
        </div>

        <div className={styles.infoStrip}>
          <div className={styles.infoCard}>
            <span className={styles.infoIcon} aria-hidden="true">📍</span>
            <div>
              <span className={styles.infoLabel}>Registered premises</span>
              <span className={styles.infoValue}>{shop.address}</span>
              <span className={styles.infoSub}>
                {shop.district} — {shop.pincode}, India
              </span>
            </div>
          </div>

          <div className={styles.infoCard}>
            <span className={styles.infoIcon} aria-hidden="true">🕒</span>
            <div>
              <span className={styles.infoLabel}>Opening hours</span>
              <span className={styles.infoValue}>
                {shop.opening_hours || "Call shop for timings"}
              </span>
              <span className={styles.infoSub}>
                Stock updated: {formatShortDate(shop.stock_updated_at) || "Not updated"}
              </span>
            </div>
          </div>

          <div className={styles.infoCard}>
            <span className={styles.infoIcon} aria-hidden="true">☎</span>
            <div>
              <span className={styles.infoLabel}>Contact &amp; GSTIN</span>
              <span className={styles.infoValue}>{shop.phone}</span>
              <span className={styles.infoSub}>
                {shop.email || "No email"}
                {shop.gstin ? ` · GSTIN ${shop.gstin}` : ""}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Mandatory Indian Pharmacy Disclosure (shown once here, never repeated) */}
      <section
        aria-label="Mandatory Indian pharmacy statutory details"
        className={styles.statutoryCard}
      >
        <div className={styles.statutoryHead}>
          <span className={styles.statutoryTitle}>
            Mandatory Pharmacy Disclosure (India)
          </span>
          <span className={styles.statutoryRef}>
            Drugs &amp; Cosmetics Rules, 1945 · Pharmacy Act, 1948
          </span>
        </div>

        <div className={styles.statutoryGrid}>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>Proprietor / Licence Holder</span>
            <span className={styles.statValue}>{shop.licence_holder}</span>
            <span className={styles.statSub}>{getShopTypeLabel(shop.type)}</span>
          </div>

          <div className={styles.statItem}>
            <span className={styles.statLabel}>Verified Drug Licences</span>
            {licences.length > 0 ? (
              licences.map((lic) => (
                <span key={`${lic.form_type}-${lic.licence_no}`} className={styles.statValue}>
                  Form {lic.form_type}: {lic.licence_no}
                </span>
              ))
            ) : (
              <span className={styles.statSub}>Pending verification</span>
            )}
          </div>

          <div className={styles.statItem}>
            <span className={styles.statLabel}>Registered Pharmacist(s)</span>
            {pharmacists.length > 0 ? (
              pharmacists.map((ph) => (
                <div key={ph.registration_no} style={{ marginBottom: "0.2rem" }}>
                  <span className={styles.statValue}>{ph.name}</span>
                  <span className={styles.statSub}>
                    State Council Reg.: {ph.registration_no}
                  </span>
                </div>
              ))
            ) : (
              <span className={styles.statSub}>No active pharmacist listed</span>
            )}
          </div>
        </div>

        <p className={styles.safetyNote}>
          <strong>Dispensing notice:</strong> Schedule H, H1 &amp; X medicines are
          sold only against a valid prescription from a Registered Medical
          Practitioner under the supervision of the registered pharmacist on
          duty. Always verify batch number, expiry date, and MRP on the pack.
        </p>
      </section>

      {/* 3. Live inventory + counter QR sidebar */}
      <div className={styles.layout}>
        <section className={styles.catalogCard}>
          <div className={styles.catalogHead}>
            <div>
              <span className={styles.kicker}>Live inventory</span>
              <h2 className={styles.catalogTitle}>Medicines at this store</h2>
              <p className={styles.catalogSub}>
                {confirmed
                  ? "Non-expired batch quantities updated directly by the pharmacy."
                  : "Stock visibility is paused until weekly confirmation is renewed."}
              </p>
            </div>
            {confirmed && (
              <div className={styles.summaryPills}>
                <span className={styles.summaryPill}>{stock.length} listed</span>
                <span className={styles.summaryPill}>{inStockCount} in stock</span>
              </div>
            )}
          </div>

          {!confirmed ? (
            <div className={styles.emptyState}>
              <h3>Live stock is temporarily hidden</h3>
              <p>
                Compulsory weekly stock confirmation is missing or older than 7
                days (last confirmed:{" "}
                <strong>{formatShortDate(shop.weekly_confirmed_at) || "Never"}</strong>).
                Call the shop to confirm availability.
              </p>
            </div>
          ) : (
            <>
              <div className={styles.toolbar}>
                <div className={styles.searchWrap}>
                  <svg
                    className={styles.searchIcon}
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    type="search"
                    className={styles.searchInput}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search medicine name, salt, or company…"
                    aria-label="Search medicines in this pharmacy"
                  />
                </div>
                <button
                  type="button"
                  aria-pressed={inStockOnly}
                  className={inStockOnly ? styles.toggleBtnActive : styles.toggleBtn}
                  onClick={() => setInStockOnly((v) => !v)}
                >
                  In stock only
                </button>
                <select
                  className={styles.sortSelect}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort medicines"
                >
                  <option value="name">Sort: A–Z</option>
                  <option value="price">Price: Low → High</option>
                  <option value="qty">Stock: High → Low</option>
                </select>
              </div>

              {companies.length > 1 && (
                <div className={styles.companyRow} role="group" aria-label="Filter by manufacturer">
                  <button
                    type="button"
                    className={companyFilter === "all" ? styles.filterChipActive : styles.filterChip}
                    onClick={() => setCompanyFilter("all")}
                  >
                    All brands
                  </button>
                  {companies.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={companyFilter === c ? styles.filterChipActive : styles.filterChip}
                      onClick={() => setCompanyFilter(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}

              {filteredStock.length === 0 ? (
                <div className={styles.emptyState}>
                  <h3>No medicines matched</h3>
                  <p>Try a different name, salt, or brand filter.</p>
                </div>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Medicine</th>
                          <th>Company &amp; pack</th>
                          <th>Availability</th>
                          <th>{isHospital ? "Price" : "MRP"}</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStock.map((item) => {
                          const badge = stockBadge(item.quantity);
                          const medicineHref = `/medicine/${encodeURIComponent(item.medicine_name)}`;
                          return (
                            <tr key={`${item.medicine_name}-${item.company}-${item.pack}`}>
                              <td>
                                <Link href={medicineHref} className={styles.medName}>
                                  {item.medicine_name}
                                </Link>
                                {item.composition && (
                                  <div className={styles.medSub}>{item.composition}</div>
                                )}
                              </td>
                              <td>
                                <div>{item.company}</div>
                                {item.pack && <div className={styles.medSub}>{item.pack}</div>}
                              </td>
                              <td>
                                <span className={badge.cls}>{badge.label}</span>
                              </td>
                              <td>
                                {isHospital ? (
                                  <>
                                    <span className={styles.priceMain}>
                                      {formatCurrency(item.sale_price ?? item.mrp)}
                                    </span>
                                    <span className={styles.priceSub}>
                                      MRP {formatCurrency(item.mrp)}
                                      {item.purchase_price !== null
                                        ? ` · Cost ${formatCurrency(item.purchase_price)}`
                                        : ""}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className={styles.priceMain}>
                                      {formatCurrency(item.mrp)}
                                    </span>
                                    <span className={styles.priceSub}>MRP</span>
                                  </>
                                )}
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <Link href={medicineHref} className={styles.compareLink}>
                                  Compare →
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile stacked cards */}
                  <div className={styles.mobileList}>
                    {filteredStock.map((item) => {
                      const badge = stockBadge(item.quantity);
                      const medicineHref = `/medicine/${encodeURIComponent(item.medicine_name)}`;
                      return (
                        <article
                          key={`${item.medicine_name}-${item.company}-${item.pack}`}
                          className={styles.mobileCard}
                        >
                          <div className={styles.mobileTop}>
                            <div>
                              <Link href={medicineHref} className={styles.medName}>
                                {item.medicine_name}
                              </Link>
                              <div className={styles.medSub}>
                                {item.company}
                                {item.pack ? ` · ${item.pack}` : ""}
                              </div>
                            </div>
                            <span className={badge.cls}>{badge.label}</span>
                          </div>
                          <div className={styles.mobileBottom}>
                            <div>
                              <span className={styles.priceMain}>
                                {formatCurrency(
                                  isHospital ? item.sale_price ?? item.mrp : item.mrp
                                )}
                              </span>
                              <span className={styles.priceSub}>
                                {isHospital ? `MRP ${formatCurrency(item.mrp)}` : "MRP"}
                              </span>
                            </div>
                            <Link href={medicineHref} className={styles.compareLink}>
                              Compare →
                            </Link>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </section>

        {/* Counter QR & Store Snapshot (no repeated credentials) */}
        <aside className={styles.sidebar}>
          <section className={`${styles.sideCard} ${styles.qrCard}`}>
            <div className={styles.qrFrame}>
              <QrPreviewIcon size={96} />
            </div>
            <p className={styles.qrTitle}>Counter QR page</p>
            <p className={styles.qrUrl}>{publicUrl}</p>
            <button type="button" className={styles.qrBtn} onClick={handleCopyLink}>
              {copied ? "Copied shop URL!" : "Copy shop URL"}
            </button>
          </section>

          <section className={styles.sideCard}>
            <h2 className={styles.sideTitle}>Store snapshot</h2>
            <ul className={styles.sideList}>
              <li>
                <span>Listed medicines</span>
                <strong>{confirmed ? stock.length : "Hidden"}</strong>
              </li>
              <li>
                <span>In stock now</span>
                <strong>{confirmed ? inStockCount : "—"}</strong>
              </li>
              <li>
                <span>Last confirmed</span>
                <strong>{formatShortDate(shop.weekly_confirmed_at) || "Never"}</strong>
              </li>
              <li>
                <span>Last stock update</span>
                <strong>{formatShortDate(shop.stock_updated_at) || "Never"}</strong>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
