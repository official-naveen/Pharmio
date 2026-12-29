// Public pharmacy storefront (subdomain site) backed strictly by public_* views.
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  getPublicLicences,
  getPublicPharmacists,
  getPublicShops,
  getPublicStock,
  isWeeklyStockConfirmed,
} from "@/lib/schema";
import ShopStorefront from "./ShopStorefront";
import styles from "./shop.module.css";

export const metadata = { title: "Pharmacy storefront" };

async function ShopDetails({ params }) {
  // Next.js 16 passes dynamic route params as a Promise
  const { id } = await params;
  const shop = getPublicShops().find(
    (s) => String(s.id) === String(id) || s.subdomain === String(id).toLowerCase()
  );

  if (!shop) {
    notFound();
  }

  const licences = getPublicLicences(shop.id);
  const pharmacists = getPublicPharmacists(shop.id);
  const stock = getPublicStock(shop.id);
  const confirmed = isWeeklyStockConfirmed(shop);

  return (
    <ShopStorefront
      shop={shop}
      licences={licences}
      pharmacists={pharmacists}
      stock={stock}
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
