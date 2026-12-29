// Printable Pharmacy Tax Invoice / Cash Memo modal built purely from existing schema fields:
//   shops, licences (verified), pharmacists (active), sales, sale_items, stock_batches, stock_items, users
// Printing uses an isolated hidden <iframe> with self-contained HTML/CSS so:
//   1. Zero blank trailing pages from the underlying dashboard layout
//   2. Shop header, Pharmio logo, colors, borders, and signature footer always print faithfully
//   3. Download HTML uses the exact same template with the Pharmio logo embedded as a data URI
"use client";

import { useEffect, useState } from "react";
import {
  formatCurrency,
  getShopTypeLabel,
} from "@/lib/schema";
import styles from "./invoice.module.css";

function formatInvoiceNo(billNo) {
  return `INV-${String(billNo).padStart(4, "0")}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Lightweight Indian Rupee amount-in-words helper
const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n) {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function threeDigits(n) {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return `${h ? `${ONES[h]} Hundred${rem ? " " : ""}` : ""}${rem ? twoDigits(rem) : ""}`;
}

function amountInWords(amount) {
  const totalPaise = Math.round(Number(amount || 0) * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  const toIndian = (num) => {
    if (num === 0) return "Zero";
    const parts = [];
    const crore = Math.floor(num / 10000000);
    num %= 10000000;
    const lakh = Math.floor(num / 100000);
    num %= 100000;
    const thousand = Math.floor(num / 1000);
    num %= 1000;
    if (crore) parts.push(`${toIndian(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (num) parts.push(threeDigits(num));
    return parts.join(" ");
  };

  const rPart = `${toIndian(rupees)} ${rupees === 1 ? "Rupee" : "Rupees"}`;
  const pPart = paise ? ` and ${twoDigits(paise)} Paise` : "";
  return `${rPart}${pPart} Only`;
}

// Convert logo URL to base64 data URI so downloaded standalone HTML files show the logo offline
async function fetchLogoDataUri() {
  try {
    const res = await fetch("/images/pharmio-mark.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export default function InvoiceModal({
  sale,
  items,
  shop,
  licences,
  pharmacists,
  batches,
  stock,
  team,
  onClose,
}) {
  const [format, setFormat] = useState("a4"); // "a4" | "thermal"
  const [printing, setPrinting] = useState(false);

  // Close with Escape
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const batchMap = new Map(batches.map((b) => [b.id, b]));
  const itemMap = new Map(stock.map((i) => [i.id, i]));
  const seller = team.find((u) => u.id === sale.sold_by);
  const verifiedLicences = licences.filter((l) => Boolean(l.verified_at));
  const activePharmacist = pharmacists.find((p) => p.active_to === null) ?? null;

  const invoiceNo = formatInvoiceNo(sale.bill_no);

  const enrichedLines = items.map((si, idx) => {
    const batch = batchMap.get(si.batch_id);
    const product = batch ? itemMap.get(batch.stock_item_id) : null;
    const lineTotal = si.quantity * Number(si.unit_price);
    const mrp = product?.mrp ?? null;
    const mrpTotal = mrp !== null ? si.quantity * Number(mrp) : lineTotal;
    return {
      key: `${si.sale_id}-${si.batch_id}`,
      index: idx + 1,
      name: product?.medicine_name ?? `Batch ${si.batch_id}`,
      company: product?.company ?? "",
      pack: product?.pack ?? "",
      batchNo: batch?.batch_no ?? "—",
      expiry: batch?.expiry_date ?? "—",
      qty: si.quantity,
      unitPrice: Number(si.unit_price),
      mrp,
      lineTotal,
      mrpTotal,
    };
  });

  const totalUnits = enrichedLines.reduce((sum, l) => sum + l.qty, 0);
  const grandTotal = enrichedLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const totalMrp = enrichedLines.reduce((sum, l) => sum + l.mrpTotal, 0);
  const savings = Math.max(0, totalMrp - grandTotal);

  function buildInvoiceHtml(logoSrc) {
    const isThermal = format === "thermal";
    const rowsHtml = enrichedLines
      .map(
        (l) => `<tr>
          <td>${l.index}</td>
          <td>
            <div class="iname">${escapeHtml(l.name)}</div>
            <div class="isub">${escapeHtml(isThermal ? `${l.batchNo} · Exp ${l.expiry}` : `${l.company}${l.pack ? ` · ${l.pack}` : ""}`)}</div>
          </td>
          ${isThermal ? "" : `<td>${escapeHtml(l.batchNo)}</td><td>${escapeHtml(l.expiry)}</td>`}
          <td class="num">${l.qty}</td>
          ${isThermal ? "" : `<td class="num">${l.mrp !== null ? formatCurrency(l.mrp) : "—"}</td>`}
          <td class="num">${formatCurrency(l.unitPrice)}</td>
          <td class="num"><strong>${formatCurrency(l.lineTotal)}</strong></td>
        </tr>`
      )
      .join("");

    const licHtml = verifiedLicences
      .map((l) => `Form ${escapeHtml(l.form_type)}: ${escapeHtml(l.licence_no)}`)
      .join(" · ");

    const logoTag = logoSrc
      ? `<img src="${escapeHtml(logoSrc)}" alt="Pharmio" class="logo" />`
      : "";

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(invoiceNo)} - ${escapeHtml(shop.name)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    @page { size: ${isThermal ? "80mm auto" : "A4 portrait"}; margin: ${isThermal ? "4mm" : "12mm"}; }
    body {
      font-family: "Manrope", system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #0b2427;
      background: #ffffff;
      font-size: ${isThermal ? "11px" : "12.5px"};
      line-height: 1.45;
      padding: ${isThermal ? "0" : "6px"};
    }
    .paper {
      width: 100%;
      max-width: ${isThermal ? "72mm" : "760px"};
      margin: 0 auto;
    }
    .hdr {
      display: flex;
      ${isThermal ? "flex-direction: column; align-items: center; text-align: center;" : "justify-content: space-between; align-items: flex-start;"}
      gap: 14px;
      padding-bottom: 14px;
      border-bottom: ${isThermal ? "1.5px dashed #3d565b" : "2px solid #026872"};
    }
    .brand-strip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px 3px 5px;
      border-radius: 999px;
      border: 1px solid #d5eaea;
      background: #f4fafa;
      margin-bottom: 6px;
    }
    .logo { width: 18px; height: 18px; object-fit: contain; display: block; }
    .brand-txt { font-size: 11px; font-weight: 800; color: #026872; letter-spacing: -0.01em; }
    .shop-name { font-size: ${isThermal ? "16px" : "21px"}; font-weight: 800; color: #023b42; letter-spacing: -0.02em; }
    .type-tag {
      display: inline-block;
      margin-top: 3px;
      padding: 2px 7px;
      border-radius: 4px;
      background: #eaf4f4;
      color: #026872;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .muted { color: #466066; font-size: ${isThermal ? "10.5px" : "11.5px"}; margin-top: 2px; }
    .lic { margin-top: 5px; font-size: ${isThermal ? "10px" : "11px"}; color: #3d565b; }
    .inv-block { ${isThermal ? "text-align: center;" : "text-align: right;"} flex-shrink: 0; }
    .doc-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.09em; color: #fd6364; }
    .doc-no { font-size: ${isThermal ? "16px" : "20px"}; font-weight: 800; color: #0b2427; margin-top: 2px; }
    .meta {
      display: grid;
      grid-template-columns: ${isThermal ? "1fr" : "1fr 1fr"};
      gap: ${isThermal ? "6px" : "16px"};
      padding: 11px 0;
      border-bottom: ${isThermal ? "1px dashed #9fb2b5" : "1px solid #dce8e9"};
    }
    .mlabel { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #5d767b; margin-bottom: 2px; }
    .mstrong { font-weight: 700; color: #0b2427; }
    table.items { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: ${isThermal ? "10.5px" : "12px"}; }
    table.items th {
      padding: 7px 5px;
      background: #f4fafa;
      border-bottom: 1.5px solid #026872;
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #024950;
      text-align: left;
      white-space: nowrap;
    }
    table.items td { padding: 7px 5px; border-bottom: 1px solid #e6efef; vertical-align: top; }
    .num { text-align: right !important; white-space: nowrap; }
    .iname { font-weight: 700; color: #0b2427; }
    .isub { font-size: ${isThermal ? "9.5px" : "10.5px"}; color: #5d767b; margin-top: 1px; }
    .totals {
      display: flex;
      ${isThermal ? "flex-direction: column; gap: 10px;" : "justify-content: space-between; align-items: flex-start; gap: 18px;"}
      margin-top: 14px;
      padding-top: 10px;
      border-top: ${isThermal ? "1.5px dashed #3d565b" : "1.5px solid #026872"};
    }
    .words { font-size: 11.5px; font-weight: 700; color: #0b2427; margin-top: 2px; }
    .savings {
      display: inline-block;
      margin-top: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      background: #e3f7ed;
      color: #0c7a4e;
      font-size: 10.5px;
      font-weight: 700;
    }
    table.sum { min-width: ${isThermal ? "100%" : "210px"}; border-collapse: collapse; margin-left: auto; }
    table.sum td { padding: 3px 0; font-size: 12px; }
    table.sum td:last-child { text-align: right; font-weight: 700; padding-left: 14px; }
    table.sum tr.grand td { padding-top: 6px; border-top: 1px solid #c2d6d8; font-size: 15px; font-weight: 800; color: #023b42; }
    .ftr {
      display: flex;
      ${isThermal ? "flex-direction: column; align-items: center; text-align: center;" : "justify-content: space-between; align-items: flex-end;"}
      gap: 14px;
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px dashed #c2d6d8;
      font-size: 10.5px;
      color: #5d767b;
    }
    .fbrand { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 3px; }
    .fbrand .logo { width: 15px; height: 15px; }
    .fbrand span { font-size: 11px; font-weight: 800; color: #026872; }
    .sig { ${isThermal ? "text-align: center;" : "text-align: right;"} }
    .sig-line { width: 150px; border-top: 1px solid #3d565b; margin: 22px 0 4px ${isThermal ? "auto" : "auto"}; margin-right: ${isThermal ? "auto" : "0"}; }
    @media screen { body { padding: 24px; } }
  </style>
</head>
<body>
  <div class="paper">
    <div class="hdr">
      <div>
        <div class="brand-strip">${logoTag}<span class="brand-txt">Powered by Pharmio</span></div>
        <h1 class="shop-name">${escapeHtml(shop.name)}</h1>
        <span class="type-tag">${escapeHtml(getShopTypeLabel(shop.type))}</span>
        <p class="muted">${escapeHtml(shop.address)}, ${escapeHtml(shop.district)} — ${escapeHtml(shop.pincode)}</p>
        <p class="muted">Ph: ${escapeHtml(shop.phone)}${shop.email ? ` · ${escapeHtml(shop.email)}` : ""}</p>
        ${shop.gstin ? `<p class="muted"><strong>GSTIN:</strong> ${escapeHtml(shop.gstin)}</p>` : ""}
        ${licHtml ? `<p class="lic"><strong>Drug Lic.:</strong> ${licHtml}</p>` : ""}
      </div>
      <div class="inv-block">
        <div class="doc-title">Cash Memo / Invoice</div>
        <div class="doc-no">${escapeHtml(invoiceNo)}</div>
        <p class="muted"><strong>Bill #:</strong> ${escapeHtml(sale.bill_no)}</p>
        <p class="muted"><strong>Date:</strong> ${escapeHtml(sale.sold_at)}</p>
      </div>
    </div>

    <div class="meta">
      <div>
        <div class="mlabel">Patient &amp; prescriber</div>
        <div class="mstrong">${escapeHtml(sale.patient_name || "Walk-in customer")}</div>
        <div class="muted">Prescriber: ${escapeHtml(sale.prescriber || "Not specified")}</div>
      </div>
      <div>
        <div class="mlabel">Dispensed by</div>
        <div class="mstrong">${escapeHtml(activePharmacist ? activePharmacist.name : "Registered Pharmacist")}</div>
        <div class="muted">${escapeHtml(activePharmacist ? `Reg: ${activePharmacist.registration_no}` : "Reg: —")}${seller ? ` · Billed by ${escapeHtml(seller.mobile)} (${escapeHtml(seller.role)})` : ""}</div>
      </div>
    </div>

    <table class="items">
      <thead>
        <tr>
          <th>#</th>
          <th>Medicine</th>
          ${isThermal ? "" : "<th>Batch</th><th>Exp</th>"}
          <th class="num">Qty</th>
          ${isThermal ? "" : '<th class="num">MRP</th>'}
          <th class="num">Rate</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div>
        <div class="mlabel">Amount in words</div>
        <div class="words">${escapeHtml(amountInWords(grandTotal))}</div>
        ${savings > 0.009 ? `<span class="savings">You saved ${formatCurrency(savings)} off MRP</span>` : ""}
      </div>
      <table class="sum">
        <tbody>
          <tr><td>Items / units</td><td>${enrichedLines.length} / ${totalUnits}</td></tr>
          ${savings > 0.009 ? `<tr><td>Total MRP</td><td>${formatCurrency(totalMrp)}</td></tr>` : ""}
          <tr class="grand"><td>Grand Total</td><td>${formatCurrency(grandTotal)}</td></tr>
        </tbody>
      </table>
    </div>

    <div class="ftr">
      <div>
        <div class="fbrand">${logoTag}<span>Pharmio · ${escapeHtml(shop.subdomain)}.pharmio.in</span></div>
        <div>Thank you! Please verify medicine name, batch &amp; expiry at the counter.</div>
      </div>
      <div class="sig">
        <div class="sig-line"></div>
        <div>Authorized Signatory / Pharmacist</div>
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  // Print using an isolated hidden iframe so there are zero blank trailing pages
  async function handlePrint() {
    setPrinting(true);
    try {
      const logoUri = (await fetchLogoDataUri()) || `${window.location.origin}/images/pharmio-mark.png`;
      const html = buildInvoiceHtml(logoUri);

      const iframe = document.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      document.body.appendChild(iframe);

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) {
        iframe.remove();
        setPrinting(false);
        return;
      }

      doc.open();
      doc.write(html);
      doc.close();

      let printed = false;
      const runPrint = () => {
        if (printed) return;
        printed = true;
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          window.setTimeout(() => {
            iframe.remove();
            setPrinting(false);
          }, 1200);
        }
      };

      const img = doc.querySelector("img.logo");
      if (img && !img.complete) {
        img.addEventListener("load", runPrint, { once: true });
        img.addEventListener("error", runPrint, { once: true });
        window.setTimeout(runPrint, 800);
      } else {
        window.setTimeout(runPrint, 120);
      }
    } catch {
      setPrinting(false);
    }
  }

  async function handleDownloadHtml() {
    const logoUri = (await fetchLogoDataUri()) || `${window.location.origin}/images/pharmio-mark.png`;
    const html = buildInvoiceHtml(logoUri);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invoiceNo}-${shop.subdomain}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${invoiceNo}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.dialog}>
        <div className={styles.dialogBar}>
          <div className={styles.formatSwitch} role="group" aria-label="Invoice layout">
            <button
              type="button"
              className={format === "a4" ? styles.formatBtnActive : styles.formatBtn}
              onClick={() => setFormat("a4")}
            >
              A4 Invoice
            </button>
            <button
              type="button"
              className={format === "thermal" ? styles.formatBtnActive : styles.formatBtn}
              onClick={() => setFormat("thermal")}
            >
              Thermal 80mm
            </button>
          </div>

          <div className={styles.barActions}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={handleDownloadHtml}
            >
              Download HTML
            </button>
            <button
              type="button"
              className={styles.btnPrimary}
              disabled={printing}
              onClick={handlePrint}
            >
              {printing ? "Preparing PDF…" : "Print / Save PDF"}
            </button>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        <div className={styles.sheetWrap}>
          <article
            id="invoice-print-root"
            className={`${styles.sheet} ${
              format === "thermal" ? styles.sheetThermal : ""
            }`}
          >
            <div className={styles.invHeader}>
              <div>
                <div className={styles.brandStrip}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/pharmio-mark.png"
                    alt="Pharmio"
                    className={styles.brandLogo}
                  />
                  <span className={styles.brandText}>Powered by Pharmio</span>
                </div>
                <h2 className={styles.shopBrand}>{shop.name}</h2>
                <span className={styles.shopTypeTag}>
                  {getShopTypeLabel(shop.type)}
                </span>
                <p className={styles.mutedLine}>
                  {shop.address}, {shop.district} — {shop.pincode}
                </p>
                <p className={styles.mutedLine}>
                  Ph: {shop.phone}
                  {shop.email ? ` · ${shop.email}` : ""}
                </p>
                {shop.gstin && (
                  <p className={styles.mutedLine}>
                    <strong>GSTIN:</strong> {shop.gstin}
                  </p>
                )}
                {verifiedLicences.length > 0 && (
                  <p className={styles.licenceLine}>
                    <strong>Drug Lic.:</strong>{" "}
                    {verifiedLicences
                      .map((l) => `Form ${l.form_type}: ${l.licence_no}`)
                      .join(" · ")}
                  </p>
                )}
              </div>

              <div className={styles.invBadgeBlock}>
                <div className={styles.docTitle}>Cash Memo / Invoice</div>
                <div className={styles.docNo}>{invoiceNo}</div>
                <p className={styles.mutedLine}>
                  <strong>Bill #:</strong> {sale.bill_no}
                </p>
                <p className={styles.mutedLine}>
                  <strong>Date:</strong> {sale.sold_at}
                </p>
              </div>
            </div>

            <section className={styles.metaGrid}>
              <div>
                <div className={styles.metaLabel}>Patient &amp; prescriber</div>
                <div className={styles.metaStrong}>
                  {sale.patient_name || "Walk-in customer"}
                </div>
                <div className={styles.mutedLine}>
                  Prescriber: {sale.prescriber || "Not specified"}
                </div>
              </div>
              <div>
                <div className={styles.metaLabel}>Dispensed by</div>
                <div className={styles.metaStrong}>
                  {activePharmacist
                    ? activePharmacist.name
                    : "Registered Pharmacist"}
                </div>
                <div className={styles.mutedLine}>
                  {activePharmacist
                    ? `Reg: ${activePharmacist.registration_no}`
                    : "Reg: —"}
                  {seller ? ` · Billed by ${seller.mobile} (${seller.role})` : ""}
                </div>
              </div>
            </section>

            <div className={styles.itemsWrap}>
              <table className={styles.itemsTable}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Medicine</th>
                    {format === "a4" && <th>Batch</th>}
                    {format === "a4" && <th>Exp</th>}
                    <th className={styles.numCol}>Qty</th>
                    {format === "a4" && <th className={styles.numCol}>MRP</th>}
                    <th className={styles.numCol}>Rate</th>
                    <th className={styles.numCol}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {enrichedLines.map((line) => (
                    <tr key={line.key}>
                      <td>{line.index}</td>
                      <td>
                        <div className={styles.itemName}>{line.name}</div>
                        <div className={styles.itemSub}>
                          {format === "thermal"
                            ? `${line.batchNo} · Exp ${line.expiry}`
                            : `${line.company}${line.pack ? ` · ${line.pack}` : ""}`}
                        </div>
                      </td>
                      {format === "a4" && <td>{line.batchNo}</td>}
                      {format === "a4" && <td>{line.expiry}</td>}
                      <td className={styles.numCol}>{line.qty}</td>
                      {format === "a4" && (
                        <td className={styles.numCol}>
                          {line.mrp !== null ? formatCurrency(line.mrp) : "—"}
                        </td>
                      )}
                      <td className={styles.numCol}>
                        {formatCurrency(line.unitPrice)}
                      </td>
                      <td className={styles.numCol}>
                        <strong>{formatCurrency(line.lineTotal)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <section className={styles.totalsRow}>
              <div className={styles.wordsBlock}>
                <div className={styles.metaLabel}>Amount in words</div>
                <div className={styles.wordsText}>
                  {amountInWords(grandTotal)}
                </div>
                {savings > 0.009 && (
                  <span className={styles.savingsNote}>
                    You saved {formatCurrency(savings)} off MRP
                  </span>
                )}
              </div>

              <table className={styles.summaryTable}>
                <tbody>
                  <tr>
                    <td>Items / units</td>
                    <td>
                      {enrichedLines.length} / {totalUnits}
                    </td>
                  </tr>
                  {savings > 0.009 && (
                    <tr>
                      <td>Total MRP</td>
                      <td>{formatCurrency(totalMrp)}</td>
                    </tr>
                  )}
                  <tr className={styles.grandRow}>
                    <td>Grand Total</td>
                    <td>{formatCurrency(grandTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            <div className={styles.invFooter}>
              <div>
                <div className={styles.footerBrand}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/pharmio-mark.png"
                    alt="Pharmio"
                    className={styles.footerLogo}
                  />
                  <span className={styles.footerPowered}>
                    Pharmio · {shop.subdomain}.pharmio.in
                  </span>
                </div>
                <div>
                  Thank you! Please verify medicine name, batch &amp; expiry at
                  the counter.
                </div>
              </div>
              <div className={styles.signBox}>
                <div className={styles.signLine} />
                <div>Authorized Signatory / Pharmacist</div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
