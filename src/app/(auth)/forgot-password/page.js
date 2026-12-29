// Forgot password route using users.mobile (users table stores mobile, not email)
import Link from "next/link";
import ForgotPasswordForm from "./ForgotPasswordForm";
import styles from "../auth.module.css";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.header}>
          <span className={styles.kicker}>Password reset</span>
          <h1>Forgot your password?</h1>
          <p>
            Enter the 10-digit mobile number linked to your owner, staff, or
            admin account.
          </p>
        </div>

        <ForgotPasswordForm />

        <p className={styles.footerNote}>
          Remembered it? <Link href="/login">Back to log in</Link>
        </p>
      </section>
    </main>
  );
}
