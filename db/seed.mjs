// Seed realistic pharmacies, logins, drug licences, pharmacists, stock batches,
// sample sales/invoices, QR codes, and notifications into PostgreSQL.
// Usage: npm run db:seed

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Pool } from "pg";

function loadEnvFiles() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!(key in process.env)) process.env[key] = val;
    }
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

const DEMO_PASSWORD = "Password@123";

const SHOPS_SEED = [
  {
    subdomain: "medcare-mgroad",
    type: "retail",
    name: "MedCare Pharmacy",
    licence_holder: "Rohan Deshmukh",
    address: "14 MG Road, Near Central Bus Stand",
    district: "Pune",
    pincode: "411001",
    phone: "9820112233",
    email: "desk@medcare.in",
    opening_hours: "8:30 AM – 10:30 PM, daily",
    gstin: "27ABCDE1234F1Z5",
    status: "live",
    confirmedDaysAgo: 1,
    qrScans: 142,
    ownerMobile: "9820112233",
    staffMobile: "9820998877",
    licences: [
      { form_type: "20", licence_no: "MH-PZ4-102938", daysValid: 540, verified: true },
      { form_type: "21", licence_no: "MH-PZ4-102939", daysValid: 22, verified: true },
    ],
    pharmacist: { name: "Priya Kulkarni", registration_no: "MHPC-78452", daysValid: 25 },
    items: [
      {
        medicine_name: "Paracetamol 500 mg",
        composition: "Paracetamol IP 500 mg",
        company: "Cipla",
        pack: "Strip of 15 tablets",
        barcode: "8901148201019",
        mrp: 30.0,
        purchase_price: null,
        sale_price: 27.0,
        batches: [
          { batch_no: "PCM26A", daysToExpiry: 260, quantity: 38 },
          { batch_no: "PCM26B", daysToExpiry: 440, quantity: 14 },
          { batch_no: "PCM25X", daysToExpiry: -15, quantity: 5 },
        ],
      },
      {
        medicine_name: "Cetirizine 10 mg",
        composition: "Cetirizine Hydrochloride 10 mg",
        company: "Dr. Reddy's",
        pack: "Strip of 10 tablets",
        barcode: "8901148201026",
        mrp: 22.0,
        purchase_price: null,
        sale_price: 19.5,
        batches: [{ batch_no: "CTZ26C", daysToExpiry: 210, quantity: 24 }],
      },
      {
        medicine_name: "Pantoprazole 40 mg",
        composition: "Pantoprazole Sodium 40 mg",
        company: "Alkem",
        pack: "Strip of 15 tablets",
        barcode: "8901148201033",
        mrp: 155.0,
        purchase_price: null,
        sale_price: 132.0,
        batches: [{ batch_no: "PAN26D", daysToExpiry: 380, quantity: 22 }],
      },
      {
        medicine_name: "Azithromycin 500 mg",
        composition: "Azithromycin IP 500 mg",
        company: "Cipla",
        pack: "Strip of 5 tablets",
        barcode: "8901148201040",
        mrp: 120.0,
        purchase_price: null,
        sale_price: 105.0,
        batches: [{ batch_no: "AZI26M", daysToExpiry: 310, quantity: 18 }],
      },
    ],
  },
  {
    subdomain: "citycare-hospital",
    type: "hospital",
    name: "CityCare Hospital Pharmacy",
    licence_holder: "CityCare Medical Trust",
    address: "Block B, Ground Floor, Station Road",
    district: "Pune",
    pincode: "411004",
    phone: "9820445566",
    email: "pharmacy@citycare.in",
    opening_hours: "Open 24 hours",
    gstin: "27AAACC4567G1Z2",
    status: "live",
    confirmedDaysAgo: 2,
    qrScans: 89,
    ownerMobile: "9820445566",
    licences: [
      { form_type: "20", licence_no: "MH-PZ4-209111", daysValid: 720, verified: true },
      { form_type: "21B", licence_no: "MH-PZ4-209112", daysValid: 720, verified: true },
    ],
    pharmacist: { name: "Dr. Sameer Joshi", registration_no: "MHPC-61209", daysValid: 680 },
    items: [
      {
        medicine_name: "Paracetamol 500 mg",
        composition: "Paracetamol IP 500 mg",
        company: "GSK",
        pack: "Strip of 15 tablets",
        barcode: "8901148201057",
        mrp: 32.0,
        purchase_price: 18.5,
        sale_price: 24.5,
        batches: [{ batch_no: "GSK261", daysToExpiry: 340, quantity: 120 }],
      },
      {
        medicine_name: "Azithromycin 500 mg",
        composition: "Azithromycin IP 500 mg",
        company: "Sun Pharma",
        pack: "Strip of 5 tablets",
        barcode: "8901148201064",
        mrp: 118.0,
        purchase_price: 72.0,
        sale_price: 96.0,
        batches: [{ batch_no: "AZI26H", daysToExpiry: 280, quantity: 34 }],
      },
      {
        medicine_name: "Pantoprazole 40 mg",
        composition: "Pantoprazole Sodium 40 mg",
        company: "Alkem",
        pack: "Strip of 15 tablets",
        barcode: "8901148201071",
        mrp: 155.0,
        purchase_price: 89.0,
        sale_price: 119.0,
        batches: [{ batch_no: "PAN26K", daysToExpiry: 400, quantity: 60 }],
      },
      {
        medicine_name: "Amoxicillin 625 mg",
        composition: "Amoxycillin 500 mg + Clavulanic Acid 125 mg",
        company: "GlaxoSmithKline",
        pack: "Strip of 10 tablets",
        barcode: "8901148201088",
        mrp: 223.0,
        purchase_price: 138.0,
        sale_price: 178.0,
        batches: [{ batch_no: "AUG26P", daysToExpiry: 300, quantity: 45 }],
      },
    ],
  },
  {
    subdomain: "arogya-seva",
    type: "retail",
    name: "Arogya Seva Kendra",
    licence_holder: "Suresh Patil",
    address: "Shop 3, Shivaji Nagar Market",
    district: "Mumbai",
    pincode: "400001",
    phone: "9819554433",
    email: "care@arogyaseva.in",
    opening_hours: "8:00 AM – 11:00 PM, daily",
    gstin: "27AADFA4411H1Z6",
    status: "live",
    confirmedDaysAgo: 0,
    qrScans: 64,
    ownerMobile: "9819554433",
    licences: [
      { form_type: "20", licence_no: "MH-MUM-778811", daysValid: 610, verified: true },
      { form_type: "21", licence_no: "MH-MUM-778812", daysValid: 610, verified: true },
    ],
    pharmacist: { name: "Sneha Iyer", registration_no: "MHPC-69214", daysValid: 500 },
    items: [
      {
        medicine_name: "Paracetamol 500 mg",
        composition: "Paracetamol IP 500 mg",
        company: "Abbott",
        pack: "Strip of 15 tablets",
        barcode: "8901148201095",
        mrp: 28.0,
        purchase_price: null,
        sale_price: 25.0,
        batches: [{ batch_no: "ABT261", daysToExpiry: 320, quantity: 75 }],
      },
      {
        medicine_name: "Cetirizine 10 mg",
        composition: "Cetirizine Hydrochloride 10 mg",
        company: "Cipla",
        pack: "Strip of 10 tablets",
        barcode: "8901148201101",
        mrp: 20.0,
        purchase_price: null,
        sale_price: 18.0,
        batches: [{ batch_no: "CTZ26M", daysToExpiry: 290, quantity: 42 }],
      },
      {
        medicine_name: "Vitamin D3 60000 IU",
        composition: "Cholecalciferol 60000 IU",
        company: "USV",
        pack: "Strip of 4 capsules",
        barcode: "8901148201118",
        mrp: 132.0,
        purchase_price: null,
        sale_price: 118.0,
        batches: [{ batch_no: "VIT26U", daysToExpiry: 410, quantity: 30 }],
      },
    ],
  },
  {
    subdomain: "deccan-medico",
    type: "retail",
    name: "Deccan Medico",
    licence_holder: "Meera Kulkarni",
    address: "22 FC Road, Deccan Gymkhana",
    district: "Pune",
    pincode: "411004",
    phone: "9822778899",
    email: "contact@deccanmedico.in",
    opening_hours: "9:00 AM – 10:00 PM, daily",
    gstin: "27BBCDX1122F1Z9",
    status: "live",
    confirmedDaysAgo: 10, // Overdue (>7 days) -> public_stock hides stock until re-confirmed
    qrScans: 34,
    ownerMobile: "9822778899",
    licences: [
      { form_type: "20", licence_no: "MH-PZ4-508822", daysValid: 540, verified: true },
    ],
    pharmacist: { name: "Kiran Pawar", registration_no: "MHPC-73318", daysValid: 420 },
    items: [
      {
        medicine_name: "Paracetamol 500 mg",
        composition: "Paracetamol IP 500 mg",
        company: "Micro Labs",
        pack: "Strip of 15 tablets",
        barcode: "8901148201125",
        mrp: 29.0,
        purchase_price: null,
        sale_price: 26.0,
        batches: [{ batch_no: "DEC26A", daysToExpiry: 300, quantity: 40 }],
      },
    ],
  },
  {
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
    confirmedDaysAgo: null,
    qrScans: 12,
    ownerMobile: "9765001122",
    licences: [
      { form_type: "20", licence_no: "MH-NK1-405566", daysValid: 200, verified: true },
    ],
    pharmacist: { name: "Arjun Rao", registration_no: "MHPC-55190", daysValid: 480 },
    items: [],
  },
  {
    subdomain: "sunrise-medical",
    type: "retail",
    name: "Sunrise Medicals",
    licence_holder: "Anjali Nair",
    address: "88 Link Road, Opp. Metro Gate 2",
    district: "Thane",
    pincode: "400601",
    phone: "9892334455",
    email: "hello@sunrisemedicals.in",
    opening_hours: "9:00 AM – 10:00 PM, Mon–Sat",
    gstin: null,
    status: "pending",
    confirmedDaysAgo: null,
    qrScans: 0,
    ownerMobile: "9892334455",
    licences: [
      { form_type: "20", licence_no: "MH-TH2-304455", daysValid: 365, verified: false },
    ],
    pharmacist: { name: "Neha Sharma", registration_no: "MHPC-90431", daysValid: 650 },
    items: [],
  },
];

