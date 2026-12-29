// Medicine comparison page backed by public_stock + public_shops views
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  formatCurrency,
  getPublicShops,
  getPublicStock,
  getShopTypeLabel,
} from "@/lib/schema";
import styles from "../../search/discovery.module.css";

export const metadata = { title: "Medicine comparison" };

async function MedicineDetails({ params }) {
  // Next.js 16 passes dynamic route params as a Promise
  const { id } = await params;
  const publicStock = getPublicStock();
  const item = publicStock.find((s) => String(s.id) === String(id));

  if (!item) {
    notFound();
  }

  const liveShops = new Map(getPublicShops().map((s) => [s.id, s]));

  // Compare every live pharmacy listing sharing the same medicine_name
  const offers = publicStock
    .filter(
      (row) => row.medicine_name.toLowerCase() === item.medicine_name.toLowerCase()
    )
    .map((row) => ({ row, shop: liveShops.get(row.shop_id) }))
    .filter((entry) => !!entry.shop)
    .sort(
      (a, b) =>
        (a.row.sale_price ?? a.row.mrp ?? Number.MAX_SAFE_INTEGER) -
        (b.row.sale_price ?? b.row.mrp ?? Number.MAX_SAFE_INTEGER)
    );

  return (
    <main className={styles.page}>
      <Link href="/search" className={styles.backLink}>
        ← Back to search
      </Link>

      <div className={styles.header}>
        <span className={styles.kicker}>public_stock comparison</span>
        <h1>{item.medicine_name}</h1>
        <p className={styles.subtitle}>
          {item.composition || "Composition not listed"} · {item.company}
          {item.pack ? ` · ${item.pack}` : ""}
        </p>
      </div>

      <div className={styles.demoBanner}>
        Mirrors the updated <code>public_stock</code> SQL view: quantities sum{" "}
        <strong>non-expired batches only</strong>, overdue shops (&gt;7 days
        since <code>weekly_confirmed_at</code>) are hidden, and{" "}
        <code>purchase_price</code> / <code>sale_price</code> are returned only
        when <code>shops.type = &apos;hospital&apos;</code>.
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Pharmacy</th>
              <th>Type</th>
              <th>Company / Pack</th>
              <th>Stock</th>
              <th>MRP</th>
              <th>Purchase price</th>
              <th>Sale price</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {offers.map(({ row, shop }) => (
              <tr key={row.id}>
                <td>
                  <Link href={`/shops/${shop.subdomain}`} className={styles.shopLink}>
                    {shop.name}
                  </Link>
                  <div className={styles.meta}>
                    {shop.district} — {shop.pincode}
                  </div>
                </td>
                <td>{getShopTypeLabel(shop.type)}</td>
                <td>
                  {row.company}
                  {row.pack ? <div className={styles.meta}>{row.pack}</div> : null}
                </td>
                <td>
                  {row.quantity === 0 ? (
                    <span className={styles.badgeOut}>Out of stock</span>
                  ) : row.quantity <= 5 ? (
                    <span className={styles.badgeLow}>Low ({row.quantity})</span>
                  ) : (
                    <span className={styles.badgeIn}>In stock ({row.quantity})</span>
                  )}
                </td>
                <td>{formatCurrency(row.mrp)}</td>
                <td>{formatCurrency(row.purchase_price)}</td>
                <td>
                  <strong>{formatCurrency(row.sale_price)}</strong>
                </td>
                <td>{row.updated_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export default function MedicinePage({ params }) {
  return (
    <Suspense
      fallback={
        <main className={styles.page}>
          <p className={styles.subtitle}>Loading medicine comparison...</p>
        </main>
      }
    >
      <MedicineDetails params={params} />
    </Suspense>
  );
}
