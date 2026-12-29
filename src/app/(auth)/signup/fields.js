// Field definitions and validators for the 4-step pharmacy registration form.
// Every field maps directly to the PostgreSQL schema:
//   Step 1 -> users        (mobile, password -> password_hash, role = 'owner')
//   Step 2 -> shops        (type, name, licence_holder, subdomain, address, district,
//                           pincode, phone, email, opening_hours, gstin)
//   Step 3 -> licences[]   (form_type, licence_no, valid_until, file -> file_key)
//   Step 4 -> pharmacists  (name, registration_no, reg_valid_until, active_from,
//                           active_to, photo -> photo_key, certificate -> certificate_key,
//                           consent -> consent_at)

import {
  ALLOWED_DOC_MIME,
  ALLOWED_PHOTO_MIME,
  EMAIL_REGEX,
  GSTIN_REGEX,
  LICENCE_FORM_TYPES,
  MAX_UPLOAD_BYTES,
  MOBILE_REGEX,
  PINCODE_REGEX,
  RESERVED_SUBDOMAINS,
  SHOP_TYPES,
  SUBDOMAIN_REGEX,
} from "@/lib/schema";

const todayIso = () => new Date().toISOString().slice(0, 10);

export const STEP_TITLES = [
  "Account login",
  "Shop profile",
  "Drug licences",
  "Pharmacist & consent",
];

export const ACCOUNT_FIELDS = [
  {
    name: "mobile",
    label: "Login mobile number",
    type: "tel",
    required: true,
    placeholder: "9876543210",
    hint: "10-digit Indian mobile. Private login — never shown on your shop page.",
  },
  {
    name: "password",
    label: "Password",
    type: "password",
    required: true,
    minLength: 8,
    hint: "At least 8 characters (stored hashed as password_hash on the server).",
  },
  {
    name: "confirmPassword",
    label: "Confirm password",
    type: "password",
    required: true,
    hint: "Re-enter the same password.",
  },
];

export const SHOP_FIELDS = [
  {
    name: "type",
    label: "Pharmacy type",
    required: true,
    options: SHOP_TYPES,
    hint: "Hospital pharmacies expose purchase_price and sale_price in public_stock.",
  },
  {
    name: "name",
    label: "Shop name",
    type: "text",
    required: true,
    placeholder: "e.g. MedCare Pharmacy",
    hint: "Shown publicly to buyers on search and your shop page.",
  },
  {
    name: "licence_holder",
    label: "Licence holder name",
    type: "text",
    required: true,
    placeholder: "Name printed on the drug licence",
  },
  {
    name: "subdomain",
    label: "Subdomain",
    type: "text",
    required: true,
    placeholder: "medcare-pune",
    lower: true,
    hint: "3–63 chars: lowercase letters, numbers, hyphens. Cannot be www, admin, api, mail, or app.",
  },
  {
    name: "address",
    label: "Shop address",
    type: "text",
    required: true,
    wide: true,
    placeholder: "Building, street, landmark",
  },
  {
    name: "district",
    label: "District",
    type: "text",
    required: true,
    placeholder: "e.g. Pune",
  },
  {
    name: "pincode",
    label: "Pincode",
    type: "text",
    required: true,
    placeholder: "411001",
    maxLength: 6,
    hint: "Exactly 6 digits.",
  },
  {
    name: "phone",
    label: "Public shop phone",
    type: "tel",
    required: true,
    placeholder: "9820112233",
    hint: "Shown on your public shop page for buyers.",
  },
  {
    name: "email",
    label: "Shop email",
    type: "email",
    required: false,
    placeholder: "desk@yourshop.in",
  },
  {
    name: "opening_hours",
    label: "Opening hours",
    type: "text",
    required: false,
    placeholder: "e.g. 9:00 AM – 10:00 PM, daily",
  },
  {
    name: "gstin",
    label: "GSTIN",
    type: "text",
    required: false,
    upper: true,
    maxLength: 15,
    placeholder: "27ABCDE1234F1Z5",
    hint: "15-character GSTIN (optional if not registered).",
  },
];

export const LICENCE_OPTIONS = LICENCE_FORM_TYPES.map((value) => ({
  value,
  label: `Form ${value}`,
}));

export const PHARMACIST_FIELDS = [
  {
    name: "pharmacist_name",
    label: "Pharmacist full name",
    type: "text",
    required: true,
  },
  {
    name: "registration_no",
    label: "State council registration number",
    type: "text",
    required: true,
    placeholder: "e.g. MHPC-78452",
  },
  {
    name: "reg_valid_until",
    label: "Registration valid until",
    type: "date",
    required: false,
    hint: "Optional if permanent or awaiting renewal date.",
  },
  {
    name: "active_from",
    label: "Appointed from",
    type: "date",
    required: true,
    hint: "Date this pharmacist started at the shop.",
  },
  {
    name: "active_to",
    label: "Appointed until",
    type: "date",
    required: false,
    hint: "Leave blank if currently appointed.",
  },
  {
    name: "photo",
    label: "Pharmacist photo",
    type: "file",
    required: false,
    accept: ".jpg,.jpeg,.png,.webp",
    hint: "JPG, PNG, or WebP up to 2 MB (optional).",
  },
  {
    name: "certificate",
    label: "Registration certificate",
    type: "file",
    required: false,
    accept: ".pdf,.jpg,.jpeg,.png",
    hint: "PDF, JPG, or PNG up to 2 MB. Stored privately (certificate_key).",
  },
  {
    name: "consent",
    label:
      "I confirm the pharmacist has consented to share these details for verification and listing (records consent_at).",
    type: "checkbox",
    required: true,
    wide: true,
  },
];

