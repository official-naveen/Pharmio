// Multi-step pharmacy registration form aligned to the PostgreSQL schema.
// Frontend-only: validates against every DB CHECK constraint and displays the
// structured payload ready to send to the backend once built.
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ACCOUNT_FIELDS,
  LICENCE_OPTIONS,
  PHARMACIST_FIELDS,
  SHOP_FIELDS,
  STEP_TITLES,
  validateAccount,
  validateLicences,
  validatePharmacist,
  validateShop,
} from "./fields";
import styles from "./signup.module.css";

const makeLicenceRow = (key, form_type = "20") => ({
  key,
  form_type,
  licence_no: "",
  valid_until: "",
  file: null,
});

export default function SignupForm() {
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [subdomainPreview, setSubdomainPreview] = useState("");
  const [licenceRows, setLicenceRows] = useState([makeLicenceRow(1, "20")]);
  const [nextKey, setNextKey] = useState(2);
  const [payload, setPayload] = useState(null);
  const isLast = step === STEP_TITLES.length - 1;

  function updateLicenceRow(key, field, value) {
    setLicenceRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  }

  function addLicenceRow() {
    // Default new row to the next unused common licence form type
    const used = new Set(licenceRows.map((r) => r.form_type));
    const suggested =
      LICENCE_OPTIONS.find((o) => !used.has(o.value))?.value ?? "21";
    setLicenceRows((prev) => [...prev, makeLicenceRow(nextKey, suggested)]);
    setNextKey((k) => k + 1);
  }

  function removeLicenceRow(key) {
    setLicenceRows((prev) => prev.filter((row) => row.key !== key));
  }

  function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);

    let found = {};
    if (step === 0) found = validateAccount(data);
    else if (step === 1) found = validateShop(data);
    else if (step === 2) found = validateLicences(licenceRows);
    else if (step === 3) found = validatePharmacist(data);

    setErrors(found);
    const firstError = Object.keys(found)[0];
    if (firstError) {
      form.elements[firstError]?.focus?.();
      return;
    }

    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }

    // Build schema-shaped payload (password omitted from display preview)
    const now = new Date().toISOString();
    const photoFile = data.get("photo");
    const certFile = data.get("certificate");

    setPayload({
      user: {
        role: "owner",
        mobile: String(data.get("mobile") ?? "").trim(),
        password_hash: "[hashed on server]",
      },
      shop: {
        subdomain: String(data.get("subdomain") ?? "").trim().toLowerCase(),
        type: String(data.get("type") ?? "").trim(),
        name: String(data.get("name") ?? "").trim(),
        licence_holder: String(data.get("licence_holder") ?? "").trim(),
        address: String(data.get("address") ?? "").trim(),
        district: String(data.get("district") ?? "").trim(),
        pincode: String(data.get("pincode") ?? "").trim(),
        phone: String(data.get("phone") ?? "").trim(),
        email: String(data.get("email") ?? "").trim() || null,
        opening_hours: String(data.get("opening_hours") ?? "").trim() || null,
        gstin: String(data.get("gstin") ?? "").trim().toUpperCase() || null,
        status: "pending",
        weekly_confirmed_at: null,
      },
      licences: licenceRows.map((row) => ({
        form_type: row.form_type,
        licence_no: row.licence_no.trim(),
        valid_until: row.valid_until || null,
        file_key: row.file?.name ? `[private upload: ${row.file.name}]` : null,
      })),
      pharmacist: {
        name: String(data.get("pharmacist_name") ?? "").trim(),
        registration_no: String(data.get("registration_no") ?? "").trim(),
        reg_valid_until: String(data.get("reg_valid_until") ?? "").trim() || null,
        photo_key: photoFile?.size ? `[upload: ${photoFile.name}]` : null,
        certificate_key: certFile?.size
          ? `[private upload: ${certFile.name}]`
          : null,
        consent_at: now,
        active_from: String(data.get("active_from") ?? "").trim(),
        active_to: String(data.get("active_to") ?? "").trim() || null,
      },
    });
  }

  if (payload) {
    return (
      <div className={styles.done} role="status">
        <span className={styles.doneBadge}>Preview ready</span>
        <h2>Registration form validated</h2>
        <p className={styles.doneCopy}>
          Backend submission is not connected yet, so nothing was saved. When
          connected, creating the <code>owner</code> row triggers{" "}
          <code>users_owner</code> to notify admins (<code>type = &apos;registration&apos;</code>)
          and your server role can create the matching <code>qr_codes</code> row
          for <code>https://{payload.shop.subdomain}.pharmio.in</code>. Once the
          shop goes live, confirm stock weekly via <code>confirm_weekly_stock()</code>{" "}
          so items appear in <code>public_stock</code>.
        </p>
        <pre className={styles.payloadBox}>
          {JSON.stringify(payload, null, 2)}
        </pre>
        <div className={styles.doneActions}>
          <button
            type="button"
            className={styles.back}
            onClick={() => {
              setPayload(null);
              setStep(0);
            }}
          >
            Edit again
          </button>
          <Link href="/dashboard" className={styles.next}>
            Preview dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {/* Clickable step rail (allows jumping back to already-visited steps) */}
      <ol className={styles.stepper} aria-label="Registration steps">
        {STEP_TITLES.map((title, i) => (
          <li key={title}>
            <button
              type="button"
              disabled={i > step}
              aria-current={i === step ? "step" : undefined}
              className={`${styles.stepBtn} ${
                i === step ? styles.stepActive : ""
              } ${i < step ? styles.stepDone : ""}`}
              onClick={() => {
                if (i < step) setStep(i);
              }}
            >
              <span className={styles.stepNum}>{i + 1}</span>
              <span className={styles.stepLabel}>{title}</span>
            </button>
          </li>
        ))}
      </ol>

      <p className={styles.progress}>
        Step {step + 1} of {STEP_TITLES.length} — {STEP_TITLES[step]}
      </p>
      <progress className={styles.bar} value={step + 1} max={STEP_TITLES.length} />

      {/* Step 0: users */}
      <fieldset hidden={step !== 0} className={styles.grid}>
        <legend>Account login</legend>
        <p className={styles.tableNote}>
          Maps to <code>users</code> (<code>role: &apos;owner&apos;</code>).
        </p>
        {ACCOUNT_FIELDS.map((d) => (
          <Field key={d.name} d={d} error={errors[d.name]} />
        ))}
      </fieldset>

      {/* Step 1: shops */}
      <fieldset hidden={step !== 1} className={styles.grid}>
        <legend>Shop profile</legend>
        <p className={styles.tableNote}>
          Maps to <code>shops</code> (<code>status</code> starts as{" "}
          <code>&apos;pending&apos;</code> until admin verification).
        </p>
        {SHOP_FIELDS.map((d) => (
          <Field
            key={d.name}
            d={d}
            error={errors[d.name]}
            extraPreview={
              d.name === "subdomain" && subdomainPreview
                ? `Public URL: https://${subdomainPreview}.pharmio.in`
                : null
            }
            onValueChange={
              d.name === "subdomain"
                ? (val) => setSubdomainPreview(val.toLowerCase())
                : undefined
            }
          />
        ))}
      </fieldset>

      {/* Step 2: licences[] (supports multiple rows per shop) */}
      <fieldset hidden={step !== 2} className={styles.stack}>
        <legend>Drug licences</legend>
        <p className={styles.tableNote}>
          Maps to <code>licences</code> (one row per form — e.g. Form 20, 21,
          20B, 21B). Unique per <code>(form_type, licence_no)</code>.
        </p>

        {licenceRows.map((row, idx) => {
          const prefix = `lic_${row.key}_`;
          return (
            <div key={row.key} className={styles.licenceCard}>
              <div className={styles.licenceHead}>
                <strong>Licence #{idx + 1}</strong>
                {licenceRows.length > 1 && (
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => removeLicenceRow(row.key)}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className={styles.grid}>
                <div className={styles.field}>
                  <label htmlFor={`${prefix}form_type`}>Form type *</label>
                  <select
                    id={`${prefix}form_type`}
                    name={`${prefix}form_type`}
                    value={row.form_type}
                    aria-invalid={!!errors[`${prefix}form_type`]}
                    onChange={(e) =>
                      updateLicenceRow(row.key, "form_type", e.target.value)
                    }
                  >
                    {LICENCE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {errors[`${prefix}form_type`] && (
                    <small className={styles.error}>
                      {errors[`${prefix}form_type`]}
                    </small>
                  )}
                </div>

                <div className={styles.field}>
                  <label htmlFor={`${prefix}licence_no`}>Licence number *</label>
                  <input
                    id={`${prefix}licence_no`}
                    name={`${prefix}licence_no`}
                    type="text"
                    value={row.licence_no}
                    placeholder="e.g. MH-PZ4-102938"
                    aria-invalid={!!errors[`${prefix}licence_no`]}
                    onChange={(e) =>
                      updateLicenceRow(row.key, "licence_no", e.target.value)
                    }
                  />
                  {errors[`${prefix}licence_no`] && (
                    <small className={styles.error}>
                      {errors[`${prefix}licence_no`]}
                    </small>
                  )}
                </div>

                <div className={styles.field}>
                  <label htmlFor={`${prefix}valid_until`}>
                    Valid until (optional)
                  </label>
                  <input
                    id={`${prefix}valid_until`}
                    name={`${prefix}valid_until`}
                    type="date"
                    value={row.valid_until}
                    aria-invalid={!!errors[`${prefix}valid_until`]}
                    onChange={(e) =>
                      updateLicenceRow(row.key, "valid_until", e.target.value)
                    }
                  />
                  <small
                    className={
                      errors[`${prefix}valid_until`] ? styles.error : styles.hint
                    }
                  >
                    {errors[`${prefix}valid_until`] ||
                      "Retention or expiry date."}
                  </small>
                </div>

                <div className={styles.field}>
                  <label htmlFor={`${prefix}file`}>
                    Licence copy (optional)
                  </label>
                  <input
                    id={`${prefix}file`}
                    name={`${prefix}file`}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    aria-invalid={!!errors[`${prefix}file`]}
                    onChange={(e) =>
                      updateLicenceRow(
                        row.key,
                        "file",
                        e.target.files?.[0] ?? null
                      )
                    }
                  />
                  <small
                    className={
                      errors[`${prefix}file`] ? styles.error : styles.hint
                    }
                  >
                    {errors[`${prefix}file`] ||
                      "PDF, JPG, or PNG up to 2 MB (private storage)."}
                  </small>
                </div>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          className={styles.addBtn}
          onClick={addLicenceRow}
        >
          + Add another licence
        </button>
      </fieldset>

      {/* Step 3: pharmacists */}
      <fieldset hidden={step !== 3} className={styles.grid}>
        <legend>Registered pharmacist &amp; consent</legend>
        <p className={styles.tableNote}>
          Maps to <code>pharmacists</code> (<code>active_to</code> left blank
          means currently appointed).
        </p>
        {PHARMACIST_FIELDS.map((d) => (
          <Field key={d.name} d={d} error={errors[d.name]} />
        ))}
      </fieldset>

      <div className={styles.actions}>
        {step > 0 && (
          <button
            type="button"
            className={styles.back}
            onClick={() => {
              setErrors({});
              setStep((s) => s - 1);
            }}
          >
            Back
          </button>
        )}
        <button type="submit" className={styles.next}>
          {isLast ? "Submit for verification" : "Continue"}
        </button>
      </div>
    </form>
  );
}

function Field({ d, error, extraPreview, onValueChange }) {
  const noteId = `${d.name}-note`;
  const commonProps = {
    id: d.name,
    name: d.name,
    "aria-invalid": !!error,
    "aria-describedby": noteId,
  };

  if (d.type === "checkbox") {
    return (
      <div className={styles.wide}>
        <label className={styles.check}>
          <input type="checkbox" {...commonProps} />
          <span>{d.label}</span>
        </label>
        {(error || d.hint) && (
          <small id={noteId} className={error ? styles.error : styles.hint}>
            {error || d.hint}
          </small>
        )}
      </div>
    );
  }

  return (
    <div className={`${styles.field} ${d.wide ? styles.wide : ""}`}>
      <label htmlFor={d.name}>
        {d.label}
        {d.required ? " *" : " (optional)"}
      </label>

      {d.options ? (
        <select {...commonProps} defaultValue="">
          <option value="" disabled>
            Select an option
          </option>
          {d.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...commonProps}
          type={d.type}
          placeholder={d.placeholder}
          maxLength={d.maxLength}
          accept={d.accept}
          onInput={(e) => {
            if (d.upper) e.target.value = e.target.value.toUpperCase();
            if (d.lower)
              e.target.value = e.target.value
                .toLowerCase()
                .replace(/[^a-z0-9-]/g, "");
            if (onValueChange) onValueChange(e.target.value);
          }}
        />
      )}

      {extraPreview && !error && (
        <small className={styles.preview}>{extraPreview}</small>
      )}
      {(error || d.hint) && (
        <small id={noteId} className={error ? styles.error : styles.hint}>
          {error || d.hint}
        </small>
      )}
    </div>
  );
}
