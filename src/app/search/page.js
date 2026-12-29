// Buyer search page mirroring public_stock and search_shops(q)
import { Suspense } from "react";
import SearchClient from "./SearchClient";
import styles from "./discovery.module.css";

export const metadata = { title: "Search medicines & pharmacies" };

export default function SearchPage() {
  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <span className={styles.kicker}>Public discovery</span>
        <h1>Find medicines &amp; live pharmacies</h1>
        <p className={styles.subtitle}>
          Search <code>public_stock</code> or run <code>search_shops(q)</code>{" "}
          across shops with <code>status = &apos;live&apos;</code>.
        </p>
      </div>

      <div className={styles.demoBanner}>
        Matches your updated SQL views: <code>public_stock</code> sums{" "}
        <strong>non-expired batches only</strong> (<code>expiry_date &gt; CURRENT_DATE</code>),
        hides stock when <code>weekly_confirmed_at</code> is missing or older than
        7 days, and exposes <code>purchase_price</code> &amp;{" "}
        <code>sale_price</code> for hospital pharmacies only.
      </div>

      {/* Suspense boundary required by Next.js 16 when reading useSearchParams() */}
      <Suspense fallback={<p className={styles.subtitle}>Loading search...</p>}>
        <SearchClient />
      </Suspense>
    </main>
  );
}
