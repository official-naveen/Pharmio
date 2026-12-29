// Home landing page (Server Component) — search entry, example comparison, categories, and shop CTA
import Image from "next/image";
import Link from "next/link";
import styles from "./page.module.css";

// Quick-search chips shown beneath the hero search bar (update to match catalog records)
const commonSearches = [
  "Paracetamol",
  "Cetirizine",
  "Azithromycin",
  "Pantoprazole",
];

// Example preview data only — clearly labeled in the UI
const sampleShops = [
  {
    initial: "A",
    shop: "Shop A",
    distance: "0.4 km away",
    stock: "In stock",
    stockTone: "inStock",
    price: "₹1.80",
    lowest: true,
  },
  {
    initial: "B",
    shop: "Shop B",
    distance: "0.9 km away",
    stock: "In stock",
    stockTone: "inStock",
    price: "₹2.10",
    lowest: false,
  },
  {
    initial: "C",
    shop: "Shop C",
    distance: "1.4 km away",
    stock: "Low stock",
    stockTone: "lowStock",
    price: "₹2.45",
    lowest: false,
  },
];

// Popular medicine category cards linking directly to pre-filled search results
const popularCategories = [
  {
    title: "Fever & Pain",
    query: "Paracetamol",
    example: "Paracetamol, Ibuprofen",
    tone: "coral",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" />
      </svg>
    ),
  },
  {
    title: "Allergy Relief",
    query: "Cetirizine",
    example: "Cetirizine, Levocetirizine",
    tone: "teal",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
      </svg>
    ),
  },
  {
    title: "Acidity & Digestion",
    query: "Pantoprazole",
    example: "Pantoprazole, Omeprazole",
    tone: "emerald",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
        <path d="m8.5 8.5 7 7" />
      </svg>
    ),
  },
  {
    title: "Antibiotics",
    query: "Azithromycin",
    example: "Azithromycin, Amoxicillin",
    tone: "teal",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
  {
    title: "Cold & Cough",
    query: "Cough syrup",
    example: "Syrups, lozenges, drops",
    tone: "coral",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" />
        <path d="M9.6 4.6A2 2 0 1 1 11 8H2" />
        <path d="M12.6 19.4A2 2 0 1 0 14 16H2" />
      </svg>
    ),
  },
  {
    title: "Daily Vitamins",
    query: "Vitamin",
    example: "Vitamin D3, B12, Zinc",
    tone: "emerald",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
      </svg>
    ),
  },
];

// Three-step buyer workflow displayed in the "How it works" band
const steps = [
  {
    number: "01",
    title: "Search a medicine",
    text: "Type the name or salt exactly as it appears on your prescription or blister strip.",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
    ),
  },
  {
    number: "02",
    title: "Compare nearby shops",
    text: "View unit prices and stock status side by side so you know where to go first.",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 3v18h18" />
        <path d="M7 16v-5" />
        <path d="M12 16V8" />
        <path d="M17 16v-3" />
      </svg>
    ),
  },
  {
    number: "03",
    title: "Visit and pick up",
    text: "Head straight to the right pharmacy counter—no wasted trips across multiple stores.",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
];

// Platform value cards covering both buyer and pharmacy-owner benefits
const features = [
  {
    tag: "For buyers",
    title: "Transparent unit pricing",
    text: "Compare prices per tablet or unit across shops, making it easy to spot fair value before you step out.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2v20" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },
  {
    tag: "For buyers",
    title: "Real-time stock clarity",
    text: "Skip calling around town. Check whether a medicine is listed as available right from your phone.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <path d="m9 11 3 3L22 4" />
      </svg>
    ),
  },
  {
    tag: "For pharmacies",
    title: "Your own shop subdomain",
    text: "Every approved pharmacy gets a clean, public storefront page to showcase available inventory.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 9l2.45-4.9A2 2 0 0 1 7.24 3h9.52a2 2 0 0 1 1.8 1.1L21 9" />
        <path d="M3 9h18v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9Z" />
        <path d="M5 13v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />
      </svg>
    ),
  },
  {
    tag: "For pharmacies",
    title: "Counter QR code & licence tracking",
    text: "Manage stock quantities, MRP and sale prices, drug licences, and pharmacist validity from one dashboard with a counter QR page.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <path d="M14 14h3v3h-3z" />
        <path d="M20 14v3" />
        <path d="M14 20h7" />
      </svg>
    ),
  },
];

// Bullet highlights inside the pharmacy owner signup callout
const ownerPerks = [
  "Unique public shop page on its own subdomain",
  "Printable counter QR code for walk-in customers",
  "Simple stock quantity, MRP, and sale price dashboard",
];

