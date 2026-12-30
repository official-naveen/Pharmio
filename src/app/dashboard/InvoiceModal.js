// Printable & Emailable Pharmacy Cash Memo / Invoice modal.
// Uses shared formatters from src/lib/invoice.js and sends email via POST /api/dashboard/sales/[id]/email.
"use client";

import { useEffect, useState } from "react";
import { EMAIL_REGEX, formatCurrency, getShopTypeLabel } from "@/lib/schema";
import { buildInvoiceData, renderPrintableInvoiceHtml } from "@/lib/invoice";
import styles from "./invoice.module.css";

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
  initialBuyerEmail = "",
  onClose,
}) {
  const [format, setFormat] = useState("a4"); // "a4" | "thermal"
  const [printing, setPrinting] = useState(false);
  const [buyerEmail, setBuyerEmail] = useState(initialBuyerEmail);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState({ type: "", text: "" });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const ctx = buildInvoiceData({
    sale,
    items,
    shop,
    licences,
    pharmacists,
    batches,
    stock,
    team,
  });

  const {
    invoiceNo,
    saleDate,
    seller,
    verifiedLicences,
    activePharmacist,
    enrichedLines,
    totalUnits,
    grandTotal,
    totalMrp,
    savings,
    words,
  } = ctx;

  // Print using an isolated hidden iframe so there are zero blank trailing pages
  async function handlePrint() {
    setPrinting(true);
    try {
      const logoUri = (await fetchLogoDataUri()) || `${window.location.origin}/images/pharmio-mark.png`;
      const html = renderPrintableInvoiceHtml(ctx, { shop, sale, format, logoSrc: logoUri });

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
    const html = renderPrintableInvoiceHtml(ctx, { shop, sale, format, logoSrc: logoUri });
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

  async function handleSendEmail(e) {
    e.preventDefault();
    const target = buyerEmail.trim();
    if (!EMAIL_REGEX.test(target)) {
      setEmailStatus({ type: "error", text: "Enter a valid buyer email address." });
      return;
    }

    setSendingEmail(true);
    setEmailStatus({ type: "", text: "" });
    try {
      const res = await fetch(`/api/dashboard/sales/${sale.id}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: target }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEmailStatus({ type: "error", text: json.error || "Failed to send email." });
        return;
      }
      setEmailStatus({
        type: "ok",
        text: `Invoice ${invoiceNo} emailed to ${json.sentTo} (sent from ${json.sentFrom}).`,
      });
    } catch {
      setEmailStatus({ type: "error", text: "Network error while sending invoice email." });
    } finally {
      setSendingEmail(false);
    }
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

        {/* Send invoice to buyer email via platform SMTP */}
        <form className={styles.emailBar} onSubmit={handleSendEmail} noValidate>
          <input
            type="email"
            className={styles.emailInput}
            value={buyerEmail}
            onChange={(e) => setBuyerEmail(e.target.value)}
            placeholder="Enter buyer email to send invoice (e.g. buyer@gmail.com)"
            aria-label="Buyer email address"
          />
          <button
            type="submit"
            className={styles.btnPrimary}
            disabled={sendingEmail}
          >
            {sendingEmail ? "Sending…" : "Send via Email"}
          </button>
          {emailStatus.text && (
            <div
              className={
                emailStatus.type === "ok"
                  ? styles.emailFeedbackOk
                  : styles.emailFeedbackErr
              }
              role="status"
            >
              {emailStatus.text}
            </div>
          )}
        </form>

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
                  <strong>Date:</strong> {saleDate}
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
                <div className={styles.wordsText}>{words}</div>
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
