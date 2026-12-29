// Server Component footer — grouped links for buyers, pharmacies, and accounts
import Image from "next/image";
import Link from "next/link";
import styles from "./Footer.module.css";

// Footer navigation columns mapped to existing app routes and home sections
const buyerLinks = [
  { href: "/search", label: "Search medicines" },
  { href: "/#popular", label: "Popular categories" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Why Pharmio" },
];

const shopLinks = [
  { href: "/signup", label: "Register your shop" },
  { href: "/dashboard", label: "Shop dashboard" },
  { href: "/#for-shops", label: "Counter QR pages" },
  { href: "/notifications", label: "Notifications" },
];

const accountLinks = [
  { href: "/login", label: "Log in" },
  { href: "/forgot-password", label: "Forgot password" },
];

export default function Footer() {
  return (
    <footer className={styles.footer}>
      {/* Top gradient accent rule echoing the teal + coral brand palette */}
      <div className={styles.accentBar} aria-hidden="true" />
      <div className={styles.inner}>
        <div className={styles.top}>
          {/* Brand column: logo mark sits in a white tile so it stays legible on dark teal */}
          <div className={styles.brandCol}>
            <Link href="/" className={styles.brand}>
              <span className={styles.logoTile}>
                <Image
                  src="/images/pharmio-mark.png"
                  alt=""
                  width={34}
                  height={34}
                  className={styles.logoMark}
                />
              </span>
              <span className={styles.wordmark}>Pharmio</span>
            </Link>
            <p className={styles.tagline}>
              Search medicines, compare unit prices, and check live stock across
              neighborhood pharmacies before you step out.
            </p>
            <div className={styles.pill}>
              <span className={styles.pillDot} aria-hidden="true" />
              Built for local pharmacies
            </div>
          </div>

          <div className={styles.columns}>
            <div className={styles.col}>
              <h2 className={styles.colTitle}>For buyers</h2>
              <ul className={styles.linkList}>
                {buyerLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={styles.link}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.col}>
              <h2 className={styles.colTitle}>For pharmacies</h2>
              <ul className={styles.linkList}>
                {shopLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={styles.link}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.col}>
              <h2 className={styles.colTitle}>Account</h2>
              <ul className={styles.linkList}>
                {accountLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={styles.link}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className={styles.bottom}>
          <p className={styles.copy}>© 2026 Pharmio. All rights reserved.</p>
          <p className={styles.disclaimer}>
            Prices and stock are updated by each shop. Please confirm
            availability before you visit.
          </p>
        </div>
      </div>
    </footer>
  );
}
