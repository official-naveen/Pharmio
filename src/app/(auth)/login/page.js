// Login route backed by users.mobile and users.password_hash
import { Suspense } from "react";
import Link from "next/link";
import LoginForm from "./LoginForm";
import styles from "../auth.module.css";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.header}>
          <span className={styles.kicker}>Account access</span>
          <h1>Log in to Pharmio</h1>
          <p>Sign in with your registered mobile number and password.</p>
        </div>

        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>

        <p className={styles.footerNote}>
          New pharmacy? <Link href="/signup">Register your shop</Link>
        </p>
      </section>
    </main>
  );
}
