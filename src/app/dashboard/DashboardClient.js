// Shop dashboard connected to PostgreSQL via /api/dashboard/* routes (RLS shop_app role).
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  MOBILE_REGEX,
  formatShortDate,
  getNonExpiredQuantity,
  getShopTypeLabel,
  isBatchExpired,
  isWeeklyStockConfirmed,
  todayIsoDate,
} from "@/lib/schema";
import StockSection from "./StockSection";
import BillingSection from "./BillingSection";
import {
  LicencesTab,
  PharmacistsTab,
  ProfileTab,
  QrTab,
  TeamTab,
} from "./DashboardInfoTabs";
import styles from "./workspace.module.css";

const BASE_TABS = [
  { id: "stock", label: "Stock & batches" },
  { id: "billing", label: "Billing (sales)" },
  { id: "licences", label: "Licences" },
  { id: "pharmacists", label: "Pharmacists" },
  { id: "qr", label: "Counter QR" },
  { id: "profile", label: "Shop profile" },
];

export default function DashboardClient() {
  const [tab, setTab] = useState("stock");
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState(200);
  const [loadError, setLoadError] = useState("");
  const [data, setData] = useState(null);
  const [formError, setFormError] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [confirmNote, setConfirmNote] = useState("");

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      setAuthStatus(res.status);
      const json = await res.json();
      if (!res.ok) {
        setLoadError(json.error || "Unable to load dashboard.");
        return;
      }
      setLoadError("");
      setData(json);
    } catch {
      setLoadError("Network error while loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(loadDashboard, 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  if (loading) {
    return <p className={styles.sub}>Loading shop dashboard…</p>;
  }

  if (authStatus === 401) {
    return (
      <div className={styles.panel}>
        <h2>Sign in to access your shop dashboard</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Log in with your shop owner or staff mobile number.
        </p>
        <div className={styles.btnRow}>
          <Link href="/login" className={styles.primaryBtn}>
            Log in
          </Link>
          <Link href="/signup" className={styles.secondaryBtn}>
            Register pharmacy
          </Link>
        </div>
      </div>
    );
  }

  if (authStatus === 403) {
    return (
      <div className={styles.panel}>
        <h2>Shop account required</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          You are logged in as a platform admin. Open the Admin Console to manage shops.
        </p>
        <Link href="/admin" className={styles.primaryBtn}>
          Go to Admin console
        </Link>
      </div>
    );
  }

  if (loadError || !data?.shop) {
    return (
      <div className={styles.panel}>
        <p className={styles.error}>{loadError || "Shop workspace not found."}</p>
      </div>
    );
  }

  const { user, shop, stock, batches, licences, pharmacists, qrCode, sales, saleItems, team, unreadAlerts } = data;
  const isOwner = user.role === "owner";
  const isHospital = shop.type === "hospital";
  const today = todayIsoDate();
  const confirmed = isWeeklyStockConfirmed(shop);

  const visibleTabs = isOwner
    ? [
        ...BASE_TABS.slice(0, 5),
        { id: "team", label: "Team (staff)" },
        BASE_TABS[5],
      ]
    : BASE_TABS;

  async function apiCall(url, options) {
    const res = await fetch(url, options);
    const json = await res.json();
    if (!res.ok) return { error: json.error || "Request failed." };
    await loadDashboard();
    return json;
  }

  async function handleConfirmWeeklyStock() {
    const res = await apiCall("/api/dashboard/confirm-weekly", { method: "POST" });
    if (res.error) {
      setConfirmNote(res.error);
      return;
    }
    setConfirmNote("Weekly stock confirmed. Inventory is now visible publicly for 7 days.");
  }

  const handleAddStockItem = (fields) =>
    apiCall("/api/dashboard/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });

  const handleUpdateStockItem = (itemId, patch) =>
    apiCall(`/api/dashboard/stock/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });

  const handleRemoveStockItem = (itemId) =>
    apiCall(`/api/dashboard/stock/${itemId}`, { method: "DELETE" });

  const handleAddBatch = (fields) =>
    apiCall("/api/dashboard/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });

  const handleAdjustBatchQty = (batchId, quantity) =>
    apiCall(`/api/dashboard/batches/${batchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: Math.max(0, quantity) }),
    });

  const handleZeroBatch = (batchId) =>
    apiCall(`/api/dashboard/batches/${batchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: 0 }),
    });

  const handleDeleteBatch = (batchId) =>
    apiCall(`/api/dashboard/batches/${batchId}`, { method: "DELETE" });

  const handleCreateSale = (payload) =>
    apiCall("/api/dashboard/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

  const handleLinkBarcode = (item, barcode) =>
    apiCall(`/api/dashboard/stock/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        composition: item.composition ?? "",
        barcode,
        mrp: item.mrp,
        purchase_price: item.purchase_price,
        sale_price: item.sale_price,
      }),
    });

  async function handleAddStaff(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const mobile = String(fd.get("mobile") ?? "").trim();
    const password = String(fd.get("password") ?? "");

    if (!MOBILE_REGEX.test(mobile)) {
      setSavedNote("");
      return setFormError("Enter a valid 10-digit Indian mobile number.");
    }
    if (password.length < 8) {
      setSavedNote("");
      return setFormError("Temporary password must be at least 8 characters.");
    }

    const res = await apiCall("/api/dashboard/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile, password }),
    });
    if (res.error) {
      setSavedNote("");
      return setFormError(res.error);
    }

    setFormError("");
    setSavedNote(`Added staff account for ${mobile}.`);
    form.reset();
  }

  async function handleRemoveStaff(userId) {
    const res = await apiCall(`/api/dashboard/staff/${userId}`, { method: "DELETE" });
    if (res.error) setFormError(res.error);
    else setFormError("");
  }

  async function handleSaveContact(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const phone = String(fd.get("phone") ?? "").trim();
    const email = String(fd.get("email") ?? "").trim();
    const opening_hours = String(fd.get("opening_hours") ?? "").trim();

    if (!phone) {
      setSavedNote("");
      return setFormError("Public phone is required.");
    }

    const res = await apiCall("/api/dashboard/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, email, opening_hours }),
    });
    if (res.error) {
      setSavedNote("");
      return setFormError(res.error);
    }

    setFormError("");
    setSavedNote("Saved contact details.");
  }

  const lowStockCount = stock.filter(
    (i) => getNonExpiredQuantity(i.id, batches, today) <= 5
  ).length;
  const expiredBatchCount = batches.filter(
    (b) => isBatchExpired(b, today) && Number(b.quantity) > 0
  ).length;
  const verifiedLicences = licences.filter((l) => Boolean(l.verified_at)).length;

  return (
    <>
      <div className={styles.header}>
        <div>
          <span className={styles.kicker}>
            Shop dashboard · {isOwner ? "Owner" : "Staff"} ({user.mobile})
          </span>
          <h1>{shop.name}</h1>
          <p className={styles.sub}>
            {shop.subdomain}.pharmio.in · {getShopTypeLabel(shop.type)} · Status:{" "}
            <strong>{shop.status}</strong> · Last stock activity:{" "}
            {formatShortDate(shop.stock_updated_at) || "Never"}
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link href="/notifications" className={styles.secondaryBtn}>
            Alerts{unreadAlerts > 0 ? ` (${unreadAlerts})` : ""}
          </Link>
          {shop.status === "live" && (
            <Link href={`/shops/${shop.subdomain}`} className={styles.secondaryBtn}>
              View public shop page →
            </Link>
          )}
        </div>
      </div>

      {/* Compulsory weekly stock confirmation banner */}
      <div
        className={styles.panel}
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1rem",
          borderColor: confirmed ? "#9ad8bc" : "#f2b8b8",
          background: confirmed ? "var(--success-soft)" : "var(--brand-coral-soft)",
        }}
      >
        <div>
          <strong style={{ display: "block", fontSize: "0.95rem" }}>
            {confirmed
              ? `Weekly stock confirmed on ${formatShortDate(shop.weekly_confirmed_at)} — visible to buyers`
              : "Weekly stock confirmation overdue — hidden from public search"}
          </strong>
          <p className={styles.muted} style={{ marginTop: "0.2rem" }}>
            Confirm your stock once every 7 days so buyers see live availability (billing alone does not renew visibility).
          </p>
          {confirmNote && (
            <p className={styles.muted} style={{ marginTop: "0.25rem", color: "var(--success)", fontWeight: 700 }}>
              {confirmNote}
            </p>
          )}
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={handleConfirmWeeklyStock}
        >
          Confirm weekly stock
        </button>
      </div>

      <div className={styles.stats}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Stock items</span>
          <strong className={styles.statValue}>{stock.length}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Low / expired</span>
          <strong className={styles.statValue}>
            {lowStockCount} / {expiredBatchCount} exp
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Verified licences</span>
          <strong className={styles.statValue}>
            {verifiedLicences} / {licences.length}
          </strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Bills issued</span>
          <strong className={styles.statValue}>{sales.length}</strong>
        </div>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Dashboard sections">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? styles.tabActive : styles.tab}
            onClick={() => {
              setTab(t.id);
              setFormError("");
              setSavedNote("");
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "stock" && (
        <StockSection
          shop={shop}
          stock={stock}
          batches={batches}
          saleItems={saleItems}
          isHospital={isHospital}
          onAddStockItem={handleAddStockItem}
          onUpdateStockItem={handleUpdateStockItem}
          onRemoveStockItem={handleRemoveStockItem}
          onAddBatch={handleAddBatch}
          onAdjustBatchQty={handleAdjustBatchQty}
          onDeleteBatch={handleDeleteBatch}
          onZeroBatch={handleZeroBatch}
        />
      )}

      {tab === "billing" && (
        <BillingSection
          shop={shop}
          licences={licences}
          pharmacists={pharmacists}
          stock={stock}
          batches={batches}
          sales={sales}
          saleItems={saleItems}
          team={team}
          onCreateSale={handleCreateSale}
        />
      )}

      {tab === "licences" && <LicencesTab licences={licences} />}
      {tab === "pharmacists" && <PharmacistsTab pharmacists={pharmacists} />}
      {tab === "qr" && <QrTab qrCode={qrCode} />}
      {tab === "team" && isOwner && (
        <TeamTab
          team={team}
          formError={formError}
          savedNote={savedNote}
          onAddStaff={handleAddStaff}
          onRemoveStaff={handleRemoveStaff}
        />
      )}
      {tab === "profile" && (
        <ProfileTab
          shop={shop}
          isOwner={isOwner}
          formError={formError}
          savedNote={savedNote}
          onSaveContact={handleSaveContact}
        />
      )}
    </>
  );
}
