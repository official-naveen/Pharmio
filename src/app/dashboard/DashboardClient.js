// Shop dashboard with Owner vs Staff role split aligned to db/schema.sql:
//   - stock_items   : INSERT (no qty), UPDATE (composition, mrp, purchase_price, sale_price),
//                     delete_stock_item() removes unbilled items cleanly
//   - stock_batches : SELECT, INSERT, UPDATE + delete_stock_batch() for unbilled batches;
//                     sync_quantity() trigger keeps stock_items.quantity in sync
//   - sales/items   : SELECT only; writes go through create_sale() + InvoiceModal PDF
//   - weekly confirm: confirm_weekly_stock() sets shops.weekly_confirmed_at
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  DEMO_LICENCES,
  DEMO_PHARMACISTS,
  DEMO_QR_CODES,
  DEMO_SALES,
  DEMO_SALE_ITEMS,
  DEMO_SHOPS,
  DEMO_STOCK_BATCHES,
  DEMO_STOCK_ITEMS,
  DEMO_TODAY,
  DEMO_USERS,
  MOBILE_REGEX,
  getNextBillNo,
  getNonExpiredQuantity,
  getShopTypeLabel,
  getTotalBatchQuantity,
  isBatchExpired,
  isWeeklyStockConfirmed,
} from "@/lib/schema";
import { useDemoStore } from "@/lib/demoStore";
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
  const [role, setRole] = useState("owner"); // Demo toggle: "owner" | "staff"
  const [tab, setTab] = useState("stock");
  const [shop, setShop] = useState(DEMO_SHOPS[0]);
  const [stock, setStock] = useState(
    DEMO_STOCK_ITEMS.filter((i) => i.shop_id === DEMO_SHOPS[0].id)
  );
  const [batches, setBatches] = useState(
    DEMO_STOCK_BATCHES.filter((b) => b.shop_id === DEMO_SHOPS[0].id)
  );
  const [sales, setSales] = useState(
    DEMO_SALES.filter((s) => s.shop_id === DEMO_SHOPS[0].id)
  );
  const [saleItems, setSaleItems] = useState(
    DEMO_SALE_ITEMS.filter((si) =>
      DEMO_SALES.some((s) => s.shop_id === DEMO_SHOPS[0].id && s.id === si.sale_id)
    )
  );
  const [team, setTeam] = useState(
    DEMO_USERS.filter((u) => u.shop_id === DEMO_SHOPS[0].id)
  );
  const { notifications } = useDemoStore();
  const [formError, setFormError] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [confirmNote, setConfirmNote] = useState("");

  const isOwner = role === "owner";
  const isHospital = shop.type === "hospital";
  const today = DEMO_TODAY;
  const currentUser =
    team.find((u) => u.role === role) ?? team[0] ?? { id: 10, role };
  const confirmed = isWeeklyStockConfirmed(shop, today);

  const visibleTabs = isOwner
    ? [
        ...BASE_TABS.slice(0, 5),
        { id: "team", label: "Team (staff)" },
        BASE_TABS[5],
      ]
    : BASE_TABS;

  const licences = DEMO_LICENCES.filter((l) => l.shop_id === shop.id);
  const pharmacists = DEMO_PHARMACISTS.filter((p) => p.shop_id === shop.id);
  const qrCode = DEMO_QR_CODES.find((q) => q.shop_id === shop.id) ?? null;

  function switchRole(nextRole) {
    setRole(nextRole);
    setFormError("");
    setSavedNote("");
    if (nextRole === "staff" && tab === "team") {
      setTab("stock");
    }
  }

  // Mirrors confirm_weekly_stock() RPC
  function handleConfirmWeeklyStock() {
    setShop((prev) => ({
      ...prev,
      weekly_confirmed_at: today,
      updated_at: today,
    }));
    setConfirmNote(
      `Called confirm_weekly_stock(): shops.weekly_confirmed_at set to ${today}. Stock is visible in public_stock for 7 days.`
    );
  }

  // --- Stock item & batch handlers ---

  function handleAddStockItem(fields) {
    const newId = Date.now();
    setStock((prev) => [
      { id: newId, shop_id: shop.id, ...fields, quantity: 0, updated_at: today },
      ...prev,
    ]);
    setShop((prev) => ({ ...prev, stock_updated_at: today }));
    return newId;
  }

  function handleUpdateStockItem(itemId, patch) {
    setStock((prev) =>
      prev.map((item) =>
        item.id !== itemId
          ? item
          : {
              ...item,
              composition: patch.composition,
              mrp: patch.mrp,
              purchase_price:
                patch.purchase_price !== undefined
                  ? patch.purchase_price
                  : item.purchase_price,
              sale_price: patch.sale_price,
              updated_at: today,
            }
      )
    );
    setShop((prev) => ({ ...prev, stock_updated_at: today }));
  }

  function handleRemoveStockItem(itemId) {
    const itemBatchIds = new Set(
      batches.filter((b) => b.stock_item_id === itemId).map((b) => b.id)
    );
    if (saleItems.some((si) => itemBatchIds.has(si.batch_id))) {
      return {
        error:
          "Cannot delete: this item has batches used in past bills. Zero its batches instead.",
      };
    }

    if (itemBatchIds.size > 0) {
      setBatches((prev) => prev.filter((b) => b.stock_item_id !== itemId));
    }
    setStock((prev) => prev.filter((item) => item.id !== itemId));
    setShop((prev) => ({ ...prev, stock_updated_at: today }));
    return { removedBatchCount: itemBatchIds.size };
  }

  // Recomputes stock_items.quantity from batches (mirrors sync_quantity() trigger)
  function syncStockTotals(nextBatches, affectedItemIds) {
    const idSet = new Set(affectedItemIds);
    setStock((prev) =>
      prev.map((item) =>
        idSet.has(item.id)
          ? {
              ...item,
              quantity: getTotalBatchQuantity(item.id, nextBatches),
              updated_at: today,
            }
          : item
      )
    );
    setShop((prev) => ({ ...prev, stock_updated_at: today }));
  }

  function handleAddBatch({ stock_item_id, batch_no, expiry_date, quantity }) {
    const nextBatches = [
      ...batches,
      { id: Date.now(), shop_id: shop.id, stock_item_id, batch_no, expiry_date, quantity },
    ];
    setBatches(nextBatches);
    syncStockTotals(nextBatches, [stock_item_id]);
  }

  function handleAdjustBatchQty(batchId, delta) {
    const target = batches.find((b) => b.id === batchId);
    if (!target) return;
    const nextBatches = batches.map((b) =>
      b.id === batchId ? { ...b, quantity: Math.max(0, b.quantity + delta) } : b
    );
    setBatches(nextBatches);
    syncStockTotals(nextBatches, [target.stock_item_id]);
  }

  function handleDeleteBatch(batchId) {
    if (saleItems.some((si) => si.batch_id === batchId)) {
      return {
        error: "Cannot delete this batch because it appears in a past bill. Zero it instead.",
      };
    }
    const target = batches.find((b) => b.id === batchId);
    if (!target) return { error: "Batch not found." };
    const nextBatches = batches.filter((b) => b.id !== batchId);
    setBatches(nextBatches);
    syncStockTotals(nextBatches, [target.stock_item_id]);
    return { ok: true };
  }

  function handleZeroBatch(batchId) {
    const target = batches.find((b) => b.id === batchId);
    if (!target) return;
    const nextBatches = batches.map((b) =>
      b.id === batchId ? { ...b, quantity: 0 } : b
    );
    setBatches(nextBatches);
    syncStockTotals(nextBatches, [target.stock_item_id]);
  }

  // --- Billing handler (mirrors create_sale()) ---

  function handleCreateSale({ items, patient_name, prescriber }) {
    const seen = new Set();
    for (const line of items) {
      if (seen.has(line.batch_id)) {
        return { error: `Batch ${line.batch_id} appears more than once.` };
      }
      seen.add(line.batch_id);
      const batch = batches.find((b) => b.id === line.batch_id && b.shop_id === shop.id);
      if (!batch || isBatchExpired(batch, today) || batch.quantity < line.quantity) {
        return { error: `Batch ${line.batch_id} is unavailable, short, or expired.` };
      }
    }

    const bill_no = getNextBillNo(shop.id, sales);
    const saleId = Date.now();
    const affectedItemIds = [];
    const qtyByBatch = new Map(items.map((l) => [l.batch_id, l.quantity]));

    const nextBatches = batches.map((b) => {
      if (!qtyByBatch.has(b.id)) return b;
      affectedItemIds.push(b.stock_item_id);
      return { ...b, quantity: b.quantity - qtyByBatch.get(b.id) };
    });

    setBatches(nextBatches);
    syncStockTotals(nextBatches, affectedItemIds);
    setSales((prev) => [
      ...prev,
      {
        id: saleId,
        shop_id: shop.id,
        bill_no,
        sold_by: currentUser.id,
        patient_name,
        prescriber,
        sold_at: today,
      },
    ]);
    setSaleItems((prev) => [
      ...prev,
      ...items.map((l) => ({
        sale_id: saleId,
        batch_id: l.batch_id,
        quantity: l.quantity,
        unit_price: l.unit_price,
      })),
    ]);

    return { bill_no, sale_id: saleId };
  }

  // --- Team & shop contact handlers (owner-only) ---

  function handleAddStaff(e) {
    e.preventDefault();
    if (!isOwner) return;

    const data = new FormData(e.currentTarget);
    const mobile = String(data.get("mobile") ?? "").trim();
    const password = String(data.get("password") ?? "");

    if (!MOBILE_REGEX.test(mobile)) {
      setSavedNote("");
      return setFormError("Enter a valid 10-digit Indian mobile number.");
    }
    if (password.length < 8) {
      setSavedNote("");
      return setFormError("Temporary password must be at least 8 characters.");
    }
    if (
      DEMO_USERS.some((u) => u.mobile === mobile) ||
      team.some((u) => u.mobile === mobile)
    ) {
      setSavedNote("");
      return setFormError("That mobile number is already registered in users.");
    }

    setFormError("");
    setTeam((prev) => [
      ...prev,
      { id: Date.now(), shop_id: shop.id, mobile, role: "staff" },
    ]);
    setSavedNote(`Demo mode: added staff login ${mobile}.`);
    e.currentTarget.reset();
  }

  function handleRemoveStaff(userId) {
    if (!isOwner) return;
    setTeam((prev) => prev.filter((u) => !(u.id === userId && u.role === "staff")));
  }

  function handleSaveContact(e) {
    e.preventDefault();
    if (!isOwner) return;

    const data = new FormData(e.currentTarget);
    const phone = String(data.get("phone") ?? "").trim();
    if (!phone) {
      setSavedNote("");
      return setFormError("Public phone is required.");
    }

    setFormError("");
    setShop((prev) => ({
      ...prev,
      phone,
      email: String(data.get("email") ?? "").trim() || null,
      opening_hours: String(data.get("opening_hours") ?? "").trim() || null,
      updated_at: today,
    }));
    setSavedNote("Saved phone, email, and opening_hours (local preview).");
  }

  const lowStockCount = stock.filter(
    (i) => getNonExpiredQuantity(i.id, batches, today) <= 5
  ).length;
  const expiredBatchCount = batches.filter(
    (b) => isBatchExpired(b, today) && b.quantity > 0
  ).length;
  const verifiedLicences = licences.filter((l) => !!l.verified_at).length;
  const unreadAlerts = notifications.filter(
    (n) => n.read_at === null && team.some((m) => m.id === n.user_id)
  ).length;

  return (
    <>
      <div className={styles.header}>
        <div>
          <span className={styles.kicker}>
            Shop dashboard · {isOwner ? "Owner view" : "Staff view"}
          </span>
          <h1>{shop.name}</h1>
          <p className={styles.sub}>
            {shop.subdomain}.pharmio.in · {getShopTypeLabel(shop.type)} · Status:{" "}
            <strong>{shop.status}</strong> · Stock activity:{" "}
            {shop.stock_updated_at || "Never"}
          </p>
        </div>

        <div className={styles.headerActions}>
          <div className={styles.roleSwitch} role="group" aria-label="Preview user role">
            <button
              type="button"
              className={isOwner ? styles.roleBtnActive : styles.roleBtn}
              onClick={() => switchRole("owner")}
            >
              Owner
            </button>
            <button
              type="button"
              className={!isOwner ? styles.roleBtnActive : styles.roleBtn}
              onClick={() => switchRole("staff")}
            >
              Staff
            </button>
          </div>
          <Link href="/notifications" className={styles.secondaryBtn}>
            Alerts{unreadAlerts > 0 ? ` (${unreadAlerts})` : ""}
          </Link>
          <Link href={`/shops/${shop.subdomain}`} className={styles.secondaryBtn}>
            View public shop page →
          </Link>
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
              ? `Weekly stock confirmed on ${shop.weekly_confirmed_at} — visible in public_stock`
              : "Weekly stock confirmation overdue — hidden from public_stock"}
          </strong>
          <p className={styles.muted} style={{ marginTop: "0.2rem" }}>
            Calls <code>confirm_weekly_stock()</code>. Billing updates{" "}
            <code>stock_updated_at</code> only — billing alone does not count.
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

      <div className={styles.demoBanner}>
        {isOwner ? (
          <>
            <strong>Owner access:</strong> manage <code>stock_items</code>,{" "}
            <code>stock_batches</code>, <code>create_sale()</code> billing,{" "}
            <code>shops.(phone, email, opening_hours)</code>, and{" "}
            <code>staff</code> accounts.
          </>
        ) : (
          <>
            <strong>Staff access:</strong> manage <code>stock_items</code>,{" "}
            <code>stock_batches</code>, <code>create_sale()</code> billing, and
            read-only shop/licence/pharmacist/QR views.
          </>
        )}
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
          today={today}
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
          today={today}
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
