// POST /api/dashboard/sales/[id]/email — sends an invoice email to the buyer
// using the platform owner's configured SMTP email & app password.
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query, withShopSession } from "@/lib/db";
import {
  buildInvoiceData,
  renderInvoiceEmail,
  renderPrintableInvoiceHtml,
} from "@/lib/invoice";
import { isMailerConfigured, sendPlatformEmail } from "@/lib/mailer";
import { EMAIL_REGEX } from "@/lib/schema";

async function getEmbeddedLogoDataUri() {
  try {
    const buf = await fs.readFile(path.join(process.cwd(), "public", "images", "pharmio-mark.png"));
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return "";
  }
}

export async function POST(request, { params }) {
  const { user, error } = await requireSession(["owner", "staff"]);
  if (error) return error;

  if (!isMailerConfigured()) {
    return NextResponse.json(
      { error: "SMTP email is not configured on the server. Set SMTP_USER and SMTP_PASS in .env.local." },
      { status: 503 }
    );
  }

  const { id } = await params;
  const saleId = Number(id);
  if (!Number.isInteger(saleId)) {
    return NextResponse.json({ error: "Invalid invoice id." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const buyerEmail = String(body.email ?? "").trim();
    if (!EMAIL_REGEX.test(buyerEmail)) {
      return NextResponse.json({ error: "Enter a valid buyer email address." }, { status: 400 });
    }

    const invoicePayload = await withShopSession(
      { shopId: user.shopId, userId: user.id },
      async (client) => {
        const saleRes = await client.query(
          `SELECT id, shop_id, bill_no, sold_by, patient_name, prescriber, sold_at
           FROM sales WHERE id = $1 LIMIT 1`,
          [saleId]
        );
        const sale = saleRes.rows[0];
        if (!sale) return null;

        const [
          shopRes,
          itemsRes,
          batchesRes,
          stockRes,
          licencesRes,
          pharmacistsRes,
        ] = await Promise.all([
          client.query(
            `SELECT id, subdomain, type, name, licence_holder, address, district,
                    pincode, phone, email, gstin
             FROM shops LIMIT 1`
          ),
          client.query(
            `SELECT sale_id, batch_id, quantity, unit_price
             FROM sale_items WHERE sale_id = $1`,
            [saleId]
          ),
          client.query(
            `SELECT id, stock_item_id, batch_no, expiry_date FROM stock_batches`
          ),
          client.query(
            `SELECT id, medicine_name, company, pack, mrp FROM stock_items`
          ),
          client.query(
            `SELECT form_type, licence_no, verified_at FROM licences`
          ),
          client.query(
            `SELECT name, registration_no, active_to FROM pharmacists`
          ),
        ]);

        return {
          sale,
          shop: shopRes.rows[0],
          items: itemsRes.rows,
          batches: batchesRes.rows,
          stock: stockRes.rows,
          licences: licencesRes.rows,
          pharmacists: pharmacistsRes.rows,
        };
      }
    );

    if (!invoicePayload || !invoicePayload.shop) {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }

    const teamRes = await query(
      `SELECT id, mobile, role FROM users WHERE shop_id = $1`,
      [user.shopId]
    );

    const ctx = buildInvoiceData({
      ...invoicePayload,
      team: teamRes.rows,
    });
    const baseDomain = process.env.APP_BASE_DOMAIN || "pharmio.in";
    const emailContent = renderInvoiceEmail(ctx, {
      shop: invoicePayload.shop,
      sale: invoicePayload.sale,
      baseDomain,
    });
    const logoUri = await getEmbeddedLogoDataUri();
    const attachmentHtml = renderPrintableInvoiceHtml(ctx, {
      shop: invoicePayload.shop,
      sale: invoicePayload.sale,
      format: "a4",
      logoSrc: logoUri,
    });

    const sent = await sendPlatformEmail({
      to: buyerEmail,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
      displayName: `${invoicePayload.shop.name} via Pharmio`,
      replyTo: invoicePayload.shop.email || undefined,
      attachments: [
        {
          filename: `${ctx.invoiceNo}-${invoicePayload.shop.subdomain}.html`,
          content: attachmentHtml,
          contentType: "text/html; charset=utf-8",
        },
      ],
    });

    return NextResponse.json({
      ok: true,
      sentTo: buyerEmail,
      sentFrom: sent.senderEmail,
      messageId: sent.messageId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to send invoice email." },
      { status: 500 }
    );
  }
}
