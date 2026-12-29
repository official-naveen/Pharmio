// Shared schema constants, validators, public-view selectors, and demo records.
// Every function and field here mirrors db/schema.sql (PostgreSQL 15+).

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

// Public stock stays visible for 7 days after confirm_weekly_stock()
export const WEEKLY_CONFIRM_DAYS = 7;

// Regexes matching PostgreSQL CHECK constraints
export const SUBDOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])$/;
export const PINCODE_REGEX = /^[0-9]{6}$/;
export const MOBILE_REGEX = /^[6-9][0-9]{9}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
export const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const ALLOWED_DOC_MIME = ["application/pdf", "image/jpeg", "image/png"];
export const ALLOWED_PHOTO_MIME = ["image/jpeg", "image/png", "image/webp"];

// Reference date used so SSR and client demo renders stay consistent
export const DEMO_TODAY = "2026-12-29";
const MS_PER_DAY = 1000 * 60 * 60 * 24;

// --- Validators & formatters ---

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

export function daysSince(dateIso, today = DEMO_TODAY) {
  if (!dateIso) return Infinity;
  return (Date.parse(today) - Date.parse(dateIso)) / MS_PER_DAY;
}

// --- Stock, batch, and billing helpers ---

// Public stock is visible only if weekly_confirmed_at is within 7 days
export function isWeeklyStockConfirmed(shop, today = DEMO_TODAY) {
  if (!shop?.weekly_confirmed_at) return false;
  return daysSince(shop.weekly_confirmed_at, today) <= WEEKLY_CONFIRM_DAYS;
}

// Mirrors daily_reminders(): live shops overdue if COALESCE(weekly_confirmed_at, created_at) > 7 days old
export function isStockOverdue(shop, today = DEMO_TODAY) {
  if (!shop || shop.status !== "live") return false;
  const last = shop.weekly_confirmed_at ?? shop.created_at;
  return daysSince(last, today) > WEEKLY_CONFIRM_DAYS;
}

// Batches are sellable/public only when expiry_date > CURRENT_DATE
export function isBatchExpired(batch, today = DEMO_TODAY) {
  return !batch?.expiry_date || batch.expiry_date <= today;
}

export function isBatchSellable(batch, today = DEMO_TODAY) {
  return Boolean(batch) && batch.quantity > 0 && !isBatchExpired(batch, today);
}

export function getTotalBatchQuantity(stockItemId, batches = DEMO_STOCK_BATCHES) {
  return batches
    .filter((b) => b.stock_item_id === stockItemId)
    .reduce((sum, b) => sum + b.quantity, 0);
}

export function getNonExpiredQuantity(
  stockItemId,
  batches = DEMO_STOCK_BATCHES,
  today = DEMO_TODAY
) {
  return batches
    .filter((b) => b.stock_item_id === stockItemId && !isBatchExpired(b, today))
    .reduce((sum, b) => sum + b.quantity, 0);
}

export function getNextBillNo(shopId, sales = DEMO_SALES) {
  const max = sales
    .filter((s) => s.shop_id === shopId)
    .reduce((acc, s) => Math.max(acc, s.bill_no), 0);
  return max + 1;
}

// ============================================================================
// Demo table rows (replace with PostgreSQL queries when backend is wired)
// ============================================================================