export default function HomePage() {
  return (
    <main className={styles.page}>
      {/* Hero */}
      <section className={styles.hero}>
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <div className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              Neighborhood pharmacy stock &amp; prices
            </div>

            <h1 className={styles.title}>
              Know who has your medicine{" "}
              <span className={styles.titleAccent}>before you go</span>
            </h1>

            <p className={styles.intro}>
              Search any medicine, compare unit prices side by side, and check
              stock availability at trusted pharmacies near you.
            </p>

            <form action="/search" className={styles.searchForm} role="search">
              <div className={styles.searchInputWrap}>
                <svg
                  className={styles.searchIcon}
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  name="q"
                  type="search"
                  required
                  aria-label="Search for a medicine"
                  placeholder="Search Paracetamol, Cetirizine, Azithromycin..."
                  className={styles.searchInput}
                />
              </div>
              <button type="submit" className={styles.searchButton}>
                Search
              </button>
            </form>

            <div className={styles.chipsRow}>
              <span className={styles.chipsLabel}>Popular:</span>
              <div className={styles.chips}>
                {commonSearches.map((name) => (
                  <Link
                    key={name}
                    href={`/search?q=${encodeURIComponent(name)}`}
                    className={styles.chip}
                  >
                    {name}
                  </Link>
                ))}
              </div>
            </div>

            <div className={styles.trustRow}>
              <span className={styles.trustItem}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12 5 5L20 7" />
                </svg>
                No account needed to search
              </span>
              <span className={styles.trustItem}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12 5 5L20 7" />
                </svg>
                Direct shop pricing
              </span>
            </div>
          </div>

          {/* Preview Comparison Card */}
          <div className={styles.previewWrap}>
            <div className={styles.previewCard}>
              <div className={styles.cardHeader}>
                <div>
                  <p className={styles.cardTitle}>Paracetamol 500 mg</p>
                  <p className={styles.cardSub}>
                    Price per tablet · Nearby comparison
                  </p>
                </div>
                <span className={styles.previewTag}>Example</span>
              </div>

              <div className={styles.shopList}>
                {sampleShops.map((item) => (
                  <div
                    key={item.shop}
                    className={`${styles.shopRow} ${
                      item.lowest ? styles.shopRowBest : ""
                    }`}
                  >
                    <div className={styles.shopInfo}>
                      <span
                        className={`${styles.shopAvatar} ${
                          item.lowest ? styles.shopAvatarBest : ""
                        }`}
                        aria-hidden="true"
                      >
                        {item.initial}
                      </span>
                      <div>
                        <div className={styles.shopNameLine}>
                          <strong className={styles.shopName}>
                            {item.shop}
                          </strong>
                          {item.lowest && (
                            <span className={styles.lowestBadge}>
                              Lowest price
                            </span>
                          )}
                        </div>
                        <div className={styles.shopMeta}>
                          <span>{item.distance}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              item.stockTone === "inStock"
                                ? styles.inStock
                                : styles.lowStock
                            }
                          >
                            {item.stock}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className={styles.priceCol}>
                      <strong className={styles.price}>{item.price}</strong>
                      <span className={styles.perUnit}>/ tab</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.cardFooter}>
                <span>Sample savings: up to 27% lower at Shop A</span>
                <span className={styles.cardFooterNote}>Demo data</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Value strip */}
      <section className={styles.valueStrip} aria-label="Platform highlights">
        <div className={styles.valueInner}>
          <div className={styles.valueItem}>
            <span className={styles.valueIcon} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </span>
            <div>
              <strong>Search in seconds</strong>
              <span>Find tablets, syrups, or salts by name</span>
            </div>
          </div>
          <div className={styles.valueItem}>
            <span className={styles.valueIcon} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </span>
            <div>
              <strong>Shop-verified stock</strong>
              <span>Inventory updated directly by pharmacies</span>
            </div>
          </div>
          <div className={styles.valueItem}>
            <span className={styles.valueIcon} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 14h7v7h-7z" />
              </svg>
            </span>
            <div>
              <strong>QR-ready storefronts</strong>
              <span>Scan at the counter to browse live stock</span>
            </div>
          </div>
        </div>
      </section>

      {/* Popular categories */}
      <section id="popular" className={styles.section}>
        <div className={styles.sectionHeader}>
          <div>
            <p className={styles.sectionKicker}>Quick browse</p>
            <h2 className={styles.sectionTitle}>Common medicines &amp; needs</h2>
          </div>
          <Link href="/search" className={styles.sectionLink}>
            Browse all
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </Link>
        </div>

        <div className={styles.categoryGrid}>
          {popularCategories.map((cat) => (
            <Link
              key={cat.title}
              href={`/search?q=${encodeURIComponent(cat.query)}`}
              className={styles.categoryCard}
            >
              <span
                className={`${styles.categoryIcon} ${styles[`tone_${cat.tone}`]}`}
              >
                {cat.icon}
              </span>
              <div className={styles.categoryBody}>
                <h3>{cat.title}</h3>
                <p>{cat.example}</p>
              </div>
              <svg
                className={styles.categoryArrow}
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </Link>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className={styles.sectionBand}>
        <div className={styles.sectionInner}>
          <div className={styles.centerHeader}>
            <p className={styles.sectionKicker}>How it works</p>
            <h2 className={styles.sectionTitle}>
              From search to counter in three steps
            </h2>
            <p className={styles.sectionSub}>
              Skip calling multiple pharmacies. Compare what is in stock and
              what it costs in one quick search.
            </p>
          </div>

          <ol className={styles.stepsGrid}>
            {steps.map((step) => (
              <li key={step.number} className={styles.stepCard}>
                <div className={styles.stepTop}>
                  <span className={styles.stepIcon}>{step.icon}</span>
                  <span className={styles.stepNumber}>{step.number}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section id="features" className={styles.section}>
        <div className={styles.centerHeader}>
          <p className={styles.sectionKicker}>Why Pharmio</p>
          <h2 className={styles.sectionTitle}>
            Built for buyers and neighborhood pharmacies
          </h2>
        </div>

        <div className={styles.featuresGrid}>
          {features.map((feat) => (
            <article key={feat.title} className={styles.featureCard}>
              <div className={styles.featureHead}>
                <span className={styles.featureIcon}>{feat.icon}</span>
                <span className={styles.featureTag}>{feat.tag}</span>
              </div>
              <h3>{feat.title}</h3>
              <p>{feat.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Shop owner CTA */}
      <section id="for-shops" className={styles.ownerSection}>
        <div className={styles.ownerCard}>
          <div className={styles.ownerGlow} aria-hidden="true" />
          <div className={styles.ownerCopy}>
            <div className={styles.ownerBrand}>
              <span className={styles.ownerLogoTile}>
                <Image
                  src="/images/pharmio-mark.png"
                  alt=""
                  width={34}
                  height={34}
                  className={styles.ownerLogoImg}
                />
              </span>
              <span className={styles.ownerKicker}>For pharmacy owners</span>
            </div>

            <h2>Bring your pharmacy online in minutes</h2>
            <p>
              Give nearby buyers an easy way to find what you carry—and manage
              stock quantities, prices, licences, and pharmacists without clutter.
            </p>

            <ul className={styles.ownerPerks}>
              {ownerPerks.map((perk) => (
                <li key={perk}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                  <span>{perk}</span>
                </li>
              ))}
            </ul>

            <div className={styles.ownerActions}>
              <Link href="/signup" className={styles.ownerCta}>
                Register your shop
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m13 6 6 6-6 6" />
                </svg>
              </Link>
              <Link href="/login" className={styles.ownerSecondary}>
                Owner login
              </Link>
            </div>
          </div>

          {/* Mini QR storefront mockup */}
          <div className={styles.qrShowcase} aria-hidden="true">
            <div className={styles.qrCard}>
              <div className={styles.qrBar}>
                <span className={styles.qrDot} />
                <span className={styles.qrUrl}>yourshop.pharmio.in</span>
              </div>
              <div className={styles.qrBody}>
                <div className={styles.qrBox}>
                  <svg width="86" height="86" viewBox="0 0 64 64" fill="none">
                    <rect x="4" y="4" width="20" height="20" rx="3" stroke="#026872" strokeWidth="4" />
                    <rect x="10" y="10" width="8" height="8" rx="1" fill="#026872" />
                    <rect x="40" y="4" width="20" height="20" rx="3" stroke="#026872" strokeWidth="4" />
                    <rect x="46" y="10" width="8" height="8" rx="1" fill="#026872" />
                    <rect x="4" y="40" width="20" height="20" rx="3" stroke="#026872" strokeWidth="4" />
                    <rect x="10" y="46" width="8" height="8" rx="1" fill="#026872" />
                    <rect x="30" y="6" width="5" height="5" rx="1" fill="#026872" />
                    <rect x="30" y="16" width="5" height="9" rx="1" fill="#fd6364" />
                    <rect x="6" y="30" width="9" height="5" rx="1" fill="#026872" />
                    <rect x="20" y="30" width="14" height="5" rx="1" fill="#026872" />
                    <rect x="40" y="30" width="7" height="5" rx="1" fill="#fd6364" />
                    <rect x="52" y="30" width="8" height="8" rx="1" fill="#026872" />
                    <rect x="30" y="40" width="8" height="8" rx="1" fill="#026872" />
                    <rect x="44" y="43" width="6" height="6" rx="1" fill="#026872" />
                    <rect x="54" y="44" width="6" height="16" rx="1" fill="#026872" />
                    <rect x="30" y="53" width="18" height="7" rx="1" fill="#026872" />
                  </svg>
                </div>
                <p className={styles.qrCaption}>Scan at the counter</p>
                <span className={styles.qrSub}>
                  View live stock &amp; prices on your phone
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
