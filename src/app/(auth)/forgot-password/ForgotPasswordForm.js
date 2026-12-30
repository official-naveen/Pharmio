// Password reset request form posting to POST /api/auth/forgot-password.
"use client";

import { useState } from "react";
import { MOBILE_REGEX } from "@/lib/schema";
import styles from "../auth.module.css";

export default function ForgotPasswordForm() {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const mobile = String(data.get("mobile") ?? "").trim();

    if (!MOBILE_REGEX.test(mobile)) {
      setError("Enter a valid 10-digit registered mobile number.");
      setMessage("");
      return;
    }

    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to process request.");
        return;
      }
      setMessage(json.message);
    } catch {
      setError("Network error while sending request.");
    } finally {
      setLoading(false);
    }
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
          {error || "Enter the mobile number linked to your account."}
        </small>
      </div>

      <button type="submit" className={styles.submit} disabled={loading}>
        {loading ? "Sending..." : "Request password reset"}
      </button>

      {message && (
        <div className={styles.notice} role="status">
          {message}
        </div>
      )}
    </form>
  );
}