async function main() {
  loadEnvFiles();
  if (!process.env.DATABASE_URL) {
    console.error("ERROR: DATABASE_URL is not set in .env.local or .env.");
    process.exit(1);
  }

  const baseDomain = process.env.APP_BASE_DOMAIN || "pharmio.in";
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const adminRes = await client.query(
      `SELECT id, mobile FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`
    );
    const adminId = adminRes.rows[0]?.id ?? null;

    const passwordHash = hashPassword(DEMO_PASSWORD);
    const seededShops = [];

    for (const entry of SHOPS_SEED) {
      const existingShop = await client.query(
        `SELECT id FROM shops WHERE subdomain = $1`,
        [entry.subdomain]
      );
      if (existingShop.rowCount > 0) {
        console.log(`Skipping existing shop: ${entry.subdomain}`);
        continue;
      }

      // Insert shop with weekly_confirmed_at computed cleanly relative to now()
      const shopRes = await client.query(
        `INSERT INTO shops (
           subdomain, type, name, licence_holder, address, district,
           pincode, phone, email, opening_hours, gstin, status,
           weekly_confirmed_at
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
           CASE WHEN $13::int IS NULL THEN NULL ELSE now() - ($13 || ' days')::interval END
         )
         RETURNING id, subdomain, name, status`,
        [
          entry.subdomain,
          entry.type,
          entry.name,
          entry.licence_holder,
          entry.address,
          entry.district,
          entry.pincode,
          entry.phone,
          entry.email,
          entry.opening_hours,
          entry.gstin,
          entry.status,
          entry.confirmedDaysAgo,
        ]
      );
      const shop = shopRes.rows[0];
      seededShops.push(shop);

      // Owner user (triggers users_owner notification to admin)
      const ownerRes = await client.query(
        `INSERT INTO users (shop_id, mobile, password_hash, role)
         VALUES ($1, $2, $3, 'owner')
         ON CONFLICT (mobile) DO NOTHING
         RETURNING id`,
        [shop.id, entry.ownerMobile, passwordHash]
      );
      const ownerId = ownerRes.rows[0]?.id ?? null;

      let staffId = null;
      if (entry.staffMobile) {
        const staffRes = await client.query(
          `INSERT INTO users (shop_id, mobile, password_hash, role)
           VALUES ($1, $2, $3, 'staff')
           ON CONFLICT (mobile) DO NOTHING
           RETURNING id`,
          [shop.id, entry.staffMobile, passwordHash]
        );
        staffId = staffRes.rows[0]?.id ?? null;
      }

      // Drug licences
      for (const lic of entry.licences) {
        const shouldVerify = lic.verified && adminId !== null;
        await client.query(
          `INSERT INTO licences (
             shop_id, form_type, licence_no, valid_until, verified_at, verified_by
           ) VALUES (
             $1, $2, $3, CURRENT_DATE + $4::int,
             CASE WHEN $5::boolean THEN now() ELSE NULL END,
             CASE WHEN $5::boolean THEN $6::bigint ELSE NULL END
           )
           ON CONFLICT (form_type, licence_no) DO NOTHING`,
          [shop.id, lic.form_type, lic.licence_no, lic.daysValid, shouldVerify, adminId]
        );
      }

      // Registered pharmacist
      await client.query(
        `INSERT INTO pharmacists (
           shop_id, name, registration_no, reg_valid_until,
           consent_at, active_from, active_to
         ) VALUES (
           $1, $2, $3, CURRENT_DATE + $4::int,
           now() - interval '30 days', CURRENT_DATE - 30, NULL
         )`,
        [
          shop.id,
          entry.pharmacist.name,
          entry.pharmacist.registration_no,
          entry.pharmacist.daysValid,
        ]
      );

      // Counter QR code for approved/live/overdue shops
      if (entry.status !== "pending") {
        await client.query(
          `INSERT INTO qr_codes (shop_id, target_url, scan_count)
           VALUES ($1, $2, $3)
           ON CONFLICT (shop_id) DO NOTHING`,
          [shop.id, `https://${entry.subdomain}.${baseDomain}`, entry.qrScans]
        );
      }

      // Stock items + batches (batch_sync trigger auto-calculates stock_items.quantity)
      const createdBatches = [];
      for (const item of entry.items) {
        const itemRes = await client.query(
          `INSERT INTO stock_items (
             shop_id, medicine_name, composition, company, pack, barcode,
             mrp, purchase_price, sale_price
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           RETURNING id, sale_price, mrp`,
          [
            shop.id,
            item.medicine_name,
            item.composition,
            item.company,
            item.pack,
            item.barcode || null,
            item.mrp,
            item.purchase_price,
            item.sale_price,
          ]
        );
        const itemId = itemRes.rows[0].id;

        for (const b of item.batches) {
          const bRes = await client.query(
            `INSERT INTO stock_batches (
               shop_id, stock_item_id, batch_no, expiry_date, quantity
             ) VALUES ($1, $2, $3, CURRENT_DATE + $4::int, $5)
             RETURNING id`,
            [shop.id, itemId, b.batch_no, b.daysToExpiry, b.quantity]
          );
          if (b.daysToExpiry > 0 && b.quantity >= 3) {
            createdBatches.push({
              batch_id: Number(bRes.rows[0].id),
              unit_price: Number(item.sale_price ?? item.mrp ?? 25),
            });
          }
        }
      }

      // Sample invoice via create_sale() on the primary retail shop
      if (entry.subdomain === "medcare-mgroad" && ownerId && createdBatches.length >= 2) {
        await client.query(`SELECT set_config('app.shop_id', $1, true)`, [String(shop.id)]);
        await client.query(`SELECT set_config('app.user_id', $1, true)`, [String(ownerId)]);
        await client.query(
          `SELECT create_sale($1::jsonb, $2, $3)`,
          [
            JSON.stringify([
              { batch_id: createdBatches[0].batch_id, quantity: 2, unit_price: createdBatches[0].unit_price },
              { batch_id: createdBatches[1].batch_id, quantity: 1, unit_price: createdBatches[1].unit_price },
            ]),
            "Asha Mehta",
            "Dr. S. Kulkarni",
          ]
        );

        if (staffId && createdBatches[2]) {
          await client.query(`SELECT set_config('app.user_id', $1, true)`, [String(staffId)]);
          await client.query(
            `SELECT create_sale($1::jsonb, NULL, NULL)`,
            [
              JSON.stringify([
                { batch_id: createdBatches[2].batch_id, quantity: 1, unit_price: createdBatches[2].unit_price },
              ]),
            ]
          );
        }
      }
    }

    // Run daily_reminders() so expiry & overdue stock notifications populate too
    await client.query(`SELECT daily_reminders()`);

    // Add one welcome announcement to all owners
    await client.query(
      `SELECT notify(NULL, 'owner', 'announcement',
        'Counter QR posters ready',
        'Download or share your shop subdomain link from the Counter QR tab.',
        'welcome-qr-v1')`
    );

    await client.query("COMMIT");

    console.log(`Seeded ${seededShops.length} new shop(s).`);
    if (seededShops.length > 0) {
      console.log("Demo shop login credentials (password for all: Password@123):");
      for (const s of SHOPS_SEED) {
        if (seededShops.some((x) => x.subdomain === s.subdomain)) {
          console.log(`  - ${s.name} (${s.status}): owner ${s.ownerMobile}${s.staffMobile ? `, staff ${s.staffMobile}` : ""}`);
        }
      }
    }
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
