// Client login form posting to POST /api/auth/login.
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MOBILE_REGEX } from "@/lib/schema";
import styles from "../auth.module.css";

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlError = searchParams.get("error") || "";
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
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
    setServerError("");
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error || "Login failed.");
        return;
      }

      window.dispatchEvent(new Event("pharmio:auth-changed"));
      router.push(json.user?.role === "admin" ? "/admin" : "/dashboard");
      router.refresh();
    } catch {
      setServerError("Network error while logging in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      className={styles.form}
      action="/api/auth/login"
      method="post"
      onSubmit={onSubmit}
      noValidate
    >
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
          {errors.mobile || "Registered mobile number for your owner, staff, or admin account."}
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

      {(serverError || urlError) && (
        <small className={styles.error}>{serverError || urlError}</small>
      )}

      <button type="submit" className={styles.submit} disabled={loading}>
        {loading ? "Signing in..." : "Log in"}
      </button>
    </form>
  );
}