export const DEMO_SHOPS = [
  {
    id: 1,
    subdomain: "medcare-mgroad",
    type: "retail",
    name: "MedCare Pharmacy",
    licence_holder: "Rohan Deshmukh",
    address: "14 MG Road, Near Central Bus Stand",
    district: "Pune",
    pincode: "411001",
    phone: "9820112233",
    email: "desk@medcare-example.in",
    opening_hours: "8:30 AM – 10:30 PM, daily",
    gstin: "27ABCDE1234F1Z5",
    status: "live",
    stock_updated_at: "2026-12-29",
    weekly_confirmed_at: "2026-12-28",
    created_at: "2026-11-12",
    updated_at: "2026-12-29",
  },
  {
    id: 2,
    subdomain: "citycare-hospital",
    type: "hospital",
    name: "CityCare Hospital Pharmacy",
    licence_holder: "CityCare Medical Trust",
    address: "Block B, Ground Floor, Station Road",
    district: "Pune",
    pincode: "411004",
    phone: "9820445566",
    email: "pharmacy@citycare-example.in",
    opening_hours: "Open 24 hours",
    gstin: "27AAACC4567G1Z2",
    status: "live",
    stock_updated_at: "2026-12-27",
    weekly_confirmed_at: "2026-12-26",
    created_at: "2026-10-03",
    updated_at: "2026-12-27",
  },
  {
    id: 3,
    subdomain: "sunrise-medical",
    type: "retail",
    name: "Sunrise Medicals",
    licence_holder: "Anjali Nair",
    address: "88 Link Road, Opp. Metro Gate 2",
    district: "Thane",
    pincode: "400601",
    phone: "9892334455",
    email: "hello@sunrise-example.in",
    opening_hours: "9:00 AM – 10:00 PM, Mon–Sat",
    gstin: null,
    status: "pending",
    stock_updated_at: null,
    weekly_confirmed_at: null,
    created_at: "2026-12-20",
    updated_at: "2026-12-20",
  },
  {
    id: 4,
    subdomain: "wellness-hub",
    type: "retail",
    name: "Wellness Hub Chemist",
    licence_holder: "Vikram Patel",
    address: "5 Market Yard Lane",
    district: "Nashik",
    pincode: "422001",
    phone: "9765001122",
    email: null,
    opening_hours: "9:00 AM – 9:30 PM",
    gstin: "27PQRSX9876K1Z8",
    status: "verified",
    stock_updated_at: "2026-12-26",
    weekly_confirmed_at: null,
    created_at: "2026-12-02",
    updated_at: "2026-12-27",
  },
  {
    id: 5,
    subdomain: "deccan-medico",
    type: "retail",
    name: "Deccan Medico",
    licence_holder: "Meera Kulkarni",
    address: "22 FC Road, Deccan Gymkhana",
    district: "Pune",
    pincode: "411004",
    phone: "9822778899",
    email: "contact@deccan-example.in",
    opening_hours: "9:00 AM – 10:00 PM, daily",
    gstin: "27BBCDX1122F1Z9",
    status: "live",
    stock_updated_at: "2026-12-29",
    weekly_confirmed_at: "2026-12-18", // Overdue (>7 days) -> hidden in public_stock
    created_at: "2026-10-15",
    updated_at: "2026-12-29",
  },
];

// Private login accounts (never exposed on public shop pages)
export const DEMO_USERS = [
  { id: 1, shop_id: null, mobile: "9900000001", role: "admin" },
  { id: 10, shop_id: 1, mobile: "9820112233", role: "owner" },
  { id: 11, shop_id: 1, mobile: "9820998877", role: "staff" },
  { id: 20, shop_id: 2, mobile: "9820445566", role: "owner" },
  { id: 30, shop_id: 3, mobile: "9892334455", role: "owner" },
  { id: 40, shop_id: 4, mobile: "9765001122", role: "owner" },
  { id: 50, shop_id: 5, mobile: "9822778899", role: "owner" },
];

export const DEMO_LICENCES = [
  {
    id: 1,
    shop_id: 1,
    form_type: "20",
    licence_no: "MH-PZ4-102938",
    valid_until: "2028-05-31",
    verified_at: "2026-11-15",
    verified_by: 1,
  },
  {
    id: 2,
    shop_id: 1,
    form_type: "21",
    licence_no: "MH-PZ4-102939",
    valid_until: "2027-01-20",
    verified_at: "2026-11-15",
    verified_by: 1,
  },
  {
    id: 3,
    shop_id: 2,
    form_type: "20",
    licence_no: "MH-PZ4-209111",
    valid_until: "2029-03-31",
    verified_at: "2026-10-08",
    verified_by: 1,
  },
  {
    id: 4,
    shop_id: 2,
    form_type: "21B",
    licence_no: "MH-PZ4-209112",
    valid_until: "2029-03-31",
    verified_at: "2026-10-08",
    verified_by: 1,
  },
  {
    id: 5,
    shop_id: 3,
    form_type: "20",
    licence_no: "MH-TH2-304455",
    valid_until: "2027-09-15",
    verified_at: null,
    verified_by: null,
  },
  {
    id: 6,
    shop_id: 4,
    form_type: "20",
    licence_no: "MH-NK1-405566",
    valid_until: "2026-12-31",
    verified_at: "2026-12-06",
    verified_by: 1,
  },
  {
    id: 7,
    shop_id: 5,
    form_type: "20",
    licence_no: "MH-PZ4-508822",
    valid_until: "2028-08-31",
    verified_at: "2026-10-18",
    verified_by: 1,
  },
];

