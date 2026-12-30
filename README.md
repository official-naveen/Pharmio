# Pharmio

**Pharmio** is a multi-tenant pharmacy discovery, inventory, compliance, and billing platform built with **Next.js 16 (App Router)** and backed by **PostgreSQL 15+** (`db/schema.sql`).

Every approved pharmacy gets its own public storefront URL (`<subdomain>.pharmio.in`) with Indian statutory disclosures, a Counter QR page, batch-tracked stock management, atomic billing, and printable A4 / 80mm thermal PDF invoices.

---

## Key Features

### 1. Public Buyer Discovery
- **Home (`/`)**: Quick medicine search and live stock summary from `public_shops` & `public_stock`.
- **Medicine & Pharmacy Search (`/search`)**:
  - Live queries via `/api/public/search` using the read-only `shop_public` role (`public_stock` & `search_shops(q)`).
  - Non-expired batch quantities only; shops without a weekly confirmation in the last 7 days are hidden automatically.
  - Retail pharmacies expose `MRP`; hospital pharmacies also expose `purchase_price` and `sale_price`.
- **Medicine Comparison (`/medicine/[id]`)**: Side-by-side price and stock comparison across live confirmed pharmacies.
- **Pharmacy Storefront (`/shops/[id]`)**:
  - Shop contact details, registered premises, opening hours, and GSTIN.
  - **Mandatory Pharmacy Disclosure (India)** (*Drugs & Cosmetics Rules, 1945 · Pharmacy Act, 1948*): Licence Holder, verified Drug Licences (`Form 20/21/20B/21B`), appointed Registered Pharmacist(s) with State Council Registration No., and Schedule H/H1/X dispensing notice.
  - Searchable, brand-filterable, sortable live inventory and Counter QR card.

### 2. Auth & Onboarding
- **4-Step Pharmacy Registration (`/signup` -> `POST /api/auth/signup`)**:
  - Creates `shops` (`pending`), `users` (`owner`), `licences[]`, `pharmacists`, and `qr_codes` inside one transaction.
  - Stores uploaded licence files and pharmacist documents privately under `storage/uploads/`, served with strict authorization via `/api/files/[...key]`.
- **Login (`/login`), Logout (`/api/auth/logout`), Session (`/api/auth/me`) & Password Reset (`/forgot-password`)**:
  - Mobile-based auth (`users.mobile` + `scrypt` `password_hash`) with signed `HttpOnly` session cookies (`SESSION_SECRET`).

### 3. Shop Dashboard (`/dashboard`)
- **Tenant Isolation (RLS)**: Executes queries inside `withShopSession()` (`SET LOCAL ROLE shop_app` + `app.shop_id` + `app.user_id`).
- **Compulsory Weekly Stock Confirmation (`POST /api/dashboard/confirm-weekly`)**: Calls `confirm_weekly_stock()`.
- **Stock & Batches (`/api/dashboard/stock/*`, `/api/dashboard/batches/*`)**:
  - Add/update/delete unbilled items (`delete_stock_item()`), link medicine barcodes via phone camera or USB/manual scanner, and manage batches (`delete_stock_batch()`), with `sync_quantity()` keeping `stock_items.quantity` synced.
- **Barcode Billing & Email Invoices (`POST /api/dashboard/sales`, `POST /api/dashboard/sales/[id]/email`)**:
  - Scan medicine packs using the **phone camera** (`BarcodeDetector` + `@zxing/browser` fallback) or USB barcode scanner to automatically match the shop's stock item, select its earliest-expiring (FEFO) sellable batch, and increment bill quantities.
  - Unlinked barcodes can be linked to an existing medicine inline during billing.
  - Calls `create_sale()` atomically for non-expired sellable batches.
  - Generates **A4** and **Thermal 80mm** invoices (`InvoiceModal`) with Pharmio logo branding, verified licence numbers, pharmacist details, amount in words, MRP savings, isolated `<iframe>` PDF printing, offline HTML download, and **buyer email delivery** sent from the platform's configured SMTP account (`SMTP_USER` + app password `SMTP_PASS`).
- **Owner-only Team & Profile (`/api/dashboard/staff/*`, `/api/dashboard/profile`)**: Manage staff logins and update shop `phone`, `email`, `opening_hours`.

### 4. Admin Console (`/admin`) & Notifications (`/notifications`)
- **Admin Controls (`/api/admin/*`)**:
  - Approve, go live, suspend, or reactivate shops (triggering `shop_status_notify()` and issuing `qr_codes`).
  - Edit shop identity fields, verify/revoke/add drug licences, inspect uploaded private files, appoint/end pharmacist tenures, and issue Counter QR codes.
  - Send targeted or broadcast notifications (`notify()`), run `daily_reminders()`, and mark `notification_deliveries` as sent.
- **Notifications Inbox (`/notifications` -> `/api/notifications`)**: Live unread bell badge in the navbar and per-user `read_at` tracking.

---

## Database & Local Setup

### 1. Prerequisites
- **Node.js 20+**
- **PostgreSQL 15+** running locally or remotely

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your PostgreSQL connection string and session secret:

```bash
cp .env.example .env.local
```

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/pharmio
SESSION_SECRET=replace-with-a-random-32-char-secret
APP_BASE_DOMAIN=pharmio.in

# Platform SMTP for emailing customer invoices from your own email + app password
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-16-char-app-password
SMTP_FROM_NAME=Pharmio Billing
```

> **Note on Email & Phone Camera:**
> - For Gmail, enable 2-Step Verification and generate a 16-character **App Password** for `SMTP_PASS` (never commit `.env.local`). Buyers receive invoices sent from `SMTP_USER` with `Reply-To` set to the pharmacy's email when available.
> - Phone camera scanning uses `navigator.mediaDevices.getUserMedia`, which browsers require to be served over **HTTPS** (or `localhost`). On local HTTP LAN IPs, use an HTTPS tunnel or the manual/USB scanner input.

### 3. Install Dependencies & Initialize Database

```bash
npm install
npm run db:init
```

Create your first platform admin account (`role = 'admin'`, `shop_id = NULL`):

```bash
npm run db:admin -- 9900000001 YourStrongPassword
```

To reset and re-apply `db/schema.sql` from scratch:

```bash
npm run db:init -- --reset
```

### 4. Run the App

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Verify DB connectivity anytime at `GET /api/health`.

### Scripts
- `npm run dev` — Start the Next.js development server
- `npm run build` — Build for production
- `npm run lint` — Run ESLint
- `npm run db:init` — Apply `db/schema.sql` to `DATABASE_URL`
- `npm run db:admin -- <mobile> <password>` — Create or update a platform admin user
- `npm run db:seed` — Populate sample pharmacies, stock batches, bills, and notifications
