import { Manrope } from "next/font/google";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import "./globals.css";
import styles from "./layout.module.css";

// Load Manrope once at the root so all pages share the font variable without duplicate requests
const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

// Default SEO metadata; child routes inherit the "%s | Pharmio" title template
export const metadata = {
  title: {
    default: "Pharmio — Find medicines near you",
    template: "%s | Pharmio",
  },
  description:
    "Search any medicine, compare unit prices across nearby pharmacies, and check stock availability before you go.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={manrope.variable}>
      {/* suppressHydrationWarning prevents false hydration errors from browser extensions
          (e.g. Grammarly adding data-gr-ext-installed / data-new-gr-c-s-check-loaded to <body>).
          It only applies to <body> attributes and does not hide mismatches inside children. */}
      <body className={styles.body} suppressHydrationWarning>
        <Navbar />
        <div className={styles.content}>{children}</div>
        <Footer />
      </body>
    </html>
  );
}
