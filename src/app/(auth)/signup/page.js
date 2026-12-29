// Pharmacy registration route aligned to users, shops, licences, and pharmacists tables
import Link from "next/link";
import SignupForm from "./SignupForm";
import styles from "./signup.module.css";

export const metadata = { title: "Register your pharmacy" };

export default function SignupPage() {
  return (
    <main className={styles.page}>
      <aside className={styles.aside}>
        <span className={styles.kicker}>Onboarding</span>
        <h1>Register your pharmacy</h1>
        <p>Keep these ready before you start:</p>
        <ul>
          <li>A 10-digit mobile number for your private owner login</li>
          <li>Shop name, licence holder name, district, and 6-digit pincode</li>
          <li>Drug licence details (Form 20, 21, 20B, or 21B)</li>
          <li>Appointed pharmacist registration details and consent</li>
          <li>GSTIN (optional if your shop is not GST registered)</li>
        </ul>

        <div className={styles.asideNote}>
          <strong>Privacy by design</strong>
          <p>
            Your login mobile, licence PDFs, and pharmacist certificates are
            stored privately and never displayed on your public shop page.
          </p>
        </div>

        <p className={styles.asideLink}>
          Already registered? <Link href="/login">Log in</Link>
        </p>
      </aside>

      <section className={styles.card}>
        <SignupForm />
      </section>
    </main>
  );
}
