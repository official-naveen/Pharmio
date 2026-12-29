// Billing console mirroring create_sale(p_items, p_patient, p_prescriber), sales & sale_items.
// Note: billing deducts from stock_batches and updates stock_items.quantity / stock_updated_at,
// but does NOT update shops.weekly_confirmed_at (compulsory weekly confirmation is separate).
"use client";

import { useState } from "react";
import {
  formatCurrency,
  getNextBillNo,
  isBatchSellable,
} from "@/lib/schema";
import InvoiceModal from "./InvoiceModal";
import styles from "./workspace.module.css";

export default function BillingSection({
  shop,
  licences,
  pharmacists,
  stock,
  batches,
  sales,
  saleItems,
  team,
  today,
  onCreateSale,
}) {
  const sellableBatches = batches.filter((b) => isBatchSellable(b, today));
  const itemMap = new Map(stock.map((i) => [i.id, i]));
  const userMap = new Map(team.map((u) => [u.id, u]));
  const nextBillNo = getNextBillNo(shop.id, sales);

  const [lines, setLines] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [linePrice, setLinePrice] = useState("");
  const [patientName, setPatientName] = useState("");
  const [prescriber, setPrescriber] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeInvoiceId, setActiveInvoiceId] = useState(null);

  function handleSelectBatch(batchIdStr) {
    setSelectedBatchId(batchIdStr);
    const batch = sellableBatches.find((b) => String(b.id) === batchIdStr);
    if (!batch) {
      setLinePrice("");
      return;
    }
    const item = itemMap.get(batch.stock_item_id);
    const suggested = item?.sale_price ?? item?.mrp ?? 0;
    setLinePrice(String(suggested));
  }

  function handleAddLine(e) {
    e.preventDefault();
    const batch = sellableBatches.find((b) => String(b.id) === selectedBatchId);
    if (!batch) return setError("Choose a non-expired available batch.");

    if (lines.some((l) => l.batch_id === batch.id)) {
      return setError("Each batch may only appear once per bill (PK (sale_id, batch_id)).");
    }

    const qty = Number(lineQty);
    const unitPrice = Number(linePrice);
    if (!Number.isInteger(qty) || qty <= 0) {
      return setError("Quantity must be a positive integer.");
    }
    if (qty > batch.quantity) {
      return setError(`Only ${batch.quantity} available in batch ${batch.batch_no}.`);
    }
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      return setError("Unit price must be a valid number >= 0.");
    }

    setError("");
    setLines((prev) => [
      ...prev,
      { batch_id: batch.id, quantity: qty, unit_price: unitPrice },
    ]);
    setSelectedBatchId("");
    setLineQty("1");
    setLinePrice("");
  }

  function handleRemoveLine(batchId) {
    setLines((prev) => prev.filter((l) => l.batch_id !== batchId));
  }

  function handleSubmitBill(e) {
    e.preventDefault();
    if (lines.length === 0) {
      setNotice("");
      return setError("Empty bill: add at least one batch line item.");
    }

    const result = onCreateSale({
      items: lines,
      patient_name: patientName.trim() || null,
      prescriber: prescriber.trim() || null,
    });
    if (result?.error) {
      setNotice("");
      return setError(result.error);
    }

    setError("");
    setNotice(
      `Issued Bill #${result.bill_no} (INV-${String(result.bill_no).padStart(4, "0")}). Batch quantities and stock_updated_at updated — weekly_confirmed_at was NOT changed.`
    );
    setActiveInvoiceId(result.sale_id);
    setLines([]);
    setPatientName("");
    setPrescriber("");
  }

  const activeSale =
    activeInvoiceId !== null
      ? sales.find((s) => s.id === activeInvoiceId) ?? null
      : null;

  const draftTotal = lines.reduce((sum, l) => sum + l.quantity * l.unit_price, 0);

  return (
    <>
      <div className={styles.panel}>
        <h2>
          New bill (<code>create_sale()</code> · next <code>bill_no</code>: #{nextBillNo})
        </h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Only non-expired batches (<code>expiry_date &gt; {today}</code>) with{" "}
          <code>quantity &gt; 0</code> can be billed. Billing alone does{" "}
          <strong>not</strong> satisfy weekly stock confirmation.
        </p>

        <form onSubmit={handleAddLine} noValidate style={{ marginBottom: "1.1rem" }}>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Sellable batch *
              <select
                value={selectedBatchId}
                onChange={(e) => handleSelectBatch(e.target.value)}
              >
                <option value="">Select batch…</option>
                {sellableBatches.map((b) => {
                  const item = itemMap.get(b.stock_item_id);
                  return (
                    <option key={b.id} value={String(b.id)}>
                      {item?.medicine_name ?? `Item ${b.stock_item_id}`} — {b.batch_no} (qty {b.quantity}, exp {b.expiry_date})
                    </option>
                  );
                })}
              </select>
            </label>
            <label className={styles.field}>
              Quantity *
              <input
                type="number"
                min="1"
                value={lineQty}
                onChange={(e) => setLineQty(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              Unit price (₹) *
              <input
                type="number"
                step="0.01"
                min="0"
                value={linePrice}
                onChange={(e) => setLinePrice(e.target.value)}
                placeholder="0.00"
              />
            </label>
          </div>
          <div className={styles.btnRow}>
            <button type="submit" className={styles.secondaryBtn}>
              + Add line item
            </button>
          </div>
        </form>

        {lines.length > 0 && (
          <div className={styles.tableWrap} style={{ marginBottom: "1rem" }}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Medicine / batch</th>
                  <th>Qty</th>
                  <th>Unit price</th>
                  <th>Line total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const batch = batches.find((b) => b.id === line.batch_id);
                  const item = batch ? itemMap.get(batch.stock_item_id) : null;
                  return (
                    <tr key={line.batch_id}>
                      <td>
                        <strong>{item?.medicine_name ?? `Batch ${line.batch_id}`}</strong>
                        <div className={styles.muted}>
                          Batch {batch?.batch_no} · Exp {batch?.expiry_date}
                        </div>
                      </td>
                      <td>{line.quantity}</td>
                      <td>{formatCurrency(line.unit_price)}</td>
                      <td><strong>{formatCurrency(line.quantity * line.unit_price)}</strong></td>
                      <td>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          onClick={() => handleRemoveLine(line.batch_id)}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <form onSubmit={handleSubmitBill} noValidate>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Patient name (optional)
              <input
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="e.g. Asha Mehta"
              />
            </label>
            <label className={styles.field}>
              Prescriber (optional)
              <input
                value={prescriber}
                onChange={(e) => setPrescriber(e.target.value)}
                placeholder="e.g. Dr. S. Kulkarni"
              />
            </label>
            <div className={styles.field} style={{ justifyContent: "flex-end" }}>
              <span className={styles.muted}>Bill total</span>
              <strong style={{ fontSize: "1.25rem" }}>
                {formatCurrency(draftTotal)}
              </strong>
            </div>
          </div>

          {error && <p className={styles.error}>{error}</p>}
          {notice && (
            <p style={{ marginTop: "0.6rem", color: "var(--success)", fontWeight: 700, fontSize: "0.85rem" }}>
              {notice}
            </p>
          )}
          <div className={styles.btnRow}>
            <button type="submit" className={styles.primaryBtn}>
              Issue bill #{nextBillNo}
            </button>
          </div>
        </form>
      </div>

      <div className={styles.panel}>
        <h2>
          Recent bills (<code>sales</code> &amp; <code>sale_items</code> — SELECT only for{" "}
          <code>shop_app</code>)
        </h2>
        {sales.length === 0 ? (
          <p className={styles.sub}>No bills recorded yet for this shop.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Bill #</th>
                  <th>Date</th>
                  <th>Patient / prescriber</th>
                  <th>Sold by</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Invoice</th>
                </tr>
              </thead>
              <tbody>
                {[...sales]
                  .sort((a, b) => b.bill_no - a.bill_no)
                  .map((sale) => {
                    const items = saleItems.filter((si) => si.sale_id === sale.id);
                    const total = items.reduce(
                      (sum, si) => sum + si.quantity * si.unit_price,
                      0
                    );
                    const seller = userMap.get(sale.sold_by);
                    return (
                      <tr key={sale.id}>
                        <td>
                          <strong>#{sale.bill_no}</strong>
                          <div className={styles.muted}>
                            INV-{String(sale.bill_no).padStart(4, "0")}
                          </div>
                        </td>
                        <td>{sale.sold_at}</td>
                        <td>
                          {sale.patient_name || "Walk-in"}
                          {sale.prescriber && (
                            <div className={styles.muted}>Rx: {sale.prescriber}</div>
                          )}
                        </td>
                        <td>
                          {seller ? `${seller.mobile} (${seller.role})` : `User ${sale.sold_by}`}
                        </td>
                        <td>
                          {items.map((si) => {
                            const b = batches.find((x) => x.id === si.batch_id);
                            const it = b ? itemMap.get(b.stock_item_id) : null;
                            return (
                              <div key={`${si.sale_id}-${si.batch_id}`} className={styles.muted}>
                                {it?.medicine_name ?? `Batch ${si.batch_id}`} ({b?.batch_no}) ×{" "}
                                {si.quantity} @ {formatCurrency(si.unit_price)}
                              </div>
                            );
                          })}
                        </td>
                        <td>
                          <strong>{formatCurrency(total)}</strong>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => setActiveInvoiceId(sale.id)}
                          >
                            View invoice
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeSale && (
        <InvoiceModal
          sale={activeSale}
          items={saleItems.filter((si) => si.sale_id === activeSale.id)}
          shop={shop}
          licences={licences}
          pharmacists={pharmacists}
          batches={batches}
          stock={stock}
          team={team}
          onClose={() => setActiveInvoiceId(null)}
        />
      )}
    </>
  );
}
