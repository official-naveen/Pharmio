// Client password-reset form keyed to users.mobile (since users table has no email column)
"use client";

import { useState } from "react";
import { MOBILE_REGEX } from "@/lib/schema";
import styles from "../auth.module.css";

export default function ForgotPasswordForm() {
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");

  function onSubmit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const mobile = String(data.get("mobile") ?? "").trim();

    if (!MOBILE_REGEX.test(mobile)) {
      setError("Enter a valid 10-digit registered mobile number.");
      setSentTo("");
      return;
    }

    setError("");
    // Backend will send an SMS OTP to users.mobile to reset password_hash
    setSentTo(mobile);
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <div className={styles.field}>
        <label htmlFor="reset-mobile">Registered mobile number</label>
        <input
          id="reset-mobile"
          name="mobile"
          type="tel"
          autoComplete="tel"
          placeholder="9876543210"
          aria-invalid={!!error}
          aria-describedby="reset-note"
        />
        <small id="reset-note" className={error ? styles.error : styles.hint}>
          {error || "Accounts are identified by users.mobile, not email."}
        </small>
      </div>

      <button type="submit" className={styles.submit}>
        Send reset code
      </button>

      {sentTo && (
        <div className={styles.notice} role="status">
          Demo mode: if <strong>{sentTo}</strong> exists in <code>users</code>,
          an OTP reset link would be sent here once the backend is connected.
        </div>
      )}
    </form>
  );
}