export const DEMO_PHARMACISTS = [
  {
    id: 1,
    shop_id: 1,
    name: "Priya Kulkarni",
    registration_no: "MHPC-78452",
    reg_valid_until: "2027-01-25",
    photo_key: null,
    consent_at: "2026-11-12",
    active_from: "2026-11-12",
    active_to: null,
  },
  {
    id: 2,
    shop_id: 2,
    name: "Dr. Sameer Joshi",
    registration_no: "MHPC-61209",
    reg_valid_until: "2028-11-30",
    photo_key: null,
    consent_at: "2026-10-03",
    active_from: "2026-10-03",
    active_to: null,
  },
  {
    id: 3,
    shop_id: 3,
    name: "Neha Sharma",
    registration_no: "MHPC-90431",
    reg_valid_until: "2029-06-30",
    photo_key: null,
    consent_at: "2026-12-20",
    active_from: "2026-12-20",
    active_to: null,
  },
  {
    id: 4,
    shop_id: 4,
    name: "Arjun Rao",
    registration_no: "MHPC-55190",
    reg_valid_until: "2028-04-30",
    photo_key: null,
    consent_at: "2026-12-02",
    active_from: "2026-12-02",
    active_to: null,
  },
  {
    id: 5,
    shop_id: 5,
    name: "Kiran Pawar",
    registration_no: "MHPC-73318",
    reg_valid_until: "2028-10-31",
    photo_key: null,
    consent_at: "2026-10-15",
    active_from: "2026-10-15",
    active_to: null,
  },
];

// Physical stock is tracked per batch; stock_items.quantity is their sum
export const DEMO_STOCK_BATCHES = [
  { id: 1001, shop_id: 1, stock_item_id: 101, batch_no: "PCM26A", expiry_date: "2027-08-31", quantity: 36 },
  { id: 1002, shop_id: 1, stock_item_id: 101, batch_no: "PCM26B", expiry_date: "2028-02-28", quantity: 12 },
  { id: 1003, shop_id: 1, stock_item_id: 101, batch_no: "PCM25X", expiry_date: "2026-12-10", quantity: 5 }, // Expired
  { id: 1004, shop_id: 2, stock_item_id: 102, batch_no: "GSK261", expiry_date: "2027-11-30", quantity: 120 },
  { id: 1005, shop_id: 1, stock_item_id: 103, batch_no: "CTZ26C", expiry_date: "2027-06-30", quantity: 3 },
  { id: 1006, shop_id: 2, stock_item_id: 104, batch_no: "AZI26H", expiry_date: "2027-09-30", quantity: 34 },
  { id: 1007, shop_id: 1, stock_item_id: 105, batch_no: "PAN26D", expiry_date: "2027-12-31", quantity: 22 },
  { id: 1008, shop_id: 2, stock_item_id: 106, batch_no: "PAN26K", expiry_date: "2028-01-31", quantity: 60 },
  { id: 1009, shop_id: 5, stock_item_id: 108, batch_no: "DEC26A", expiry_date: "2027-10-31", quantity: 40 },
];

