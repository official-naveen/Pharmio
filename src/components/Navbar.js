// Client component for scroll-aware elevation, active route state, auth session, and notifications bell
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import styles from "./Navbar.module.css";

const navLinks = [
  { href: "/search", label: "Find medicines" },
  { href: "/#popular", label: "Popular" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#for-shops", label: "For shops" },
];

function DesktopLinksList({ activePath = "" }) {
  return (
    <div className={styles.desktopLinks}>
      {navLinks.map((item) => {
        const isActive = item.href === "/search" && activePath === "/search";
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`${styles.navLink} ${isActive ? styles.active : ""}`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

function DesktopLinksWithActive() {
  const pathname = usePathname();
  return <DesktopLinksList activePath={pathname} />;
}

export default function Navbar() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [session, setSession] = useState({ user: null, unreadCount: 0 });

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setSession({
        user: json.user ?? null,
        unreadCount: json.unreadCount ?? 0,
      });
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(refreshAuth, 0);
    window.addEventListener("pharmio:auth-changed", refreshAuth);
    window.addEventListener("pharmio:notifications-changed", refreshAuth);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pharmio:auth-changed", refreshAuth);
      window.removeEventListener("pharmio:notifications-changed", refreshAuth);
    };
  }, [refreshAuth]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession({ user: null, unreadCount: 0 });
    closeMenu();
    router.push("/");
    router.refresh();
  }

  const { user, unreadCount } = session;
  const workspaceHref = user?.role === "admin" ? "/admin" : "/dashboard";
  const workspaceLabel = user?.role === "admin" ? "Admin console" : "Dashboard";

  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ""}`}>
      <nav className={styles.nav} aria-label="Main navigation">
        <Link href="/" className={styles.brand} onClick={closeMenu}>
          <Image
            src="/images/pharmio-mark.png"
            alt=""
            width={40}
            height={40}
            preload
            className={styles.logoMark}
          />
          <span className={styles.wordmark}>Pharmio</span>
        </Link>

        <Suspense fallback={<DesktopLinksList />}>
          <DesktopLinksWithActive />
        </Suspense>

        {/* Desktop actions */}
        <div className={styles.desktopActions}>
          {user && (
            <Link
              href="/notifications"
              className={styles.bellLink}
              aria-label={`Notifications (${unreadCount} unread)`}
              title="Notifications"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unreadCount > 0 && (
                <span className={styles.bellBadge}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
          )}

          {user ? (
            <>
              <Link href={workspaceHref} className={styles.cta}>
                {workspaceLabel}
              </Link>
              <button
                type="button"
                className={styles.logoutBtn}
                onClick={handleLogout}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={styles.loginLink}>
                Log in
              </Link>
              <Link href="/signup" className={styles.cta}>
                Register shop
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m13 6 6 6-6 6" />
                </svg>
              </Link>
            </>
          )}
        </div>

        {/* Mobile controls */}
        <div className={styles.mobileControls}>
          {user && (
            <Link
              href="/notifications"
              className={styles.bellLink}
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unreadCount > 0 && (
                <span className={styles.bellBadge}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
          )}
          <button
            type="button"
            className={styles.menuButton}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
          >
            {menuOpen ? (
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            ) : (
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div id="mobile-nav-drawer" className={styles.mobileDrawer}>
          <div className={styles.mobileLinks}>
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={styles.mobileLink}
                onClick={closeMenu}
              >
                {item.label}
              </Link>
            ))}
            {user && (
              <Link
                href="/notifications"
                className={styles.mobileLink}
                onClick={closeMenu}
              >
                Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}
              </Link>
            )}
          </div>
          <div className={styles.mobileActions}>
            {user ? (
              <>
                <Link href={workspaceHref} className={styles.mobileCta} onClick={closeMenu}>
                  {workspaceLabel}
                </Link>
                <button
                  type="button"
                  className={styles.mobileLogin}
                  onClick={handleLogout}
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className={styles.mobileLogin} onClick={closeMenu}>
                  Log in
                </Link>
                <Link href="/signup" className={styles.mobileCta} onClick={closeMenu}>
                  Register shop
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
