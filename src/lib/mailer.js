// Server-side SMTP mailer using the platform owner's email & app password.
// Configure SMTP_USER, SMTP_PASS, SMTP_HOST (default smtp.gmail.com), and SMTP_PORT (default 465).

import nodemailer from "nodemailer";

export function isMailerConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!isMailerConfigured()) {
    throw new Error(
      "Email sending is not configured. Set SMTP_USER and SMTP_PASS (app password) in .env.local."
    );
  }

  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = port === 465;

  if (!globalThis.__pharmioMailer) {
    globalThis.__pharmioMailer = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return globalThis.__pharmioMailer;
}

export async function sendPlatformEmail({
  to,
  subject,
  html,
  text,
  displayName,
  replyTo,
  attachments = [],
}) {
  const transporter = getTransporter();
  const senderEmail = process.env.SMTP_USER;
  const brandPrefix = process.env.SMTP_FROM_NAME || "Pharmio";
  const safeName = (displayName || brandPrefix).replace(/[\r\n"<>]/g, "").trim();

  const info = await transporter.sendMail({
    from: `"${safeName}" <${senderEmail}>`,
    to,
    replyTo: replyTo || senderEmail,
    subject,
    text,
    html,
    attachments,
  });

  return {
    messageId: info.messageId,
    senderEmail,
  };
}
