// Shared schema constants, validators, and formatting helpers.
// Mirrors the CHECK constraints and rules in db/schema.sql (PostgreSQL 15+).

export const RESERVED_SUBDOMAINS = ["www", "admin", "api", "mail", "app"];

export const SHOP_TYPES = [
  { value: "retail", label: "Retail pharmacy" },
  { value: "hospital", label: "Hospital pharmacy" },
];

export const SHOP_STATUSES = [
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "live", label: "Live" },
  { value: "suspended", label: "Suspended" },
];

export const USER_ROLES = [
  { value: "owner", label: "Owner" },
  { value: "staff", label: "Staff" },
  { value: "admin", label: "Admin" },
];

export const LICENCE_FORM_TYPES = ["20", "21", "20B", "21B"];

export const NOTIFICATION_TYPES = [
  { value: "registration", label: "Registration" },
  { value: "approval", label: "Approval" },
  { value: "suspension", label: "Suspension" },
  { value: "licence_expiry", label: "Licence expiry" },
  { value: "pharmacist_expiry", label: "Pharmacist expiry" },
  { value: "stock_overdue", label: "Stock overdue" },
  { value: "announcement", label: "Announcement" },
];

export const DELIVERY_CHANNELS = ["sms", "email", "whatsapp", "push"];
export const DELIVERY_STATUSES = ["queued", "sent", "failed"];

export const WEEKLY_CONFIRM_DAYS = 7;

// PostgreSQL CHECK constraint patterns
export const SUBDOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])$/;
export const PINCODE_REGEX = /^[0-9]{6}$/;
export const MOBILE_REGEX = /^[6-9][0-9]{9}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
export const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const ALLOWED_DOC_MIME = ["application/pdf", "image/jpeg", "image/png"];
export const ALLOWED_PHOTO_MIME = ["image/jpeg", "image/png", "image/webp"];

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export function formatShortDate(value) {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export function isValidSubdomain(value) {
  const s = String(value ?? "").trim().toLowerCase();
  return SUBDOMAIN_REGEX.test(s) && !RESERVED_SUBDOMAINS.includes(s);
}

export function isValidPincode(value) {
  return PINCODE_REGEX.test(String(value ?? "").trim());
}

export function isValidMobile(value) {
  return MOBILE_REGEX.test(String(value ?? "").trim());
}

export function isValidGstin(value) {
  const s = String(value ?? "").trim().toUpperCase();
  return s === "" || GSTIN_REGEX.test(s);
}

export function formatCurrency(amount) {
  if (amount === null || amount === undefined || amount === "") return "—";
  return `₹${Number(amount).toFixed(2)}`;
}

export function getShopTypeLabel(type) {
  return SHOP_TYPES.find((t) => t.value === type)?.label ?? type;
}

export function getNotificationTypeLabel(type) {
  return NOTIFICATION_TYPES.find((t) => t.value === type)?.label ?? type;
}

export function daysSince(dateValue, nowMs = Date.now()) {
  if (!dateValue) return Infinity;
  const parsed = Date.parse(dateValue);
  if (Number.isNaN(parsed)) return Infinity;
  return (nowMs - parsed) / MS_PER_DAY;
}

export function isWeeklyStockConfirmed(shop, nowMs = Date.now()) {
  if (!shop?.weekly_confirmed_at) return false;
  return daysSince(shop.weekly_confirmed_at, nowMs) <= WEEKLY_CONFIRM_DAYS;
}

export function isStockOverdue(shop, nowMs = Date.now()) {
  if (!shop || shop.status !== "live") return false;
  const last = shop.weekly_confirmed_at ?? shop.created_at;
  return daysSince(last, nowMs) > WEEKLY_CONFIRM_DAYS;
}

export function isBatchExpired(batch, today = todayIsoDate()) {
  const exp = formatShortDate(batch?.expiry_date);
  return !exp || exp <= today;
}

export function isBatchSellable(batch, today = todayIsoDate()) {
  return Boolean(batch) && Number(batch.quantity) > 0 && !isBatchExpired(batch, today);
}

export function getNonExpiredQuantity(stockItemId, batches = [], today = todayIsoDate()) {
  return batches
    .filter((b) => Number(b.stock_item_id) === Number(stockItemId) && !isBatchExpired(b, today))
    .reduce((sum, b) => sum + Number(b.quantity || 0), 0);
}
