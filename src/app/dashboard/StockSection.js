// Stock items & batch management aligned to db/schema.sql grants:
//   - stock_items   : INSERT (no qty), UPDATE (composition, mrp, purchase_price, sale_price)
//   - stock_batches : SELECT, INSERT, UPDATE; sync_quantity() keeps stock_items.quantity in sync
//   - deletions     : delete_stock_item() / delete_stock_batch() remove unbilled rows cleanly
//                     while preserving batches referenced by past invoices (sale_items)
"use client";

import { useState } from "react";
import {
  formatCurrency,
  getNonExpiredQuantity,
  isBatchExpired,
} from "@/lib/schema";
import styles from "./workspace.module.css";

export default function StockSection({
  shop,
  stock,
  batches,
  saleItems = [],
  today,
  isHospital,
  onAddStockItem,
  onUpdateStockItem,
  onRemoveStockItem,
  onAddBatch,
  onAdjustBatchQty,
  onDeleteBatch,
  onZeroBatch,
}) {
  const [expandedItemId, setExpandedItemId] = useState(stock[0]?.id ?? null);
  const [editingItemId, setEditingItemId] = useState(null);
  const [itemError, setItemError] = useState("");
  const [batchError, setBatchError] = useState("");
  const [editError, setEditError] = useState("");
  const [notice, setNotice] = useState("");

  function handleAddItem(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const medicine_name = String(data.get("medicine_name") ?? "").trim();
    const composition = String(data.get("composition") ?? "").trim() || null;
    const company = String(data.get("company") ?? "").trim();
    const pack = String(data.get("pack") ?? "").trim();
    const mrpRaw = String(data.get("mrp") ?? "").trim();
    const purchaseRaw = String(data.get("purchase_price") ?? "").trim();
    const saleRaw = String(data.get("sale_price") ?? "").trim();

    if (!medicine_name || !company) {
      setNotice("");
      return setItemError("medicine_name and company are required.");
    }

    const isDuplicate = stock.some(
      (i) =>
        i.medicine_name.toLowerCase() === medicine_name.toLowerCase() &&
        i.company.toLowerCase() === company.toLowerCase() &&
        i.pack.toLowerCase() === pack.toLowerCase()
    );
    if (isDuplicate) {
      setNotice("");
      return setItemError(
        "Duplicate item: stock_unique requires unique (medicine_name, company, pack) per shop."
      );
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

    const newId = onAddStockItem({
      medicine_name,
      composition,
      company,
      pack,
      mrp,
      purchase_price: isHospital ? purchase_price : null,
      sale_price,
    });
    setItemError("");
    setNotice(
      `Added "${medicine_name}" with quantity = 0. Add a batch below to put units in stock.`
    );
    setExpandedItemId(newId);
    e.currentTarget.reset();
  }

  function handleSaveEdit(e, itemId) {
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

    onUpdateStockItem(itemId, {
      composition,
      mrp,
      purchase_price: isHospital ? purchase_price : undefined,
      sale_price,
    });
    setEditError("");
    setEditingItemId(null);
    setNotice("Updated composition/pricing (only columns granted to shop_app).");
  }

  function handleAddBatch(e, stockItemId) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const batch_no = String(data.get("batch_no") ?? "").trim();
    const expiry_date = String(data.get("expiry_date") ?? "").trim();
    const quantity = Number(data.get("quantity"));

    if (!batch_no || !expiry_date) {
      return setBatchError("batch_no and expiry_date are required.");
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      return setBatchError("quantity must be an integer >= 0.");
    }

    const dup = batches.some(
      (b) =>
        b.stock_item_id === stockItemId &&
        b.batch_no.toLowerCase() === batch_no.toLowerCase()
    );
    if (dup) {
      return setBatchError(
        "Duplicate batch_no for this item (UNIQUE (stock_item_id, batch_no))."
      );
    }

    onAddBatch({ stock_item_id: stockItemId, batch_no, expiry_date, quantity });
    setBatchError("");
    setNotice(
      `Added batch ${batch_no} (${quantity} units). Trigger batch_sync updated stock_items.quantity and stock_updated_at.`
    );
    e.currentTarget.reset();
  }

  const billedBatchIds = new Set(saleItems.map((si) => si.batch_id));
  const expandedItem = stock.find((i) => i.id === expandedItemId) ?? null;
  const expandedBatches = expandedItem
    ? batches.filter((b) => b.stock_item_id === expandedItem.id)
    : [];

  return (
    <>
      <form className={styles.panel} onSubmit={handleAddItem} noValidate>
        <h2>
          Add stock item (<code>stock_items</code>)
        </h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          <code>quantity</code> is not editable directly by <code>shop_app</code>{" "}
          — it starts at <strong>0</strong> and is synced automatically from{" "}
          <code>stock_batches</code>.
        </p>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Medicine name *
            <input name="medicine_name" placeholder="e.g. Ibuprofen 400 mg" />
          </label>
          <label className={styles.field}>
            Composition
            <input name="composition" placeholder="e.g. Ibuprofen IP 400 mg" />
          </label>
          <label className={styles.field}>
            Company *
            <input name="company" placeholder="e.g. Abbott" />
          </label>
          <label className={styles.field}>
            Pack (part of stock_unique)
            <input name="pack" placeholder="Strip of 15 tablets" />
          </label>
          <label className={styles.field}>
            MRP (₹)
            <input name="mrp" type="number" step="0.01" min="0" placeholder="0.00" />
          </label>
          {isHospital && (
            <label className={styles.field}>
              Purchase price (₹, hospital)
              <input
                name="purchase_price"
                type="number"
                step="0.01"
                min="0"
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
              placeholder="0.00"
            />
          </label>
        </div>
        {itemError && <p className={styles.error}>{itemError}</p>}
        {notice && (
          <p style={{ marginTop: "0.6rem", color: "var(--success)", fontWeight: 700, fontSize: "0.85rem" }}>
            {notice}
          </p>
        )}
        <div className={styles.btnRow}>
          <button type="submit" className={styles.primaryBtn}>
            Add item (qty = 0)
          </button>
        </div>
      </form>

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
            {stock.map((item) => {
              const itemBatches = batches.filter((b) => b.stock_item_id === item.id);
              const isBilledItem = itemBatches.some((b) => billedBatchIds.has(b.id));
              const sellable = getNonExpiredQuantity(item.id, batches, today);
              const hasExpired = itemBatches.some((b) => isBatchExpired(b, today) && b.quantity > 0);
              const isExpanded = expandedItemId === item.id;
              const isEditing = editingItemId === item.id;

              return (
                <tr key={item.id}>
                  <td>
                    <strong>{item.medicine_name}</strong>
                    {item.composition && (
                      <div className={styles.muted}>{item.composition}</div>
                    )}
                    <div className={styles.muted}>Updated {item.updated_at}</div>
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
                          setEditingItemId(isEditing ? null : item.id);
                          setEditError("");
                        }}
                      >
                        {isEditing ? "Cancel" : "Edit"}
                      </button>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        disabled={isBilledItem}
                        title={
                          isBilledItem
                            ? "Already used in past invoices — zero its batches to clear stock"
                            : itemBatches.length > 0
                            ? `Delete item and ${itemBatches.length} unbilled batch(es)`
                            : "Delete stock item"
                        }
                        style={
                          isBilledItem
                            ? { opacity: 0.45, cursor: "not-allowed" }
                            : undefined
                        }
                        onClick={() => {
                          const res = onRemoveStockItem(item.id);
                          if (res?.error) {
                            setNotice("");
                            setItemError(res.error);
                            return;
                          }
                          if (expandedItemId === item.id) setExpandedItemId(null);
                          setItemError("");
                          setNotice(
                            res?.removedBatchCount > 0
                              ? `Deleted "${item.medicine_name}" and its ${res.removedBatchCount} unbilled batch(es) via delete_stock_item().`
                              : `Deleted "${item.medicine_name}".`
                          );
                        }}
                      >
                        {isBilledItem ? "In bills" : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Inline editor for UPDATE-granted columns on stock_items */}
      {editingItemId !== null && (() => {
        const editingItem = stock.find((i) => i.id === editingItemId);
        if (!editingItem) return null;
        return (
          <form
            key={editingItem.id}
            className={styles.panel}
            onSubmit={(e) => handleSaveEdit(e, editingItem.id)}
            noValidate
          >
            <h2>
              Edit <code>{editingItem.medicine_name}</code> (allowed columns only)
            </h2>
            <p className={styles.sub} style={{ marginBottom: "1rem" }}>
              <code>
                GRANT UPDATE (composition, mrp, purchase_price, sale_price) ON stock_items TO shop_app
              </code>
              . <code>medicine_name</code>, <code>company</code>, <code>pack</code>, and{" "}
              <code>quantity</code> are locked.
            </p>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                Composition
                <input name="composition" defaultValue={editingItem.composition ?? ""} />
              </label>
              <label className={styles.field}>
                MRP (₹)
                <input
                  name="mrp"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={editingItem.mrp ?? ""}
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
              <button type="submit" className={styles.primaryBtn}>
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

      {/* Batches panel for selected item (stock_batches) */}
      {expandedItem && (
        <div className={styles.panel}>
          <h2>
            Batches for {expandedItem.medicine_name} (<code>stock_batches</code>)
          </h2>
          <p className={styles.sub} style={{ marginBottom: "1rem" }}>
            Unbilled batches can be deleted via <code>delete_stock_batch()</code>;
            billed batches stay intact for invoice history (use <strong>Zero</strong> to
            mark them out of stock). Expired batches (<code>expiry_date &lt;= {today}</code>)
            are excluded from <code>public_stock</code> and blocked in billing.
            {!shop.weekly_confirmed_at && " Confirm weekly stock to make batches visible publicly."}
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
                <input name="expiry_date" type="date" defaultValue="2028-06-30" />
              </label>
              <label className={styles.field}>
                Quantity *
                <input name="quantity" type="number" min="0" defaultValue="10" />
              </label>
            </div>
            {batchError && <p className={styles.error}>{batchError}</p>}
            <div className={styles.btnRow}>
              <button type="submit" className={styles.primaryBtn}>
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
                    <th>Adjust qty</th>
                  </tr>
                </thead>
                <tbody>
                  {expandedBatches.map((batch) => {
                    const expired = isBatchExpired(batch, today);
                    const isBilled = billedBatchIds.has(batch.id);
                    return (
                      <tr key={batch.id}>
                        <td>
                          <strong>{batch.batch_no}</strong>
                          {isBilled && (
                            <div className={styles.muted}>Referenced in bills</div>
                          )}
                        </td>
                        <td>{batch.expiry_date}</td>
                        <td>
                          {expired ? (
                            <span className={styles.badgeRed}>Expired (hidden)</span>
                          ) : batch.quantity === 0 ? (
                            <span className={styles.badgeAmber}>Depleted</span>
                          ) : (
                            <span className={styles.badgeGreen}>Sellable</span>
                          )}
                        </td>
                        <td>
                          <strong>{batch.quantity}</strong>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              disabled={batch.quantity === 0}
                              onClick={() => onAdjustBatchQty(batch.id, -1)}
                              aria-label={`Decrease quantity for batch ${batch.batch_no}`}
                            >
                              −
                            </button>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => onAdjustBatchQty(batch.id, 1)}
                              aria-label={`Increase quantity for batch ${batch.batch_no}`}
                            >
                              +
                            </button>
                            {batch.quantity > 0 && (
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                onClick={() => {
                                  onZeroBatch(batch.id);
                                  setBatchError("");
                                  setNotice(`Set batch ${batch.batch_no} quantity to 0.`);
                                }}
                              >
                                Zero
                              </button>
                            )}
                            {!isBilled && (
                              <button
                                type="button"
                                className={styles.dangerBtn}
                                onClick={() => {
                                  const res = onDeleteBatch(batch.id);
                                  if (res?.error) {
                                    setBatchError(res.error);
                                    return;
                                  }
                                  setBatchError("");
                                  setNotice(
                                    `Deleted unbilled batch ${batch.batch_no} via delete_stock_batch().`
                                  );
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
    </>
  );
}
