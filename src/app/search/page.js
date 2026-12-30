// Buyer search page backed by PostgreSQL public_stock and search_shops(q).
import { Suspense } from "react";
import SearchClient from "./SearchClient";
import styles from "./discovery.module.css";

export const metadata = { title: "Search medicines & pharmacies" };

export default function SearchPage() {
  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <span className={styles.kicker}>Medicine &amp; pharmacy directory</span>
        <h1>Find medicines &amp; live pharmacies</h1>
        <p className={styles.subtitle}>
          Compare prices and check non-expired stock availability across
          licensed neighborhood and hospital pharmacies.
        </p>
      </div>

      <Suspense fallback={<p className={styles.subtitle}>Loading search...</p>}>
        <SearchClient />
      </Suspense>
    </main>
  );
}
