// Admin tab 1: Shop approvals, detail editing, licence verification,
// pharmacist appointment management, and Counter QR generation.
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  DEMO_TODAY,
  LICENCE_FORM_TYPES,
  PINCODE_REGEX,
  SHOP_STATUSES,
  SHOP_TYPES,
  getShopTypeLabel,
  isStockOverdue,
  isValidGstin,
  isValidSubdomain,
  isWeeklyStockConfirmed,
} from "@/lib/schema";
import styles from "../dashboard/workspace.module.css";

const STATUS_FILTERS = [{ value: "all", label: "All shops" }, ...SHOP_STATUSES];

function statusBadge(status) {
  if (status === "live") return styles.badgeGreen;
  if (status === "verified") return styles.badgeTeal;
  if (status === "pending") return styles.badgeAmber;
  return styles.badgeRed;
}

export default function AdminShopsTab({
  state,
  onSetShopStatus,
  onUpdateShop,
  onToggleLicence,
  onAddLicence,
  onAddPharmacist,
  onEndPharmacist,
  onGenerateQr,
}) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [editingShopId, setEditingShopId] = useState(null);
  const [manageShopId, setManageShopId] = useState(null);
  const [formError, setFormError] = useState("");

  const visibleShops = state.shops.filter((shop) => {
    if (filter !== "all" && shop.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [shop.name, shop.subdomain, shop.district, shop.pincode, shop.licence_holder]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  function handleSaveShopEdit(e, shopId) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const type = String(data.get("type") ?? "").trim();
    const subdomain = String(data.get("subdomain") ?? "").trim().toLowerCase();
    const licence_holder = String(data.get("licence_holder") ?? "").trim();
    const address = String(data.get("address") ?? "").trim();
    const district = String(data.get("district") ?? "").trim();
    const pincode = String(data.get("pincode") ?? "").trim();
    const gstin = String(data.get("gstin") ?? "").trim().toUpperCase() || null;

    if (!name || !licence_holder || !address || !district) {
      return setFormError("Name, licence holder, address, and district are required.");
    }
    if (!isValidSubdomain(subdomain)) {
      return setFormError("Invalid or reserved subdomain.");
    }
    if (state.shops.some((s) => s.id !== shopId && s.subdomain === subdomain)) {
      return setFormError("Subdomain is already used by another shop.");
    }
    if (!PINCODE_REGEX.test(pincode)) {
      return setFormError("Pincode must be 6 digits.");
    }
    if (gstin && !isValidGstin(gstin)) {
      return setFormError("Invalid 15-character GSTIN.");
    }

    setFormError("");
    onUpdateShop(shopId, {
      name,
      type,
      subdomain,
      licence_holder,
      address,
      district,
      pincode,
      gstin,
    });
    setEditingShopId(null);
  }

  function handleAddLicenceSubmit(e, shopId) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const form_type = String(data.get("form_type") ?? "").trim();
    const licence_no = String(data.get("licence_no") ?? "").trim();
    const valid_until = String(data.get("valid_until") ?? "").trim() || null;

    if (!licence_no) return setFormError("Licence number is required.");
    if (
      state.licences.some(
        (l) =>
          l.form_type === form_type &&
          l.licence_no.toLowerCase() === licence_no.toLowerCase()
      )
    ) {
      return setFormError("Duplicate (form_type, licence_no).");
    }

    setFormError("");
    onAddLicence(shopId, { form_type, licence_no, valid_until });
    e.currentTarget.reset();
  }

  function handleAddPharmacistSubmit(e, shopId) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const registration_no = String(data.get("registration_no") ?? "").trim();
    const reg_valid_until = String(data.get("reg_valid_until") ?? "").trim() || null;

    if (!name || !registration_no) {
      return setFormError("Pharmacist name and registration number are required.");
    }

    setFormError("");
    onAddPharmacist(shopId, { name, registration_no, reg_valid_until });
    e.currentTarget.reset();
  }

  const editingShop = state.shops.find((s) => s.id === editingShopId) ?? null;
  const managedShop = state.shops.find((s) => s.id === manageShopId) ?? null;

  return (
    <>
      {/* Status filter pills + quick search */}
      <div className={styles.tabs} role="tablist" aria-label="Filter shops by status">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={filter === f.value}
            className={filter === f.value ? styles.tabActive : styles.tab}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </button>
        ))}
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by name, subdomain, district, pincode…"
          aria-label="Filter shops"
          style={{
            marginLeft: "auto",
            minWidth: "16rem",
            padding: "0.42rem 0.75rem",
            borderRadius: "8px",
            border: "1px solid var(--border-strong)",
            background: "var(--surface)",
            fontSize: "0.86rem",
          }}
        />
      </div>

      {/* Shops table */}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Shop &amp; QR</th>
              <th>Type &amp; holder</th>
              <th>Licences</th>
              <th>Pharmacist</th>
              <th>Stock &amp; status</th>
              <th>Admin actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleShops.map((shop) => {
              const shopLicences = state.licences.filter((l) => l.shop_id === shop.id);
              const activePh = state.pharmacists.find(
                (p) => p.shop_id === shop.id && p.active_to === null
              );
              const qr = state.qrCodes.find((q) => q.shop_id === shop.id);
              const overdue = isStockOverdue(shop, DEMO_TODAY);
              const publicVisible =
                shop.status === "live" && isWeeklyStockConfirmed(shop, DEMO_TODAY);

              return (
                <tr key={shop.id}>
                  <td>
                    <Link href={`/shops/${shop.subdomain}`} className={styles.link}>
                      {shop.name}
                    </Link>
                    <div className={styles.muted}>{shop.subdomain}.pharmio.in</div>
                    <div className={styles.muted}>
                      {shop.district} — {shop.pincode}
                    </div>
                    {qr ? (
                      <div className={styles.muted}>
                        QR active · <strong>{qr.scan_count}</strong> scans
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ marginTop: "0.3rem", padding: "0.24rem 0.55rem", fontSize: "0.74rem" }}
                        onClick={() => onGenerateQr(shop)}
                      >
                        + Issue QR
                      </button>
                    )}
                  </td>

                  <td>
                    <strong>{getShopTypeLabel(shop.type)}</strong>
                    <div className={styles.muted}>{shop.licence_holder}</div>
                    {shop.gstin && <div className={styles.muted}>GSTIN: {shop.gstin}</div>}
                  </td>

                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                      {shopLicences.map((lic) => (
                        <div key={lic.id}>
                          <strong>Form {lic.form_type}</strong>: {lic.licence_no}
                          <div className={styles.muted}>
                            Valid {lic.valid_until || "—"} ·{" "}
                            {lic.verified_at ? `Verified ${lic.verified_at}` : "Unverified"}
                          </div>
                          <button
                            type="button"
                            className={lic.verified_at ? styles.secondaryBtn : styles.primaryBtn}
                            style={{ marginTop: "0.22rem", padding: "0.24rem 0.58rem", fontSize: "0.74rem" }}
                            onClick={() => onToggleLicence(lic.id)}
                          >
                            {lic.verified_at ? "Revoke" : "Verify"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </td>

                  <td>
                    {activePh ? (
                      <>
                        <strong>{activePh.name}</strong>
                        <div className={styles.muted}>{activePh.registration_no}</div>
                        <div className={styles.muted}>
                          Valid {activePh.reg_valid_until || "—"}
                        </div>
                      </>
                    ) : (
                      <span className={styles.muted}>None active</span>
                    )}
                  </td>

                  <td>
                    <span className={statusBadge(shop.status)}>{shop.status}</span>
                    <div className={styles.muted} style={{ marginTop: "0.3rem" }}>
                      Confirmed: {shop.weekly_confirmed_at || "Never"}
                    </div>
                    <div className={styles.muted}>
                      Activity: {shop.stock_updated_at || "Never"}
                    </div>
                    {shop.status === "live" && !publicVisible && (
                      <div style={{ marginTop: "0.25rem" }}>
                        <span className={overdue ? styles.badgeRed : styles.badgeAmber}>
                          {overdue ? "Overdue (>7d)" : "Unconfirmed"}
                        </span>
                      </div>
                    )}
                  </td>

                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                      {/* Quick approval / suspension buttons */}
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                        {shop.status === "pending" && (
                          <button
                            type="button"
                            className={styles.primaryBtn}
                            style={{ padding: "0.28rem 0.6rem", fontSize: "0.75rem" }}
                            onClick={() => onSetShopStatus(shop, "live")}
                          >
                            Approve &amp; Go Live
                          </button>
                        )}
                        {shop.status === "verified" && (
                          <button
                            type="button"
                            className={styles.primaryBtn}
                            style={{ padding: "0.28rem 0.6rem", fontSize: "0.75rem" }}
                            onClick={() => onSetShopStatus(shop, "live")}
                          >
                            Go Live
                          </button>
                        )}
                        {shop.status !== "suspended" ? (
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            style={{ padding: "0.28rem 0.6rem", fontSize: "0.75rem" }}
                            onClick={() => onSetShopStatus(shop, "suspended")}
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={styles.primaryBtn}
                            style={{ padding: "0.28rem 0.6rem", fontSize: "0.75rem" }}
                            onClick={() => onSetShopStatus(shop, "live")}
                          >
                            Reactivate
                          </button>
                        )}
                      </div>

                      {/* Full status selector + Edit / Manage drawers */}
                      <select
                        aria-label={`Set status for ${shop.name}`}
                        value={shop.status}
                        onChange={(e) => onSetShopStatus(shop, e.target.value)}
                        style={{
                          minHeight: "2rem",
                          padding: "0.25rem 0.45rem",
                          borderRadius: "6px",
                          border: "1px solid var(--border-strong)",
                          background: "var(--surface)",
                          fontSize: "0.8rem",
                        }}
                      >
                        {SHOP_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            Status: {s.label}
                          </option>
                        ))}
                      </select>

                      <div style={{ display: "flex", gap: "0.3rem" }}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ padding: "0.24rem 0.55rem", fontSize: "0.74rem" }}
                          onClick={() => {
                            setFormError("");
                            setEditingShopId(editingShopId === shop.id ? null : shop.id);
                            setManageShopId(null);
                          }}
                        >
                          Edit shop
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ padding: "0.24rem 0.55rem", fontSize: "0.74rem" }}
                          onClick={() => {
                            setFormError("");
                            setManageShopId(manageShopId === shop.id ? null : shop.id);
                            setEditingShopId(null);
                          }}
                        >
                          Licences / Staff
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Inline Admin Shop Editor (overrides read-only fields on shops) */}
      {editingShop && (
        <form
          key={editingShop.id}
          className={styles.panel}
          style={{ marginTop: "1.25rem" }}
          onSubmit={(e) => handleSaveShopEdit(e, editingShop.id)}
          noValidate
        >
          <h2>Edit shop details — {editingShop.name}</h2>
          <p className={styles.sub} style={{ marginBottom: "1rem" }}>
            Admins can update identity fields locked from <code>shop_app</code>.
          </p>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Shop name *
              <input name="name" defaultValue={editingShop.name} />
            </label>
            <label className={styles.field}>
              Pharmacy type *
              <select name="type" defaultValue={editingShop.type}>
                {SHOP_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Subdomain *
              <input name="subdomain" defaultValue={editingShop.subdomain} />
            </label>
            <label className={styles.field}>
              Licence holder *
              <input name="licence_holder" defaultValue={editingShop.licence_holder} />
            </label>
            <label className={styles.field}>
              District *
              <input name="district" defaultValue={editingShop.district} />
            </label>
            <label className={styles.field}>
              Pincode *
              <input name="pincode" maxLength={6} defaultValue={editingShop.pincode} />
            </label>
            <label className={styles.field}>
              GSTIN
              <input name="gstin" maxLength={15} defaultValue={editingShop.gstin ?? ""} />
            </label>
            <label className={`${styles.field} ${styles.wide}`}>
              Address *
              <input name="address" defaultValue={editingShop.address} />
            </label>
          </div>
          {formError && <p className={styles.error}>{formError}</p>}
          <div className={styles.btnRow}>
            <button type="submit" className={styles.primaryBtn}>
              Save shop changes
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setEditingShopId(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Inline Licence & Pharmacist Manager for selected shop */}
      {managedShop && (
        <div className={styles.panel} style={{ marginTop: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <h2 style={{ marginBottom: 0 }}>
              Licences &amp; Pharmacists — {managedShop.name}
            </h2>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setManageShopId(null)}
            >
              Close
            </button>
          </div>

          {formError && <p className={styles.error}>{formError}</p>}

          <form
            onSubmit={(e) => handleAddLicenceSubmit(e, managedShop.id)}
            noValidate
            style={{ marginBottom: "1.25rem" }}
          >
            <h3 style={{ fontSize: "0.95rem", marginBottom: "0.6rem" }}>
              Add drug licence
            </h3>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                Form type
                <select name="form_type" defaultValue="20">
                  {LICENCE_FORM_TYPES.map((f) => (
                    <option key={f} value={f}>
                      Form {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Licence number *
                <input name="licence_no" placeholder="e.g. MH-PZ4-998811" />
              </label>
              <label className={styles.field}>
                Valid until
                <input name="valid_until" type="date" />
              </label>
            </div>
            <div className={styles.btnRow}>
              <button type="submit" className={styles.primaryBtn}>
                Add &amp; verify licence
              </button>
            </div>
          </form>

          <div>
            <h3 style={{ fontSize: "0.95rem", marginBottom: "0.6rem" }}>
              Pharmacists ({state.pharmacists.filter((p) => p.shop_id === managedShop.id).length})
            </h3>
            <div className={styles.tableWrap} style={{ marginBottom: "1rem" }}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Council Reg.</th>
                    <th>Valid until</th>
                    <th>Tenure</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {state.pharmacists
                    .filter((p) => p.shop_id === managedShop.id)
                    .map((ph) => (
                      <tr key={ph.id}>
                        <td><strong>{ph.name}</strong></td>
                        <td>{ph.registration_no}</td>
                        <td>{ph.reg_valid_until || "—"}</td>
                        <td>
                          {ph.active_from} → {ph.active_to || "Active"}
                        </td>
                        <td>
                          {ph.active_to === null ? (
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              style={{ padding: "0.24rem 0.55rem", fontSize: "0.75rem" }}
                              onClick={() => onEndPharmacist(ph.id)}
                            >
                              End tenure
                            </button>
                          ) : (
                            <span className={styles.muted}>Ended</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={(e) => handleAddPharmacistSubmit(e, managedShop.id)} noValidate>
              <h3 style={{ fontSize: "0.95rem", marginBottom: "0.6rem" }}>
                Appoint new pharmacist
              </h3>
              <div className={styles.formGrid}>
                <label className={styles.field}>
                  Full name *
                  <input name="name" placeholder="e.g. Dr. Kavita Rao" />
                </label>
                <label className={styles.field}>
                  Council registration no *
                  <input name="registration_no" placeholder="e.g. MHPC-88120" />
                </label>
                <label className={styles.field}>
                  Reg. valid until
                  <input name="reg_valid_until" type="date" />
                </label>
              </div>
              <div className={styles.btnRow}>
                <button type="submit" className={styles.primaryBtn}>
                  Appoint pharmacist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
