// Billing console with phone-camera & USB barcode scanning (FEFO batch selection),
// atomic create_sale() billing, printable PDF invoices, and buyer email sending.
"use client";

import { useState } from "react";
import BarcodeScannerModal from "@/components/BarcodeScannerModal";
import {
  EMAIL_REGEX,
  formatCurrency,
  formatShortDate,
  isBatchSellable,
  todayIsoDate,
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
  onCreateSale,
}) {
  const today = todayIsoDate();
  const sellableBatches = batches.filter((b) => isBatchSellable(b, today));
  const itemMap = new Map(stock.map((i) => [Number(i.id), i]));
  const userMap = new Map(team.map((u) => [Number(u.id), u]));
  const nextBillNo =
    sales.reduce((acc, s) => Math.max(acc, Number(s.bill_no)), 0) + 1;

  const [lines, setLines] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [linePrice, setLinePrice] = useState("");
  const [patientName, setPatientName] = useState("");
  const [prescriber, setPrescriber] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");

  const [barcodeInput, setBarcodeInput] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState(null); // { saleId, email }

  // Find sellable batches for a scanned barcode (or batch_no fallback), sorted FEFO (earliest expiry first)
  function addScannedCodeToBill(rawCode) {
    const code = String(rawCode ?? "").trim();
    if (!code) return;

    setError("");

    // 1. Match stock_items.barcode in this shop
    const matchedItem = stock.find(
      (i) => i.barcode && i.barcode.toLowerCase() === code.toLowerCase()
    );

    let candidateBatches = [];
    if (matchedItem) {
      candidateBatches = sellableBatches
        .filter((b) => Number(b.stock_item_id) === Number(matchedItem.id))
        .sort((a, b) =>
          String(formatShortDate(a.expiry_date)).localeCompare(
            String(formatShortDate(b.expiry_date))
          )
        );
    } else {
      // 2. Fallback: match directly by batch_no if someone scans a batch label
      const directBatch = sellableBatches.find(
        (b) => b.batch_no.toLowerCase() === code.toLowerCase()
      );
      if (directBatch) candidateBatches = [directBatch];
    }

    if (!matchedItem && candidateBatches.length === 0) {
      setNotice("");
      setBarcodeInput("");
      setError(`Barcode "${code}" is not in your store inventory. Add or link it in Stock & batches first.`);
      return;
    }

    if (candidateBatches.length === 0) {
      setNotice("");
      setError(`"${matchedItem.medicine_name}" has no non-expired sellable stock batches left.`);
      return;
    }

    // Pick the first FEFO batch that still has room to increment
    let chosenBatch = null;
    for (const batch of candidateBatches) {
      const existing = lines.find((l) => Number(l.batch_id) === Number(batch.id));
      const usedQty = existing ? existing.quantity : 0;
      if (usedQty < Number(batch.quantity)) {
        chosenBatch = batch;
        break;
      }
    }

    if (!chosenBatch) {
      setNotice("");
      setError(
        `All sellable units for "${matchedItem?.medicine_name || code}" are already added to this bill.`
      );
      return;
    }

    const product = itemMap.get(Number(chosenBatch.stock_item_id));
    const unitPrice = Number(product?.sale_price ?? product?.mrp ?? 0);

    setLines((prev) => {
      const existing = prev.find((l) => Number(l.batch_id) === Number(chosenBatch.id));
      if (existing) {
        return prev.map((l) =>
          Number(l.batch_id) === Number(chosenBatch.id)
            ? { ...l, quantity: l.quantity + 1 }
            : l
        );
      }
      return [
        ...prev,
        { batch_id: Number(chosenBatch.id), quantity: 1, unit_price: unitPrice },
      ];
    });

    setBarcodeInput("");
    setNotice(
      `Scanned "${product?.medicine_name ?? "Item"}" (Batch ${chosenBatch.batch_no}, Exp ${formatShortDate(chosenBatch.expiry_date)}) — arranged in bill.`
    );
  }

  function handleSelectBatch(batchIdStr) {
    setSelectedBatchId(batchIdStr);
    const batch = sellableBatches.find((b) => String(b.id) === batchIdStr);
    if (!batch) {
      setLinePrice("");
      return;
    }
    const item = itemMap.get(Number(batch.stock_item_id));
    setLinePrice(String(item?.sale_price ?? item?.mrp ?? 0));
  }

  function handleAddLine(e) {
    e.preventDefault();
    const batch = sellableBatches.find((b) => String(b.id) === selectedBatchId);
    if (!batch) return setError("Choose a non-expired available batch.");

    if (lines.some((l) => Number(l.batch_id) === Number(batch.id))) {
      return setError("Each batch may only appear once per bill.");
    }

    const qty = Number(lineQty);
    const unitPrice = Number(linePrice);
    if (!Number.isInteger(qty) || qty <= 0) {
      return setError("Quantity must be a positive integer.");
    }
    if (qty > Number(batch.quantity)) {
      return setError(`Only ${batch.quantity} available in batch ${batch.batch_no}.`);
    }
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      return setError("Unit price must be a valid number >= 0.");
    }

    setError("");
    setLines((prev) => [
      ...prev,
      { batch_id: Number(batch.id), quantity: qty, unit_price: unitPrice },
    ]);
    setSelectedBatchId("");
    setLineQty("1");
    setLinePrice("");
  }

  function updateLineQty(batchId, nextQty) {
    const batch = sellableBatches.find((b) => Number(b.id) === Number(batchId));
    const maxQty = batch ? Number(batch.quantity) : nextQty;
    const clamped = Math.max(1, Math.min(maxQty, Number(nextQty) || 1));
    setLines((prev) =>
      prev.map((l) => (Number(l.batch_id) === Number(batchId) ? { ...l, quantity: clamped } : l))
    );
  }

  function handleRemoveLine(batchId) {
    setLines((prev) => prev.filter((l) => Number(l.batch_id) !== Number(batchId)));
  }

  async function handleSubmitBill(e) {
    e.preventDefault();
    if (lines.length === 0) {
      setNotice("");
      return setError("Add at least one medicine to the bill.");
    }
    const emailTrimmed = buyerEmail.trim();
    if (emailTrimmed && !EMAIL_REGEX.test(emailTrimmed)) {
      setNotice("");
      return setError("Enter a valid buyer email address (or leave blank).");
    }

    setBusy(true);
    const result = await onCreateSale({
      items: lines,
      patient_name: patientName.trim() || null,
      prescriber: prescriber.trim() || null,
    });
    setBusy(false);

    if (result?.error) {
      setNotice("");
      return setError(result.error);
    }

    setError("");
    setNotice(
      `Issued Bill #${result.sale.bill_no} (INV-${String(result.sale.bill_no).padStart(4, "0")}).`
    );
    setActiveInvoice({ saleId: result.sale.id, email: emailTrimmed });
    setLines([]);
    setPatientName("");
    setPrescriber("");
    setBuyerEmail("");
  }

  const activeSale =
    activeInvoice !== null
      ? sales.find((s) => Number(s.id) === Number(activeInvoice.saleId)) ?? null
      : null;

  const draftTotal = lines.reduce((sum, l) => sum + l.quantity * l.unit_price, 0);

  return (
    <>
      <div className={styles.panel}>
        <h2>New bill (next bill: #{nextBillNo})</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Scan a medicine barcode with your phone camera (or USB scanner) to
          auto-arrange the earliest-expiring sellable batch into the invoice.
        </p>

        {/* Fast barcode scan bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addScannedCodeToBill(barcodeInput);
          }}
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "0.6rem",
            padding: "0.9rem",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--brand-teal-tint)",
            background: "var(--brand-teal-soft)",
            marginBottom: "1.1rem",
          }}
        >
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => setScannerOpen(true)}
          >
            Scan barcode (Camera)
          </button>
          <input
            type="text"
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            placeholder="Or type / USB-scan barcode (e.g. 8901148201019)"
            aria-label="Scan or type barcode"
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
            Add by barcode
          </button>
        </form>

        {/* Manual batch picker */}
        <form onSubmit={handleAddLine} noValidate style={{ marginBottom: "1.1rem" }}>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              Or select batch manually
              <select
                value={selectedBatchId}
                onChange={(e) => handleSelectBatch(e.target.value)}
              >
                <option value="">Select batch…</option>
                {sellableBatches.map((b) => {
                  const item = itemMap.get(Number(b.stock_item_id));
                  return (
                    <option key={b.id} value={String(b.id)}>
                      {item?.medicine_name ?? `Item ${b.stock_item_id}`} — {b.batch_no} (qty {b.quantity}, exp {formatShortDate(b.expiry_date)})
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

        {/* Current bill line items */}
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
                  const batch = batches.find((b) => Number(b.id) === Number(line.batch_id));
                  const item = batch ? itemMap.get(Number(batch.stock_item_id)) : null;
                  return (
                    <tr key={line.batch_id}>
                      <td>
                        <strong>{item?.medicine_name ?? `Batch ${line.batch_id}`}</strong>
                        <div className={styles.muted}>
                          Batch {batch?.batch_no} · Exp {formatShortDate(batch?.expiry_date)}
                          {item?.barcode ? ` · Barcode ${item.barcode}` : ""}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: "0.2rem 0.5rem" }}
                            onClick={() => updateLineQty(line.batch_id, line.quantity - 1)}
                          >
                            −
                          </button>
                          <strong style={{ minWidth: "1.4rem", textAlign: "center" }}>
                            {line.quantity}
                          </strong>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: "0.2rem 0.5rem" }}
                            onClick={() => updateLineQty(line.batch_id, line.quantity + 1)}
                          >
                            +
                          </button>
                        </div>
                      </td>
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
                placeholder="Patient name"
              />
            </label>
            <label className={styles.field}>
              Prescriber (optional)
              <input
                value={prescriber}
                onChange={(e) => setPrescriber(e.target.value)}
                placeholder="Doctor / clinic name"
              />
            </label>
            <label className={styles.field}>
              Buyer email (optional — for invoice email)
              <input
                type="email"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                placeholder="buyer@gmail.com"
              />
            </label>
          </div>

          <div style={{ marginTop: "0.85rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
            <div>
              <span className={styles.muted}>Bill total: </span>
              <strong style={{ fontSize: "1.25rem" }}>{formatCurrency(draftTotal)}</strong>
            </div>
            <button type="submit" className={styles.primaryBtn} disabled={busy}>
              {busy ? "Issuing bill..." : `Issue bill #${nextBillNo}`}
            </button>
          </div>

          {error && <p className={styles.error}>{error}</p>}
          {notice && (
            <p style={{ marginTop: "0.6rem", color: "var(--success)", fontWeight: 700, fontSize: "0.85rem" }}>
              {notice}
            </p>
          )}
        </form>
      </div>

      <div className={styles.panel}>
        <h2>Recent bills</h2>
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
                {sales.map((sale) => {
                  const items = saleItems.filter(
                    (si) => Number(si.sale_id) === Number(sale.id)
                  );
                  const total = items.reduce(
                    (sum, si) => sum + Number(si.quantity) * Number(si.unit_price),
                    0
                  );
                  const seller = userMap.get(Number(sale.sold_by));
                  return (
                    <tr key={sale.id}>
                      <td>
                        <strong>#{sale.bill_no}</strong>
                        <div className={styles.muted}>
                          INV-{String(sale.bill_no).padStart(4, "0")}
                        </div>
                      </td>
                      <td>{formatShortDate(sale.sold_at)}</td>
                      <td>
                        {sale.patient_name || "Walk-in"}
                        {sale.prescriber && (
                          <div className={styles.muted}>Rx: {sale.prescriber}</div>
                        )}
                      </td>
                      <td>
                        {seller ? `${seller.mobile} (${seller.role})` : `User #${sale.sold_by}`}
                      </td>
                      <td>
                        {items.map((si) => {
                          const b = batches.find((x) => Number(x.id) === Number(si.batch_id));
                          const it = b ? itemMap.get(Number(b.stock_item_id)) : null;
                          return (
                            <div key={`${si.sale_id}-${si.batch_id}`} className={styles.muted}>
                              {it?.medicine_name ?? `Batch ${si.batch_id}`} ({b?.batch_no}) ×{" "}
                              {si.quantity} @ {formatCurrency(si.unit_price)}
                            </div>
                          );
                        })}
                      </td>
                      <td><strong>{formatCurrency(total)}</strong></td>
                      <td>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => setActiveInvoice({ saleId: sale.id, email: "" })}
                        >
                          Invoice / Email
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

      {scannerOpen && (
        <BarcodeScannerModal
          title="Scan medicine barcode for billing"
          onDetected={(code) => {
            setScannerOpen(false);
            addScannedCodeToBill(code);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {activeSale && (
        <InvoiceModal
          sale={activeSale}
          items={saleItems.filter((si) => Number(si.sale_id) === Number(activeSale.id))}
          shop={shop}
          licences={licences}
          pharmacists={pharmacists}
          batches={batches}
          stock={stock}
          team={team}
          initialBuyerEmail={activeInvoice.email}
          onClose={() => setActiveInvoice(null)}
        />
      )}
    </>
  );
}