export const DEMO_STOCK_ITEMS = [
  {
    id: 101,
    shop_id: 1,
    medicine_name: "Paracetamol 500 mg",
    composition: "Paracetamol IP 500 mg",
    company: "Cipla",
    pack: "Strip of 15 tablets",
    quantity: 53,
    mrp: 30.0,
    purchase_price: null,
    sale_price: 27.0,
    updated_at: "2026-12-29",
  },
  {
    id: 102,
    shop_id: 2,
    medicine_name: "Paracetamol 500 mg",
    composition: "Paracetamol IP 500 mg",
    company: "GSK",
    pack: "Strip of 15 tablets",
    quantity: 120,
    mrp: 32.0,
    purchase_price: 18.5,
    sale_price: 24.5,
    updated_at: "2026-12-27",
  },
  {
    id: 103,
    shop_id: 1,
    medicine_name: "Cetirizine 10 mg",
    composition: "Cetirizine Hydrochloride 10 mg",
    company: "Dr. Reddy's",
    pack: "Strip of 10 tablets",
    quantity: 3,
    mrp: 22.0,
    purchase_price: null,
    sale_price: 19.5,
    updated_at: "2026-12-29",
  },
  {
    id: 104,
    shop_id: 2,
    medicine_name: "Azithromycin 500 mg",
    composition: "Azithromycin IP 500 mg",
    company: "Sun Pharma",
    pack: "Strip of 5 tablets",
    quantity: 34,
    mrp: 118.0,
    purchase_price: 72.0,
    sale_price: 96.0,
    updated_at: "2026-12-27",
  },
  {
    id: 105,
    shop_id: 1,
    medicine_name: "Pantoprazole 40 mg",
    composition: "Pantoprazole Sodium 40 mg",
    company: "Alkem",
    pack: "Strip of 15 tablets",
    quantity: 22,
    mrp: 155.0,
    purchase_price: null,
    sale_price: 132.0,
    updated_at: "2026-12-29",
  },
  {
    id: 106,
    shop_id: 2,
    medicine_name: "Pantoprazole 40 mg",
    composition: "Pantoprazole Sodium 40 mg",
    company: "Alkem",
    pack: "Strip of 15 tablets",
    quantity: 60,
    mrp: 155.0,
    purchase_price: 89.0,
    sale_price: 119.0,
    updated_at: "2026-12-27",
  },
  {
    id: 107,
    shop_id: 1,
    medicine_name: "Azithromycin 500 mg",
    composition: "Azithromycin IP 500 mg",
    company: "Cipla",
    pack: "Strip of 5 tablets",
    quantity: 0,
    mrp: 120.0,
    purchase_price: null,
    sale_price: 105.0,
    updated_at: "2026-12-27",
  },
  {
    id: 108,
    shop_id: 5,
    medicine_name: "Paracetamol 500 mg",
    composition: "Paracetamol IP 500 mg",
    company: "Micro Labs",
    pack: "Strip of 15 tablets",
    quantity: 40,
    mrp: 29.0,
    purchase_price: null,
    sale_price: 25.0,
    updated_at: "2026-12-29",
  },
];

export const DEMO_SALES = [
  { id: 1, shop_id: 1, bill_no: 1, sold_by: 10, patient_name: "Asha Mehta", prescriber: "Dr. S. Kulkarni", sold_at: "2026-12-28" },
  { id: 2, shop_id: 1, bill_no: 2, sold_by: 11, patient_name: null, prescriber: null, sold_at: "2026-12-29" },
];

export const DEMO_SALE_ITEMS = [
  { sale_id: 1, batch_id: 1001, quantity: 2, unit_price: 27.0 },
  { sale_id: 1, batch_id: 1005, quantity: 1, unit_price: 19.5 },
  { sale_id: 2, batch_id: 1007, quantity: 1, unit_price: 132.0 },
];

export const DEMO_QR_CODES = [
  { shop_id: 1, target_url: "https://medcare-mgroad.pharmio.in", scan_count: 142, created_at: "2026-11-15" },
  { shop_id: 2, target_url: "https://citycare-hospital.pharmio.in", scan_count: 89, created_at: "2026-10-08" },
  { shop_id: 4, target_url: "https://wellness-hub.pharmio.in", scan_count: 12, created_at: "2026-12-06" },
  { shop_id: 5, target_url: "https://deccan-medico.pharmio.in", scan_count: 34, created_at: "2026-10-18" },
];

export const DEMO_NOTIFICATIONS = [
  {
    id: 1,
    user_id: 10,
    type: "licence_expiry",
    title: "Licence expiry",
    body: "MH-PZ4-102939 valid until 2027-01-20",
    dedupe_key: "lic:2:2027-01-20",
    read_at: null,
    created_at: "2026-12-29",
  },
  {
    id: 2,
    user_id: 10,
    type: "pharmacist_expiry",
    title: "Pharmacist registration expiry",
    body: "Priya Kulkarni valid until 2027-01-25",
    dedupe_key: "ph:1:2027-01-25",
    read_at: null,
    created_at: "2026-12-28",
  },
  {
    id: 3,
    user_id: 50,
    type: "stock_overdue",
    title: "Update your stock",
    body: "Weekly stock update is due.",
    dedupe_key: "stock:2026-53",
    read_at: null,
    created_at: "2026-12-26",
  },
  {
    id: 4,
    user_id: 10,
    type: "approval",
    title: "Shop live",
    body: "MedCare Pharmacy is now live",
    dedupe_key: null,
    read_at: "2026-11-16",
    created_at: "2026-11-15",
  },
  {
    id: 5,
    user_id: 1,
    type: "registration",
    title: "New shop to verify",
    body: "Shop ID 3",
    dedupe_key: "reg:3",
    read_at: null,
    created_at: "2026-12-20",
  },
  {
    id: 6,
    user_id: 10,
    type: "announcement",
    title: "Counter QR posters ready",
    body: "Download your shop QR code from the Counter QR tab in your dashboard.",
    dedupe_key: null,
    read_at: "2026-12-10",
    created_at: "2026-12-09",
  },
];

