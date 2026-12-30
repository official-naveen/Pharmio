// Medicine price & stock comparison page backed by PostgreSQL public_stock + public_shops.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchMedicineComparison } from "@/lib/publicQueries";
import { formatCurrency, formatShortDate, getShopTypeLabel } from "@/lib/schema";
import styles from "../../search/discovery.module.css";

export const metadata = { title: "Medicine comparison" };

async function MedicineDetails({ params }) {
  const { id } = await params;
  const result = await fetchMedicineComparison(id);

  if (!result.configured) {
    return (
      <main className={styles.page}>
        <div className={styles.empty}>
          Database is not configured. Set <code>DATABASE_URL</code> and run{" "}
          <code>npm run db:init</code>.
        </div>
      </main>
    );
  }

  if (result.offers.length === 0) {
    notFound();
  }

  const first = result.offers[0];

  return (
    <main className={styles.page}>
      <Link href="/search" className={styles.backLink}>
        ← Back to search
      </Link>

      <div className={styles.header}>
        <span className={styles.kicker}>Price &amp; stock comparison</span>
        <h1>{result.medicineName}</h1>
        <p className={styles.subtitle}>
          {first.composition || "Composition not listed"} · Comparing{" "}
          {result.offers.length} live listing
          {result.offers.length === 1 ? "" : "s"}
        </p>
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
            {result.offers.map((row) => (
              <tr key={`${row.shop_id}-${row.company}-${row.pack}`}>
                <td>
                  <Link href={`/shops/${row.shop_subdomain}`} className={styles.shopLink}>
                    {row.shop_name}
                  </Link>
                  <div className={styles.meta}>
                    {row.shop_district} — {row.shop_pincode}
                  </div>
                </td>
                <td>{getShopTypeLabel(row.shop_type)}</td>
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
                <td>{formatShortDate(row.updated_at)}</td>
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
