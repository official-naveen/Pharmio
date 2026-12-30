// Shared pharmacy invoice calculation & HTML generators (used by InvoiceModal & email API).
import { formatCurrency, formatShortDate, getShopTypeLabel } from "./schema";

export function formatInvoiceNo(billNo) {
  return `INV-${String(billNo).padStart(4, "0")}`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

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

export function amountInWords(amount) {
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

// Compute enriched invoice summary from raw schema rows
export function buildInvoiceData({
  sale,
  items,
  shop,
  licences = [],
  pharmacists = [],
  batches = [],
  stock = [],
  team = [],
}) {
  const batchMap = new Map(batches.map((b) => [Number(b.id), b]));
  const itemMap = new Map(stock.map((i) => [Number(i.id), i]));
  const seller = team.find((u) => Number(u.id) === Number(sale.sold_by)) ?? null;
  const verifiedLicences = licences.filter((l) => Boolean(l.verified_at));
  const activePharmacist = pharmacists.find((p) => p.active_to === null) ?? null;

  const invoiceNo = formatInvoiceNo(sale.bill_no);
  const saleDate = formatShortDate(sale.sold_at);

  const enrichedLines = items.map((si, idx) => {
    const batch = batchMap.get(Number(si.batch_id));
    const product = batch ? itemMap.get(Number(batch.stock_item_id)) : null;
    const lineTotal = Number(si.quantity) * Number(si.unit_price);
    const mrp = product?.mrp ?? null;
    const mrpTotal = mrp !== null ? Number(si.quantity) * Number(mrp) : lineTotal;
    return {
      key: `${si.sale_id}-${si.batch_id}`,
      index: idx + 1,
      name: product?.medicine_name ?? `Batch ${si.batch_id}`,
      company: product?.company ?? "",
      pack: product?.pack ?? "",
      batchNo: batch?.batch_no ?? "—",
      expiry: formatShortDate(batch?.expiry_date) ?? "—",
      qty: Number(si.quantity),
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

  return {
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
    words: amountInWords(grandTotal),
  };
}

// Standalone printable/downloadable HTML invoice (supports A4 & 80mm thermal layouts)
export function renderPrintableInvoiceHtml(ctx, { shop, sale, format = "a4", logoSrc = "" } = {}) {
  const isThermal = format === "thermal";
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

  const logoTag = logoSrc ? `<img src="${escapeHtml(logoSrc)}" alt="Pharmio" class="logo" />` : "";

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
    .paper { width: 100%; max-width: ${isThermal ? "72mm" : "760px"}; margin: 0 auto; }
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
    .brand-txt { font-size: 11px; font-weight: 800; color: #026872; }
    .shop-name { font-size: ${isThermal ? "16px" : "21px"}; font-weight: 800; color: #023b42; }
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
    .mlabel { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #5d767b; margin-bottom: 2px; }
    .mstrong { font-weight: 700; color: #0b2427; }
    table.items { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: ${isThermal ? "10.5px" : "12px"}; }
    table.items th {
      padding: 7px 5px;
      background: #f4fafa;
      border-bottom: 1.5px solid #026872;
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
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
    .sig-line { width: 150px; border-top: 1px solid #3d565b; margin: 22px 0 4px auto; margin-right: ${isThermal ? "auto" : "0"}; }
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
        <p class="muted"><strong>Date:</strong> ${escapeHtml(saleDate)}</p>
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
        <div class="words">${escapeHtml(words)}</div>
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

// Email-client friendly table-based invoice HTML + plain-text summary
export function renderInvoiceEmail(ctx, { shop, sale, baseDomain = "pharmio.in" }) {
  const {
    invoiceNo,
    saleDate,
    verifiedLicences,
    activePharmacist,
    enrichedLines,
    totalUnits,
    grandTotal,
    totalMrp,
    savings,
    words,
  } = ctx;

  const rowsHtml = enrichedLines
    .map(
      (l) => `<tr>
        <td style="padding:8px 6px;border-bottom:1px solid #e6efef;font-size:13px;">${l.index}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #e6efef;font-size:13px;">
          <strong>${escapeHtml(l.name)}</strong>
          ${l.company ? `<div style="font-size:11px;color:#5d767b;">${escapeHtml(l.company)}${l.pack ? ` · ${escapeHtml(l.pack)}` : ""}</div>` : ""}
        </td>
        <td style="padding:8px 6px;border-bottom:1px solid #e6efef;font-size:12px;">${escapeHtml(l.batchNo)}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #e6efef;font-size:12px;">${escapeHtml(l.expiry)}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #e6efef;font-size:13px;text-align:right;">${l.qty}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #e6efef;font-size:13px;text-align:right;">${formatCurrency(l.unitPrice)}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #e6efef;font-size:13px;text-align:right;"><strong>${formatCurrency(l.lineTotal)}</strong></td>
      </tr>`
    )
    .join("");

  const licLine = verifiedLicences
    .map((l) => `Form ${escapeHtml(l.form_type)}: ${escapeHtml(l.licence_no)}`)
    .join(" · ");

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f5fafa;font-family:Arial,Helvetica,sans-serif;color:#0b2427;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #dce8e9;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;background:#025861;color:#ffffff;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#ffd3d4;">Pharmacy Cash Memo / Invoice</div>
        <h1 style="margin:6px 0 2px;font-size:22px;color:#ffffff;">${escapeHtml(shop.name)}</h1>
        <div style="font-size:13px;color:#d6ecef;">${escapeHtml(shop.address)}, ${escapeHtml(shop.district)} — ${escapeHtml(shop.pincode)}</div>
        <div style="font-size:12px;color:#cce7ea;margin-top:4px;">Ph: ${escapeHtml(shop.phone)}${shop.email ? ` · ${escapeHtml(shop.email)}` : ""}${shop.gstin ? ` · GSTIN: ${escapeHtml(shop.gstin)}` : ""}</div>
        ${licLine ? `<div style="font-size:11px;color:#a8d4d8;margin-top:4px;">Drug Lic.: ${licLine}</div>` : ""}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px;font-size:13px;">
          <tr>
            <td style="vertical-align:top;">
              <div style="font-size:11px;color:#5d767b;text-transform:uppercase;font-weight:700;">Patient &amp; Prescriber</div>
              <div style="font-weight:700;margin-top:2px;">${escapeHtml(sale.patient_name || "Walk-in customer")}</div>
              <div style="color:#466066;">Prescriber: ${escapeHtml(sale.prescriber || "Not specified")}</div>
            </td>
            <td style="vertical-align:top;text-align:right;">
              <div style="font-size:11px;color:#5d767b;text-transform:uppercase;font-weight:700;">Invoice Details</div>
              <div style="font-size:16px;font-weight:800;color:#023b42;margin-top:2px;">${escapeHtml(invoiceNo)}</div>
              <div style="color:#466066;">Bill #${escapeHtml(sale.bill_no)} · Date: ${escapeHtml(saleDate)}</div>
              ${activePharmacist ? `<div style="color:#466066;font-size:12px;">Pharmacist: ${escapeHtml(activePharmacist.name)} (${escapeHtml(activePharmacist.registration_no)})</div>` : ""}
            </td>
          </tr>
        </table>

        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
          <thead>
            <tr style="background:#f4fafa;">
              <th style="padding:8px 6px;border-bottom:2px solid #026872;font-size:11px;text-align:left;color:#024950;">#</th>
              <th style="padding:8px 6px;border-bottom:2px solid #026872;font-size:11px;text-align:left;color:#024950;">Medicine</th>
              <th style="padding:8px 6px;border-bottom:2px solid #026872;font-size:11px;text-align:left;color:#024950;">Batch</th>
              <th style="padding:8px 6px;border-bottom:2px solid #026872;font-size:11px;text-align:left;color:#024950;">Exp</th>
              <th style="padding:8px 6px;border-bottom:2px solid #026872;font-size:11px;text-align:right;color:#024950;">Qty</th>
              <th style="padding:8px 6px;border-bottom:2px solid #026872;font-size:11px;text-align:right;color:#024950;">Rate</th>
              <th style="padding:8px 6px;border-bottom:2px solid #026872;font-size:11px;text-align:right;color:#024950;">Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;padding-top:12px;border-top:2px solid #026872;">
          <tr>
            <td style="vertical-align:top;font-size:12px;color:#3d565b;">
              <strong>Amount in words:</strong> ${escapeHtml(words)}
              ${savings > 0.009 ? `<div style="margin-top:6px;color:#0c7a4e;font-weight:700;">Total savings vs MRP: ${formatCurrency(savings)}</div>` : ""}
            </td>
            <td style="vertical-align:top;text-align:right;">
              <div style="font-size:12px;color:#5d767b;">${enrichedLines.length} item(s) · ${totalUnits} unit(s)</div>
              ${savings > 0.009 ? `<div style="font-size:12px;color:#5d767b;">Total MRP: ${formatCurrency(totalMrp)}</div>` : ""}
              <div style="font-size:18px;font-weight:800;color:#023b42;margin-top:4px;">Grand Total: ${formatCurrency(grandTotal)}</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f5fafa;border-top:1px solid #dce8e9;font-size:11px;color:#5d767b;text-align:center;">
        Powered by <strong>Pharmio</strong> · ${escapeHtml(shop.subdomain)}.${escapeHtml(baseDomain)} · An offline printable invoice HTML copy is attached.
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `${shop.name} — Cash Memo / Invoice ${invoiceNo} (Bill #${sale.bill_no})`,
    `Date: ${saleDate}`,
    `Address: ${shop.address}, ${shop.district} - ${shop.pincode} | Ph: ${shop.phone}`,
    shop.gstin ? `GSTIN: ${shop.gstin}` : null,
    `Patient: ${sale.patient_name || "Walk-in customer"} | Prescriber: ${sale.prescriber || "Not specified"}`,
    "",
    ...enrichedLines.map(
      (l) =>
        `${l.index}. ${l.name} [Batch ${l.batchNo}, Exp ${l.expiry}] x ${l.qty} @ ${formatCurrency(l.unitPrice)} = ${formatCurrency(l.lineTotal)}`
    ),
    "",
    `Grand Total: ${formatCurrency(grandTotal)} (${words})`,
    `Storefront: https://${shop.subdomain}.${baseDomain}`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    subject: `Invoice ${invoiceNo} from ${shop.name}`,
    html,
    text: textLines,
  };
}