export const DEMO_NOTIFICATION_DELIVERIES = [
  { notification_id: 1, channel: "sms", status: "queued", attempts: 0, sent_at: null },
  { notification_id: 2, channel: "sms", status: "sent", attempts: 1, sent_at: "2026-12-28" },
  { notification_id: 3, channel: "sms", status: "failed", attempts: 3, sent_at: null },
  { notification_id: 4, channel: "sms", status: "sent", attempts: 1, sent_at: "2026-11-15" },
  { notification_id: 5, channel: "sms", status: "sent", attempts: 1, sent_at: "2026-12-20" },
  { notification_id: 6, channel: "email", status: "sent", attempts: 1, sent_at: "2026-12-09" },
];

// ============================================================================
// Client mirrors of the PostgreSQL public_* views and search_shops(q)
// ============================================================================

export function getPublicShops() {
  return DEMO_SHOPS.filter((s) => s.status === "live").map((s) => ({
    id: s.id,
    subdomain: s.subdomain,
    type: s.type,
    name: s.name,
    licence_holder: s.licence_holder,
    address: s.address,
    district: s.district,
    pincode: s.pincode,
    phone: s.phone,
    email: s.email,
    opening_hours: s.opening_hours,
    gstin: s.gstin,
    stock_updated_at: s.stock_updated_at,
    weekly_confirmed_at: s.weekly_confirmed_at,
  }));
}

export function getPublicLicences(shopId, today = DEMO_TODAY) {
  const isLive = getPublicShops().some((s) => s.id === shopId);
  if (!isLive) return [];
  return DEMO_LICENCES.filter(
    (l) =>
      l.shop_id === shopId &&
      l.verified_at !== null &&
      (l.valid_until === null || l.valid_until >= today)
  ).map((l) => ({
    shop_id: l.shop_id,
    form_type: l.form_type,
    licence_no: l.licence_no,
  }));
}

export function getPublicPharmacists(shopId, today = DEMO_TODAY) {
  const isLive = getPublicShops().some((s) => s.id === shopId);
  if (!isLive) return [];
  return DEMO_PHARMACISTS.filter(
    (p) =>
      p.shop_id === shopId &&
      p.active_from <= today &&
      (p.active_to === null || p.active_to >= today)
  ).map((p) => ({
    shop_id: p.shop_id,
    name: p.name,
    registration_no: p.registration_no,
    photo_key: p.photo_key,
  }));
}

export function getPublicStock(shopId = null, today = DEMO_TODAY) {
  const confirmedMap = new Map(
    getPublicShops()
      .filter((s) => isWeeklyStockConfirmed(s, today))
      .map((s) => [s.id, s])
  );
  return DEMO_STOCK_ITEMS.filter((i) => {
    if (!confirmedMap.has(i.shop_id)) return false;
    return shopId === null || i.shop_id === shopId;
  }).map((i) => {
    const shop = confirmedMap.get(i.shop_id);
    const isHospital = shop.type === "hospital";
    return {
      id: i.id,
      shop_id: i.shop_id,
      medicine_name: i.medicine_name,
      composition: i.composition,
      company: i.company,
      pack: i.pack,
      quantity: getNonExpiredQuantity(i.id, DEMO_STOCK_BATCHES, today),
      mrp: i.mrp,
      purchase_price: isHospital ? i.purchase_price : null,
      sale_price: isHospital ? i.sale_price : null,
      updated_at: i.updated_at,
    };
  });
}

export function searchPublicShops(rawQuery) {
  const q = String(rawQuery ?? "").trim();
  if (q.length < 2) return [];
  const lower = q.toLowerCase();
  return getPublicShops()
    .filter(
      (s) =>
        s.name.toLowerCase().includes(lower) ||
        s.subdomain.toLowerCase().startsWith(lower) ||
        s.district.toLowerCase().startsWith(lower) ||
        s.pincode === q
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 20);
}
