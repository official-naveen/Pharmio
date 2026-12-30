// Public pharmacy storefront (subdomain page) backed by PostgreSQL public_* views.
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { fetchShopStorefront } from "@/lib/publicQueries";
import { isWeeklyStockConfirmed } from "@/lib/schema";
import ShopStorefront from "./ShopStorefront";
import styles from "./shop.module.css";

export const metadata = { title: "Pharmacy storefront" };

async function ShopDetails({ params }) {
  const { id } = await params;
  const result = await fetchShopStorefront(id);

  if (!result.configured) {
    return (
      <main className={styles.page}>
        <div className={styles.emptyState}>
          <h3>Database not configured</h3>
          <p>
            Set <code>DATABASE_URL</code> and run <code>npm run db:init</code> to
            enable live pharmacy storefronts.
          </p>
        </div>
      </main>
    );
  }

  if (!result.shop) {
    notFound();
  }

  const confirmed = isWeeklyStockConfirmed(result.shop);

  return (
    <ShopStorefront
      shop={result.shop}
      licences={result.licences}
      pharmacists={result.pharmacists}
      stock={result.stock}
      confirmed={confirmed}
    />
  );
}

export default function ShopPage({ params }) {
  return (
    <Suspense
      fallback={
        <main className={styles.page}>
          <p className={styles.catalogSub}>Loading pharmacy storefront…</p>
        </main>
      }
    >
      <ShopDetails params={params} />
    </Suspense>
  );
}