// Validates Step 0 (users)
export function validateAccount(formData) {
  const errors = {};
  const mobile = String(formData.get("mobile") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (!mobile) errors.mobile = "Mobile number is required.";
  else if (!MOBILE_REGEX.test(mobile))
    errors.mobile = "Enter a valid 10-digit Indian mobile number.";

  if (!password) errors.password = "Password is required.";
  else if (password.length < 8)
    errors.password = "Use at least 8 characters.";

  if (!confirm) errors.confirmPassword = "Please confirm your password.";
  else if (password !== confirm)
    errors.confirmPassword = "Passwords do not match.";

  return errors;
}

// Validates Step 1 (shops)
export function validateShop(formData) {
  const errors = {};
  const type = String(formData.get("type") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const licenceHolder = String(formData.get("licence_holder") ?? "").trim();
  const subdomain = String(formData.get("subdomain") ?? "").trim().toLowerCase();
  const address = String(formData.get("address") ?? "").trim();
  const district = String(formData.get("district") ?? "").trim();
  const pincode = String(formData.get("pincode") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const gstin = String(formData.get("gstin") ?? "").trim().toUpperCase();

  if (!SHOP_TYPES.some((t) => t.value === type))
    errors.type = "Choose retail or hospital pharmacy.";
  if (!name) errors.name = "Shop name is required.";
  if (!licenceHolder) errors.licence_holder = "Licence holder name is required.";

  if (!subdomain) errors.subdomain = "Subdomain is required.";
  else if (RESERVED_SUBDOMAINS.includes(subdomain))
    errors.subdomain = `"${subdomain}" is reserved. Pick another name.`;
  else if (!SUBDOMAIN_REGEX.test(subdomain))
    errors.subdomain =
      "Use 3–63 chars: lowercase letters, numbers, and hyphens (cannot start/end with a hyphen).";

  if (!address) errors.address = "Address is required.";
  if (!district) errors.district = "District is required.";
  if (!PINCODE_REGEX.test(pincode))
    errors.pincode = "Enter an exact 6-digit numeric pincode.";
  if (!phone) errors.phone = "Public shop phone is required.";
  if (email && !EMAIL_REGEX.test(email))
    errors.email = "Enter a valid email address.";
  if (gstin && !GSTIN_REGEX.test(gstin))
    errors.gstin = "Enter a valid 15-character GSTIN.";

  return errors;
}

// Validates Step 2 (dynamic licences[] rows — enforces UNIQUE (form_type, licence_no))
export function validateLicences(rows) {
  const errors = {};
  const seen = new Set();
  const today = todayIso();

  rows.forEach((row) => {
    const prefix = `lic_${row.key}_`;
    const formType = String(row.form_type ?? "").trim();
    const licenceNo = String(row.licence_no ?? "").trim();
    const validUntil = String(row.valid_until ?? "").trim();

    if (!formType) errors[`${prefix}form_type`] = "Select a form type.";
    if (!licenceNo) errors[`${prefix}licence_no`] = "Licence number is required.";

    if (formType && licenceNo) {
      const pairKey = `${formType.toUpperCase()}::${licenceNo.toUpperCase()}`;
      if (seen.has(pairKey)) {
        errors[`${prefix}licence_no`] = "Duplicate form type and licence number.";
      }
      seen.add(pairKey);
    }

    if (validUntil && validUntil < today) {
      errors[`${prefix}valid_until`] = "Date cannot be in the past.";
    }

    if (row.file && row.file.size > 0) {
      if (!ALLOWED_DOC_MIME.includes(row.file.type) || row.file.size > MAX_UPLOAD_BYTES) {
        errors[`${prefix}file`] = "Use PDF, JPG, or PNG up to 2 MB.";
      }
    }
  });

  return errors;
}

// Validates Step 3 (pharmacists — enforces active_to >= active_from and consent_at)
export function validatePharmacist(formData) {
  const errors = {};
  const name = String(formData.get("pharmacist_name") ?? "").trim();
  const regNo = String(formData.get("registration_no") ?? "").trim();
  const regValidUntil = String(formData.get("reg_valid_until") ?? "").trim();
  const activeFrom = String(formData.get("active_from") ?? "").trim();
  const activeTo = String(formData.get("active_to") ?? "").trim();
  const photo = formData.get("photo");
  const cert = formData.get("certificate");
  const consent = formData.get("consent");
  const today = todayIso();

  if (!name) errors.pharmacist_name = "Pharmacist name is required.";
  if (!regNo) errors.registration_no = "Registration number is required.";
  if (regValidUntil && regValidUntil < today)
    errors.reg_valid_until = "Registration date is already expired.";
  if (!activeFrom) errors.active_from = "Appointment start date is required.";
  if (activeFrom && activeTo && activeTo < activeFrom)
    errors.active_to = "End date must be on or after the start date.";

  if (photo && photo.size > 0) {
    if (!ALLOWED_PHOTO_MIME.includes(photo.type) || photo.size > MAX_UPLOAD_BYTES)
      errors.photo = "Use JPG, PNG, or WebP up to 2 MB.";
  }

  if (cert && cert.size > 0) {
    if (!ALLOWED_DOC_MIME.includes(cert.type) || cert.size > MAX_UPLOAD_BYTES)
      errors.certificate = "Use PDF, JPG, or PNG up to 2 MB.";
  }

  if (!consent) errors.consent = "Pharmacist consent is required before submitting.";

  return errors;
}
