// POST /api/auth/signup — registers a shop, owner login, drug licences, pharmacist,
// and counter QR inside a single PostgreSQL transaction.
import { NextResponse } from "next/server";
import { isDatabaseConfigured, withTransaction } from "@/lib/db";
import { attachSessionCookie, hashPassword } from "@/lib/auth";
import { saveUploadedFile } from "@/lib/uploads";
import {
  ALLOWED_DOC_MIME,
  ALLOWED_PHOTO_MIME,
  EMAIL_REGEX,
  LICENCE_FORM_TYPES,
  isValidGstin,
  isValidMobile,
  isValidPincode,
  isValidSubdomain,
} from "@/lib/schema";

export async function POST(request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured. Set DATABASE_URL and run npm run db:init." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();

    // Step 1: owner login
    const mobile = String(formData.get("mobile") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    if (!isValidMobile(mobile)) {
      return NextResponse.json({ error: "Invalid 10-digit mobile number." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    }

    // Step 2: shop profile
    const type = String(formData.get("type") ?? "").trim();
    const name = String(formData.get("name") ?? "").trim();
    const licence_holder = String(formData.get("licence_holder") ?? "").trim();
    const subdomain = String(formData.get("subdomain") ?? "").trim().toLowerCase();
    const address = String(formData.get("address") ?? "").trim();
    const district = String(formData.get("district") ?? "").trim();
    const pincode = String(formData.get("pincode") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim() || null;
    const opening_hours = String(formData.get("opening_hours") ?? "").trim() || null;
    const gstin = String(formData.get("gstin") ?? "").trim().toUpperCase() || null;

    if (!["retail", "hospital"].includes(type)) {
      return NextResponse.json({ error: "Invalid pharmacy type." }, { status: 400 });
    }
    if (!name || !licence_holder || !address || !district || !phone) {
      return NextResponse.json({ error: "All required shop fields must be filled." }, { status: 400 });
    }
    if (!isValidSubdomain(subdomain)) {
      return NextResponse.json({ error: "Invalid or reserved subdomain." }, { status: 400 });
    }
    if (!isValidPincode(pincode)) {
      return NextResponse.json({ error: "Pincode must be 6 digits." }, { status: 400 });
    }
    if (email && !EMAIL_REGEX.test(email)) {
      return NextResponse.json({ error: "Invalid shop email address." }, { status: 400 });
    }
    if (gstin && !isValidGstin(gstin)) {
      return NextResponse.json({ error: "Invalid 15-character GSTIN." }, { status: 400 });
    }

    // Step 3: licences JSON metadata + optional uploaded files
    let licencesMeta = [];
    try {
      licencesMeta = JSON.parse(String(formData.get("licences_json") ?? "[]"));
    } catch {
      return NextResponse.json({ error: "Invalid licences payload." }, { status: 400 });
    }
    if (!Array.isArray(licencesMeta) || licencesMeta.length === 0) {
      return NextResponse.json({ error: "At least one drug licence is required." }, { status: 400 });
    }
    for (const lic of licencesMeta) {
      if (!LICENCE_FORM_TYPES.includes(lic.form_type) || !String(lic.licence_no ?? "").trim()) {
        return NextResponse.json({ error: "Each licence needs a valid form type and licence number." }, { status: 400 });
      }
    }

    // Step 4: pharmacist & consent
    const phName = String(formData.get("pharmacist_name") ?? "").trim();
    const registration_no = String(formData.get("registration_no") ?? "").trim();
    const reg_valid_until = String(formData.get("reg_valid_until") ?? "").trim() || null;
    const active_from = String(formData.get("active_from") ?? "").trim();
    const active_to = String(formData.get("active_to") ?? "").trim() || null;
    const consent = formData.get("consent");

    if (!phName || !registration_no || !active_from || !consent) {
      return NextResponse.json(
        { error: "Pharmacist name, registration number, appointment date, and consent are required." },
        { status: 400 }
      );
    }
    if (active_to && active_to < active_from) {
      return NextResponse.json(
        { error: "Pharmacist end date must be on or after start date." },
        { status: 400 }
      );
    }

    // Persist uploaded files safely before opening DB transaction
    const photoKey = await saveUploadedFile(
      formData.get("photo"),
      "pharmacist-photos",
      ALLOWED_PHOTO_MIME
    );
    const certKey = await saveUploadedFile(
      formData.get("certificate"),
      "pharmacist-certs",
      ALLOWED_DOC_MIME
    );

    const licenceFileKeys = [];
    for (let i = 0; i < licencesMeta.length; i++) {
      const file = formData.get(`licence_file_${i}`);
      licenceFileKeys.push(await saveUploadedFile(file, "licences", ALLOWED_DOC_MIME));
    }

    const baseDomain = process.env.APP_BASE_DOMAIN || "pharmio.in";
    const passwordHash = hashPassword(password);

    const result = await withTransaction(async (client) => {
      const shopRes = await client.query(
        `INSERT INTO shops (
           subdomain, type, name, licence_holder, address, district,
           pincode, phone, email, opening_hours, gstin, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending')
         RETURNING id, subdomain, name, status`,
        [subdomain, type, name, licence_holder, address, district, pincode, phone, email, opening_hours, gstin]
      );
      const shop = shopRes.rows[0];

      // Creating the owner user triggers `users_owner` to notify platform admins
      const userRes = await client.query(
        `INSERT INTO users (shop_id, mobile, password_hash, role)
         VALUES ($1, $2, $3, 'owner')
         RETURNING id, mobile, role`,
        [shop.id, mobile, passwordHash]
      );
      const user = userRes.rows[0];

      for (let i = 0; i < licencesMeta.length; i++) {
        const lic = licencesMeta[i];
        await client.query(
          `INSERT INTO licences (shop_id, form_type, licence_no, valid_until, file_key)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            shop.id,
            lic.form_type,
            String(lic.licence_no).trim(),
            lic.valid_until || null,
            licenceFileKeys[i],
          ]
        );
      }

      await client.query(
        `INSERT INTO pharmacists (
           shop_id, name, registration_no, reg_valid_until,
           photo_key, certificate_key, consent_at, active_from, active_to
         ) VALUES ($1,$2,$3,$4,$5,$6,now(),$7,$8)`,
        [shop.id, phName, registration_no, reg_valid_until, photoKey, certKey, active_from, active_to]
      );

      await client.query(
        `INSERT INTO qr_codes (shop_id, target_url)
         VALUES ($1, $2)`,
        [shop.id, `https://${shop.subdomain}.${baseDomain}`]
      );

      return { shop, user };
    });

    const response = NextResponse.json(
      {
        user: {
          id: Number(result.user.id),
          shopId: Number(result.shop.id),
          mobile: result.user.mobile,
          role: result.user.role,
        },
        shop: result.shop,
      },
      { status: 201 }
    );
    return attachSessionCookie(response, result.user.id);
  } catch (err) {
    if (err.code === "23505") {
      const detail = String(err.detail || "");
      if (detail.includes("mobile")) {
        return NextResponse.json({ error: "Mobile number is already registered." }, { status: 409 });
      }
      if (detail.includes("subdomain")) {
        return NextResponse.json({ error: "That subdomain is already taken." }, { status: 409 });
      }
      if (detail.includes("form_type")) {
        return NextResponse.json(
          { error: "A licence with that form type and licence number is already registered." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: "Duplicate record detected." }, { status: 409 });
    }
    return NextResponse.json({ error: err.message || "Registration failed." }, { status: 400 });
  }
}
