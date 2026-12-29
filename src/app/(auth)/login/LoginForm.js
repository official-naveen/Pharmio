// Client login form matching the users table (mobile UNIQUE + password_hash).
// Frontend-only: validates inputs and shows preview role routes.
"use client";

import { useState } from "react";
import Link from "next/link";
import { MOBILE_REGEX } from "@/lib/schema";
import styles from "../auth.module.css";

export default function LoginForm() {
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(null);

  function onSubmit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const mobile = String(data.get("mobile") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const found = {};

    if (!MOBILE_REGEX.test(mobile)) {
      found.mobile = "Enter your registered 10-digit mobile number.";
    }
    if (!password) {
      found.password = "Password is required.";
    }

    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // Backend auth will verify users.mobile + users.password_hash and read role (owner/staff/admin)
    setSubmitted({ mobile });
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <div className={styles.field}>
        <label htmlFor="mobile">Mobile number</label>
        <input
          id="mobile"
          name="mobile"
          type="tel"
          autoComplete="tel"
          placeholder="9876543210"
          aria-invalid={!!errors.mobile}
          aria-describedby="mobile-note"
        />
        <small id="mobile-note" className={errors.mobile ? styles.error : styles.hint}>
          {errors.mobile || "Private login from users.mobile — supports owner, staff, and admin."}
        </small>
      </div>

      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor="password">Password</label>
          <Link href="/forgot-password" className={styles.inlineLink}>
            Forgot password?
          </Link>
        </div>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          aria-invalid={!!errors.password}
          aria-describedby="password-note"
        />
        {errors.password && (
          <small id="password-note" className={styles.error}>
            {errors.password}
          </small>
        )}
      </div>

      <button type="submit" className={styles.submit}>
        Log in
      </button>

      {submitted && (
        <div className={styles.notice} role="status">
          Demo mode: validated mobile <strong>{submitted.mobile}</strong>. No
          request was sent yet.
          <div className={styles.quickLinks}>
            <Link href="/dashboard">Open Dashboard</Link>
            <Link href="/admin">Open Admin</Link>
          </div>
        </div>
      )}
    </form>
  );
}
