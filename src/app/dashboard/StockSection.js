// Stock items & batch management connected to /api/dashboard/stock and /api/dashboard/batches.
"use client";

import { useEffect, useState } from "react";
import BarcodeScannerModal from "@/components/BarcodeScannerModal";
import { searchIndianCatalog } from "@/lib/medicine-catalog";
import {
  formatCurrency,
  formatShortDate,
  getNonExpiredQuantity,
  isBatchExpired,
  todayIsoDate,
} from "@/lib/schema";
import styles from "./workspace.module.css";

export default function StockSection({
  shop,
  stock,
  batches,
  saleItems = [],
  isHospital,
  onAddStockItem,
  onUpdateStockItem,
  onRemoveStockItem,
  onAddBatch,
  onAdjustBatchQty,
  onDeleteBatch,
  onZeroBatch,
}) {
  const today = todayIsoDate();
  const [expandedItemId, setExpandedItemId] = useState(stock[0]?.id ?? null);
  const [editingItemId, setEditingItemId] = useState(null);
  const [itemError, setItemError] = useState("");
  const [batchError, setBatchError] = useState("");
  const [editError, setEditError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [newBarcode, setNewBarcode] = useState("");
  const [newMedicineName, setNewMedicineName] = useState("");
  const [newComposition, setNewComposition] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newPack, setNewPack] = useState("");
  const [newMrp, setNewMrp] = useState("");
  const [newPurchasePrice, setNewPurchasePrice] = useState("");
  const [newSalePrice, setNewSalePrice] = useState("");
  const [newBatchNo, setNewBatchNo] = useState("");
  const [newExpiryDate, setNewExpiryDate] = useState("");
  const [newOpeningQty, setNewOpeningQty] = useState("");

  const [quickScanInput, setQuickScanInput] = useState("");
  const [tableFilter, setTableFilter] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [editBarcode, setEditBarcode] = useState("");
  const [scanTarget, setScanTarget] = useState(null); // "quick" | "new" | "edit" | null

  // Fetch catalog suggestions as staff types a medicine name
  useEffect(() => {
    const term = newMedicineName.trim();
    if (term.length < 2 || !showSuggestions) return;

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/dashboard/catalog/lookup?q=${encodeURIComponent(term)}`);
        if (!res.ok) return;
        const json = await res.json();
        if (Array.isArray(json.suggestions)) {
          setSuggestions(json.suggestions);
        }
      } catch {
        // Local reference fallback if offline
        setSuggestions(searchIndianCatalog(term));
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [newMedicineName, showSuggestions]);

  function applyCatalogSuggestion(item) {
    setNewMedicineName(item.medicine_name || "");
    setNewComposition(item.composition || "");
    setNewCompany(item.company || "");
    setNewPack(item.pack || "");
    if (item.mrp !== null && item.mrp !== undefined) {
      setNewMrp(String(item.mrp));
    }
    setShowSuggestions(false);
    setSuggestions([]);
  }

  async function lookupBarcodeForNewItem(code) {
    try {
      const res = await fetch(`/api/dashboard/catalog/lookup?barcode=${encodeURIComponent(code)}`);
      if (!res.ok) return null;
      const json = await res.json();
      return json.matchByBarcode ?? null;
    } catch {
      return null;
    }
  }

  async function handleQuickBarcode(rawCode) {
    const code = String(rawCode ?? "").trim();
    if (!code) return;
    setItemError("");
    setQuickScanInput("");

    // 1. If already in this shop's inventory, jump straight to its batches for fast restock
    const existing = stock.find(
      (i) => i.barcode && i.barcode.toLowerCase() === code.toLowerCase()
    );
    if (existing) {
      setTableFilter(existing.medicine_name);
      setExpandedItemId(existing.id);
      setNotice(`Found "${existing.medicine_name}" in your stock — update batches below.`);
      return;
    }

    // 2. Otherwise pre-fill Add Stock Item and auto-fill from Pharmio catalog if known
    setNewBarcode(code);
    const match = await lookupBarcodeForNewItem(code);
    if (match) {
      applyCatalogSuggestion(match);
      setNotice(`Auto-filled "${match.medicine_name}" for barcode "${code}". Review & add opening batch below.`);
    } else {
      setNotice(`New barcode "${code}" ready to add. Type medicine name for quick suggestions.`);
    }
  }

  async function handleAddItem(e) {
    e.preventDefault();
    const medicine_name = newMedicineName.trim();
    const composition = newComposition.trim() || null;
    const company = newCompany.trim();
    const pack = newPack.trim();
    const mrpRaw = newMrp.trim();
    const purchaseRaw = newPurchasePrice.trim();
    const saleRaw = newSalePrice.trim();

    const batchNo = newBatchNo.trim();
    const expiryDate = newExpiryDate.trim();
    const openingQtyRaw = newOpeningQty.trim();
    const hasAnyBatchField = Boolean(batchNo || expiryDate || openingQtyRaw);

    if (!medicine_name || !company) {
      setNotice("");
      return setItemError("Medicine name and company are required.");
    }

    const mrp = mrpRaw === "" ? null : Number(mrpRaw);
    const purchase_price = purchaseRaw === "" ? null : Number(purchaseRaw);
    const sale_price = saleRaw === "" ? null : Number(saleRaw);
    if (
      (mrp !== null && (Number.isNaN(mrp) || mrp < 0)) ||
      (purchase_price !== null && (Number.isNaN(purchase_price) || purchase_price < 0)) ||
      (sale_price !== null && (Number.isNaN(sale_price) || sale_price < 0))
    ) {
      setNotice("");
      return setItemError("Prices must be valid numbers >= 0.");
    }

    let openingQty = 0;
    if (hasAnyBatchField) {
      if (!batchNo || !expiryDate || openingQtyRaw === "") {
        setNotice("");
        return setItemError("To add an opening batch, fill Batch no, Expiry date, and Quantity (or leave all 3 blank).");
      }
      openingQty = Number(openingQtyRaw);
      if (!Number.isInteger(openingQty) || openingQty < 0) {
        setNotice("");
        return setItemError("Opening batch quantity must be an integer >= 0.");
      }
    }

    setBusy(true);
    const res = await onAddStockItem({
      medicine_name,
      composition,
      company,
      pack,
      barcode: newBarcode.trim() || null,
      mrp,
      purchase_price: isHospital ? purchase_price : null,
      sale_price,
    });

    if (res?.error) {
      setBusy(false);
      setNotice("");
      return setItemError(res.error);
    }

    let batchNote = "Add a batch below to put units in stock.";
    if (hasAnyBatchField && res?.item?.id) {
      const batchRes = await onAddBatch({
        stock_item_id: res.item.id,
        batch_no: batchNo,
        expiry_date: expiryDate,
        quantity: openingQty,
      });
      if (batchRes?.error) {
        setBusy(false);
        setExpandedItemId(res.item.id);
        setItemError(`Added "${medicine_name}", but opening batch failed: ${batchRes.error}`);
        return;
      }
      batchNote = `with opening batch ${batchNo} (${openingQty} units).`;
    }
    setBusy(false);

    setItemError("");
    setNotice(`Added "${medicine_name}" ${batchNote}`);
    setNewBarcode("");
    setNewMedicineName("");
    setNewComposition("");
    setNewCompany("");
    setNewPack("");
    setNewMrp("");
    setNewPurchasePrice("");
    setNewSalePrice("");
    setNewBatchNo("");
    setNewExpiryDate("");
    setNewOpeningQty("");
    setSuggestions([]);
    setShowSuggestions(false);
    if (res?.item?.id) setExpandedItemId(res.item.id);
  }

  async function handleSaveEdit(e, itemId) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const composition = String(data.get("composition") ?? "").trim() || null;
    const mrpRaw = String(data.get("mrp") ?? "").trim();
    const purchaseRaw = String(data.get("purchase_price") ?? "").trim();
    const saleRaw = String(data.get("sale_price") ?? "").trim();

    const mrp = mrpRaw === "" ? null : Number(mrpRaw);
    const purchase_price = purchaseRaw === "" ? null : Number(purchaseRaw);
    const sale_price = saleRaw === "" ? null : Number(saleRaw);
    if (
      (mrp !== null && (Number.isNaN(mrp) || mrp < 0)) ||
      (purchase_price !== null && (Number.isNaN(purchase_price) || purchase_price < 0)) ||
      (sale_price !== null && (Number.isNaN(sale_price) || sale_price < 0))
    ) {
      return setEditError("Prices must be valid numbers >= 0.");
    }

    setBusy(true);
    const res = await onUpdateStockItem(itemId, {
      composition,
      barcode: editBarcode.trim() || null,
      mrp,
      purchase_price: isHospital ? purchase_price : undefined,
      sale_price,
    });
    setBusy(false);

    if (res?.error) return setEditError(res.error);
    setEditError("");
    setEditingItemId(null);
    setNotice("Updated medicine composition and pricing.");
  }

  async function handleAddBatch(e, stockItemId) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const batch_no = String(data.get("batch_no") ?? "").trim();
    const expiry_date = String(data.get("expiry_date") ?? "").trim();
    const quantity = Number(data.get("quantity"));

    if (!batch_no || !expiry_date) {
      return setBatchError("Batch number and expiry date are required.");
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      return setBatchError("Quantity must be an integer >= 0.");
    }

    setBusy(true);
    const res = await onAddBatch({ stock_item_id: stockItemId, batch_no, expiry_date, quantity });
    setBusy(false);

    if (res?.error) return setBatchError(res.error);
    setBatchError("");
    setNotice(`Added batch ${batch_no} (${quantity} units).`);
    form.reset();
  }

  const billedBatchIds = new Set(saleItems.map((si) => Number(si.batch_id)));
  const expandedItem = stock.find((i) => Number(i.id) === Number(expandedItemId)) ?? null;
  const expandedBatches = expandedItem
    ? batches.filter((b) => Number(b.stock_item_id) === Number(expandedItem.id))
    : [];

  const filteredStock = (() => {
    const q = tableFilter.trim().toLowerCase();
    if (!q) return stock;
    return stock.filter(
      (i) =>
        i.medicine_name.toLowerCase().includes(q) ||
        (i.composition && i.composition.toLowerCase().includes(q)) ||
        i.company.toLowerCase().includes(q) ||
        (i.barcode && i.barcode.toLowerCase().includes(q))
    );
  })();

  return (
    <>
      {/* Fast barcode scan & restock bar */}
      <form
        className={styles.panel}
        onSubmit={(e) => {
          e.preventDefault();
          handleQuickBarcode(quickScanInput);
        }}
        style={{
          background: "var(--brand-teal-soft)",
          borderColor: "var(--brand-teal-tint)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.6rem" }}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => setScanTarget("quick")}
          >
            Scan barcode to add / restock
          </button>
          <input
            type="text"
            value={quickScanInput}
            onChange={(e) => setQuickScanInput(e.target.value)}
            placeholder="Or USB-scan / type barcode to find or auto-fill medicine"
            aria-label="Quick scan or type barcode"
            style={{
              flex: "1 1 16rem",
              minHeight: "2.45rem",
              padding: "0.4rem 0.75rem",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--border-strong)",
              background: "var(--surface)",
            }}
          />
          <button type="submit" className={styles.secondaryBtn}>
            Lookup barcode
          </button>
        </div>
      </form>

      <form className={styles.panel} onSubmit={handleAddItem} noValidate>
        <h2>Add stock item</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Type a medicine name for quick auto-fill, or scan a barcode above. Include an opening batch to stock units in one step.
        </p>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Medicine name *
            <input
              name="medicine_name"
              value={newMedicineName}
              onChange={(e) => {
                setNewMedicineName(e.target.value);
                setShowSuggestions(e.target.value.trim().length >= 2);
              }}
              placeholder="e.g. Dolo 650, Pan 40, Azithral"
              autoComplete="off"
            />
          </label>
          <label className={styles.field}>
            Composition
            <input
              name="composition"
              value={newComposition}
              onChange={(e) => setNewComposition(e.target.value)}
              placeholder="e.g. Paracetamol IP 650 mg"
            />
          </label>
          <label className={styles.field}>
            Company *
            <input
              name="company"
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="e.g. Micro Labs"
            />
          </label>
          <label className={styles.field}>
            Pack
            <input
              name="pack"
              value={newPack}
              onChange={(e) => setNewPack(e.target.value)}
              placeholder="Strip of 15 tablets"
            />
          </label>
          <label className={styles.field}>
            Barcode (optional)
            <div style={{ display: "flex", gap: "0.35rem" }}>
              <input
                value={newBarcode}
                onChange={(e) => setNewBarcode(e.target.value)}
                placeholder="Scan or enter EAN/UPC"
              />
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setScanTarget("new")}
              >
                Scan
              </button>
            </div>
          </label>
          <label className={styles.field}>
            MRP (₹)
            <input
              name="mrp"
              type="number"
              step="0.01"
              min="0"
              value={newMrp}
              onChange={(e) => setNewMrp(e.target.value)}
              placeholder="0.00"
            />
          </label>
          {isHospital && (
            <label className={styles.field}>
              Purchase price (₹)
              <input
                name="purchase_price"
                type="number"
                step="0.01"
                min="0"
                value={newPurchasePrice}
                onChange={(e) => setNewPurchasePrice(e.target.value)}
                placeholder="0.00"
              />
            </label>
          )}
          <label className={styles.field}>
            Sale price (₹)
            <input
              name="sale_price"
              type="number"
              step="0.01"
              min="0"
              value={newSalePrice}
              onChange={(e) => setNewSalePrice(e.target.value)}
              placeholder="0.00"
            />
          </label>
        </div>

        {/* Autocomplete suggestions */}
        {showSuggestions && suggestions.length > 0 && (
          <div
            style={{
              marginTop: "0.75rem",
              padding: "0.65rem 0.8rem",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--border-strong)",
              background: "var(--surface-soft, #f8fafc)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.45rem" }}>
              <span className={styles.muted} style={{ fontWeight: 700 }}>
                Quick-fill suggestions (tap to fill):
              </span>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: "0.15rem 0.5rem", fontSize: "0.75rem" }}
                onClick={() => setShowSuggestions(false)}
              >
                Hide
              </button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
              {suggestions.map((s, idx) => (
                <button
                  key={`${s.medicine_name}-${s.company}-${idx}`}
                  type="button"
                  className={styles.secondaryBtn}
                  style={{ fontSize: "0.8rem", textAlign: "left" }}
                  onClick={() => applyCatalogSuggestion(s)}
                >
                  <strong>{s.medicine_name}</strong> · {s.company}
                  {s.mrp !== null ? ` · ₹${s.mrp}` : ""}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Optional 1-step opening batch */}
        <div
          style={{
            marginTop: "0.9rem",
            paddingTop: "0.85rem",
            borderTop: "1px dashed var(--border-strong)",
          }}
        >
          <p className={styles.muted} style={{ marginBottom: "0.55rem", fontWeight: 700 }}>
            Opening batch (optional — fill to stock units immediately)
          </p>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Batch no
              <input
                value={newBatchNo}
                onChange={(e) => setNewBatchNo(e.target.value)}
                placeholder="e.g. DLO26A"
              />
            </label>
            <label className={styles.field}>
              Expiry date
              <input
                type="date"
                value={newExpiryDate}
                onChange={(e) => setNewExpiryDate(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              Opening quantity
              <input
                type="number"
                min="0"
                value={newOpeningQty}
                onChange={(e) => setNewOpeningQty(e.target.value)}
                placeholder="0"
              />
            </label>
          </div>
        </div>

        {itemError && <p className={styles.error}>{itemError}</p>}
        {notice && (
          <p style={{ marginTop: "0.6rem", color: "var(--success)", fontWeight: 700, fontSize: "0.85rem" }}>
            {notice}
          </p>
        )}
        <div className={styles.btnRow}>
          <button type="submit" className={styles.primaryBtn} disabled={busy}>
            {newBatchNo || newOpeningQty ? "Add item & opening batch" : "Add item"}
          </button>
        </div>
      </form>

      {/* Quick filter for inventory table */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.5rem",
          alignItems: "center",
          marginBottom: "0.75rem",
        }}
      >
        <input
          type="search"
          value={tableFilter}
          onChange={(e) => setTableFilter(e.target.value)}
          placeholder="Filter stock by medicine, composition, company, or barcode…"
          aria-label="Filter stock items"
          style={{
            flex: "1 1 18rem",
            minHeight: "2.35rem",
            padding: "0.4rem 0.75rem",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--border-strong)",
            background: "var(--surface)",
          }}
        />
        {tableFilter && (
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setTableFilter("")}
          >
            Clear filter
          </button>
        )}
      </div>

      <div className={styles.tableWrap} style={{ marginBottom: "1.25rem" }}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Medicine</th>
              <th>Company &amp; pack</th>
              <th>Total qty</th>
              <th>Sellable qty</th>
              <th>MRP</th>
              {isHospital && <th>Purchase price</th>}
              <th>Sale price</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredStock.length === 0 ? (
              <tr>
                <td colSpan={isHospital ? 8 : 7} className={styles.muted}>
                  {stock.length === 0
                    ? "No stock items added yet."
                    : "No stock items match your filter."}
                </td>
              </tr>
            ) : (
              filteredStock.map((item) => {
                const itemBatches = batches.filter(
                  (b) => Number(b.stock_item_id) === Number(item.id)
                );
                const isBilledItem = itemBatches.some((b) => billedBatchIds.has(Number(b.id)));
                const sellable = getNonExpiredQuantity(item.id, batches, today);
                const hasExpired = itemBatches.some(
                  (b) => isBatchExpired(b, today) && Number(b.quantity) > 0
                );
                const isExpanded = Number(expandedItemId) === Number(item.id);
                const isEditing = Number(editingItemId) === Number(item.id);

                return (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.medicine_name}</strong>
                      {item.composition && (
                        <div className={styles.muted}>{item.composition}</div>
                      )}
                      {item.barcode && (
                        <div className={styles.muted}>Barcode: {item.barcode}</div>
                      )}
                      <div className={styles.muted}>
                        Updated {formatShortDate(item.updated_at)}
                      </div>
                    </td>
                    <td>
                      {item.company}
                      {item.pack && <div className={styles.muted}>{item.pack}</div>}
                    </td>
                    <td>
                      <strong>{item.quantity}</strong>
                      {hasExpired && (
                        <div className={styles.muted} style={{ color: "#b42324" }}>
                          incl. expired
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        className={
                          sellable === 0
                            ? styles.badgeRed
                            : sellable <= 5
                            ? styles.badgeAmber
                            : styles.badgeGreen
                        }
                      >
                        {sellable}
                      </span>
                    </td>
                    <td>{formatCurrency(item.mrp)}</td>
                    {isHospital && <td>{formatCurrency(item.purchase_price)}</td>}
                    <td>{formatCurrency(item.sale_price)}</td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                        <button
                          type="button"
                          className={isExpanded ? styles.primaryBtn : styles.secondaryBtn}
                          onClick={() => {
                            setExpandedItemId(isExpanded ? null : item.id);
                            setBatchError("");
                          }}
                        >
                          Batches ({itemBatches.length})
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => {
                            if (isEditing) {
                              setEditingItemId(null);
                            } else {
                              setEditingItemId(item.id);
                              setEditBarcode(item.barcode ?? "");
                            }
                            setEditError("");
                          }}
                        >
                          {isEditing ? "Cancel" : "Edit"}
                        </button>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={isBilledItem || busy}
                          title={
                            isBilledItem
                              ? "Referenced in past invoices — zero its batches to clear stock"
                              : "Delete stock item"
                          }
                          style={
                            isBilledItem ? { opacity: 0.45, cursor: "not-allowed" } : undefined
                          }
                          onClick={async () => {
                            const res = await onRemoveStockItem(item.id);
                            if (res?.error) {
                              setNotice("");
                              setItemError(res.error);
                              return;
                            }
                            if (Number(expandedItemId) === Number(item.id)) {
                              setExpandedItemId(null);
                            }
                            setItemError("");
                            setNotice(`Deleted "${item.medicine_name}".`);
                          }}
                        >
                          {isBilledItem ? "In bills" : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {editingItemId !== null && (() => {
        const editingItem = stock.find((i) => Number(i.id) === Number(editingItemId));
        if (!editingItem) return null;
        return (
          <form
            key={editingItem.id}
            className={styles.panel}
            onSubmit={(e) => handleSaveEdit(e, editingItem.id)}
            noValidate
          >
            <h2>Edit {editingItem.medicine_name}</h2>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                Composition
                <input name="composition" defaultValue={editingItem.composition ?? ""} />
              </label>
              <label className={styles.field}>
                Barcode
                <div style={{ display: "flex", gap: "0.35rem" }}>
                  <input
                    value={editBarcode}
                    onChange={(e) => setEditBarcode(e.target.value)}
                    placeholder="Scan or enter EAN/UPC"
                  />
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => setScanTarget("edit")}
                  >
                    Scan
                  </button>
                </div>
              </label>
              <label className={styles.field}>
                MRP (₹)
                <input name="mrp" type="number" step="0.01" min="0" defaultValue={editingItem.mrp ?? ""} />
              </label>
              {isHospital && (
                <label className={styles.field}>
                  Purchase price (₹)
                  <input
                    name="purchase_price"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={editingItem.purchase_price ?? ""}
                  />
                </label>
              )}
              <label className={styles.field}>
                Sale price (₹)
                <input
                  name="sale_price"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={editingItem.sale_price ?? ""}
                />
              </label>
            </div>
            {editError && <p className={styles.error}>{editError}</p>}
            <div className={styles.btnRow}>
              <button type="submit" className={styles.primaryBtn} disabled={busy}>
                Save changes
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setEditingItemId(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        );
      })()}

      {expandedItem && (
        <div className={styles.panel}>
          <h2>Batches for {expandedItem.medicine_name}</h2>
          <p className={styles.sub} style={{ marginBottom: "1rem" }}>
            Expired batches (on or before {today}) are excluded from public visibility and billing.
            {!shop.weekly_confirmed_at && " Confirm weekly stock to publish inventory."}
          </p>

          <form
            onSubmit={(e) => handleAddBatch(e, expandedItem.id)}
            noValidate
            style={{ marginBottom: "1rem" }}
          >
            <div className={styles.formGrid}>
              <label className={styles.field}>
                Batch no *
                <input name="batch_no" placeholder="e.g. PCM26C" />
              </label>
              <label className={styles.field}>
                Expiry date *
                <input name="expiry_date" type="date" />
              </label>
              <label className={styles.field}>
                Quantity *
                <input name="quantity" type="number" min="0" defaultValue="10" />
              </label>
            </div>
            {batchError && <p className={styles.error}>{batchError}</p>}
            <div className={styles.btnRow}>
              <button type="submit" className={styles.primaryBtn} disabled={busy}>
                Add batch
              </button>
            </div>
          </form>

          {expandedBatches.length === 0 ? (
            <p className={styles.muted}>No batches recorded for this item yet.</p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Batch no</th>
                    <th>Expiry date</th>
                    <th>Status</th>
                    <th>Quantity</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {expandedBatches.map((batch) => {
                    const expired = isBatchExpired(batch, today);
                    const isBilled = billedBatchIds.has(Number(batch.id));
                    return (
                      <tr key={batch.id}>
                        <td>
                          <strong>{batch.batch_no}</strong>
                          {isBilled && <div className={styles.muted}>Referenced in bills</div>}
                        </td>
                        <td>{formatShortDate(batch.expiry_date)}</td>
                        <td>
                          {expired ? (
                            <span className={styles.badgeRed}>Expired</span>
                          ) : Number(batch.quantity) === 0 ? (
                            <span className={styles.badgeAmber}>Depleted</span>
                          ) : (
                            <span className={styles.badgeGreen}>Sellable</span>
                          )}
                        </td>
                        <td><strong>{batch.quantity}</strong></td>
                        <td>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              disabled={Number(batch.quantity) === 0 || busy}
                              onClick={() => onAdjustBatchQty(batch.id, Number(batch.quantity) - 1)}
                            >
                              −
                            </button>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              disabled={busy}
                              onClick={() => onAdjustBatchQty(batch.id, Number(batch.quantity) + 1)}
                            >
                              +
                            </button>
                            {Number(batch.quantity) > 0 && (
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                disabled={busy}
                                onClick={async () => {
                                  const res = await onZeroBatch(batch.id);
                                  if (res?.error) setBatchError(res.error);
                                  else setNotice(`Set batch ${batch.batch_no} quantity to 0.`);
                                }}
                              >
                                Zero
                              </button>
                            )}
                            {!isBilled && (
                              <button
                                type="button"
                                className={styles.dangerBtn}
                                disabled={busy}
                                onClick={async () => {
                                  const res = await onDeleteBatch(batch.id);
                                  if (res?.error) {
                                    setBatchError(res.error);
                                    return;
                                  }
                                  setBatchError("");
                                  setNotice(`Removed batch ${batch.batch_no}.`);
                                }}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {scanTarget && (
        <BarcodeScannerModal
          title="Scan medicine barcode"
          onDetected={async (code) => {
            const target = scanTarget;
            setScanTarget(null);
            if (target === "quick") {
              await handleQuickBarcode(code);
            } else if (target === "new") {
              setNewBarcode(code);
              const match = await lookupBarcodeForNewItem(code);
              if (match) {
                applyCatalogSuggestion(match);
                setNotice(`Auto-filled "${match.medicine_name}" from Pharmio catalog.`);
              }
            } else if (target === "edit") {
              setEditBarcode(code);
            }
          }}
          onClose={() => setScanTarget(null)}
        />
      )}
    </>
  );
}
