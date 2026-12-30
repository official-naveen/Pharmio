// Multi-step pharmacy registration form connected to POST /api/auth/signup.
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [subdomainPreview, setSubdomainPreview] = useState("");
  const [licenceRows, setLicenceRows] = useState([makeLicenceRow(1, "20")]);
  const [nextKey, setNextKey] = useState(2);
  const isLast = step === STEP_TITLES.length - 1;

  function updateLicenceRow(key, field, value) {
    setLicenceRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  }

  function addLicenceRow() {
    const used = new Set(licenceRows.map((r) => r.form_type));
    const suggested =
      LICENCE_OPTIONS.find((o) => !used.has(o.value))?.value ?? "21";
    setLicenceRows((prev) => [...prev, makeLicenceRow(nextKey, suggested)]);
    setNextKey((k) => k + 1);
  }

  function removeLicenceRow(key) {
    setLicenceRows((prev) => prev.filter((row) => row.key !== key));
  }

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);

    let found = {};
    if (step === 0) found = validateAccount(data);
    else if (step === 1) found = validateShop(data);
    else if (step === 2) found = validateLicences(licenceRows);
    else if (step === 3) found = validatePharmacist(data);

    setErrors(found);
    setSubmitError("");
    const firstError = Object.keys(found)[0];
    if (firstError) {
      form.elements[firstError]?.focus?.();
      return;
    }

    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }

    // Attach structured licences metadata + files and submit to /api/auth/signup
    data.set(
      "licences_json",
      JSON.stringify(
        licenceRows.map((row) => ({
          form_type: row.form_type,
          licence_no: row.licence_no.trim(),
          valid_until: row.valid_until || null,
        }))
      )
    );
    licenceRows.forEach((row, idx) => {
      if (row.file && row.file.size > 0) {
        data.set(`licence_file_${idx}`, row.file);
      }
    });

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        body: data,
      });
      const json = await res.json();
      if (!res.ok) {
        setSubmitError(json.error || "Registration failed.");
        return;
      }
      window.dispatchEvent(new Event("pharmio:auth-changed"));
      router.push("/dashboard");
      router.refresh();
    } catch {
      setSubmitError("Network error while submitting registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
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

      <fieldset hidden={step !== 0} className={styles.grid}>
        <legend>Account login</legend>
        {ACCOUNT_FIELDS.map((d) => (
          <Field key={d.name} d={d} error={errors[d.name]} />
        ))}
      </fieldset>

      <fieldset hidden={step !== 1} className={styles.grid}>
        <legend>Shop profile</legend>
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

      <fieldset hidden={step !== 2} className={styles.stack}>
        <legend>Drug licences</legend>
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

      <fieldset hidden={step !== 3} className={styles.grid}>
        <legend>Registered pharmacist &amp; consent</legend>
        {PHARMACIST_FIELDS.map((d) => (
          <Field key={d.name} d={d} error={errors[d.name]} />
        ))}
      </fieldset>

      {submitError && (
        <p className={styles.error} style={{ marginTop: "0.75rem" }}>
          {submitError}
        </p>
      )}

      <div className={styles.actions}>
        {step > 0 && (
          <button
            type="button"
            className={styles.back}
            disabled={submitting}
            onClick={() => {
              setErrors({});
              setStep((s) => s - 1);
            }}
          >
            Back
          </button>
        )}
        <button type="submit" className={styles.next} disabled={submitting}>
          {submitting
            ? "Submitting..."
            : isLast
            ? "Submit for verification"
            : "Continue"}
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
