// Platform admin console backed by PostgreSQL via /api/admin/*.
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AdminShopsTab from "./AdminShopsTab";
import AdminNotifyTab from "./AdminNotifyTab";
import styles from "../dashboard/workspace.module.css";

export default function AdminClient() {
  const [tab, setTab] = useState("shops");
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState(200);
  const [loadError, setLoadError] = useState("");
  const [state, setState] = useState(null);
  const [banner, setBanner] = useState("");

  const loadAdmin = useCallback(async () => {
    try {
      const res = await fetch("/api/admin", { cache: "no-store" });
      setAuthStatus(res.status);
      const json = await res.json();
      if (!res.ok) {
        setLoadError(json.error || "Unable to load admin console.");
        return;
      }
      setLoadError("");
      setState(json);
    } catch {
      setLoadError("Network error while loading admin console.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(loadAdmin, 0);
    return () => window.clearTimeout(timer);
  }, [loadAdmin]);

  if (loading) {
    return <p className={styles.sub}>Loading admin console…</p>;
  }

  if (authStatus === 401) {
    return (
      <div className={styles.panel}>
        <h2>Admin login required</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Sign in with a platform admin account to approve shops and send notifications.
        </p>
        <Link href="/login" className={styles.primaryBtn}>
          Log in
        </Link>
      </div>
    );
  }

  if (authStatus === 403) {
    return (
      <div className={styles.panel}>
        <h2>Admin access only</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Your account is not a platform admin.
        </p>
        <Link href="/dashboard" className={styles.primaryBtn}>
          Open shop dashboard
        </Link>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className={styles.panel}>
        <p className={styles.error}>{loadError || "Unable to load admin data."}</p>
      </div>
    );
  }

  async function apiCall(url, options, successMessage) {
    const res = await fetch(url, options);
    const json = await res.json();
    if (!res.ok) {
      setBanner(json.error || "Action failed.");
      return { error: json.error || "Action failed." };
    }
    await loadAdmin();
    window.dispatchEvent(new Event("pharmio:notifications-changed"));
    if (successMessage) setBanner(successMessage);
    return json;
  }

  const handleSetShopStatus = (shop, nextStatus) => {
    if (shop.status === nextStatus) return;
    return apiCall(
      `/api/admin/shops/${shop.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      },
      `Updated ${shop.name} status to "${nextStatus}".`
    );
  };

  const handleUpdateShop = (shopId, patch) =>
    apiCall(
      `/api/admin/shops/${shopId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      },
      `Saved updated details for ${patch.name}.`
    );

  const handleToggleLicence = (licence) =>
    apiCall(
      `/api/admin/licences/${licence.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verify: !licence.verified_at }),
      },
      licence.verified_at
        ? `Revoked verification for ${licence.licence_no}.`
        : `Verified licence ${licence.licence_no}.`
    );

  const handleAddLicence = (shopId, fields) =>
    apiCall(
      "/api/admin/licences",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shop_id: shopId, ...fields }),
      },
      `Added and verified Form ${fields.form_type} (${fields.licence_no}).`
    );

  const handleAddPharmacist = (shopId, fields) =>
    apiCall(
      "/api/admin/pharmacists",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shop_id: shopId, ...fields }),
      },
      `Appointed pharmacist ${fields.name}.`
    );

  const handleEndPharmacist = (pharmacistId) =>
    apiCall(
      `/api/admin/pharmacists/${pharmacistId}`,
      { method: "PATCH" },
      "Ended pharmacist appointment."
    );

  const handleGenerateQr = (shop) =>
    apiCall(
      "/api/admin/qr",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shop_id: shop.id }),
      },
      `Issued Counter QR for ${shop.subdomain}.pharmio.in.`
    );

  const handleSendNotification = async (payload) => {
    const res = await apiCall("/api/admin/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.error) {
      setBanner(
        res.sentCount > 0
          ? `Sent "${payload.title}" to ${res.sentCount} recipient(s).`
          : "No new notifications queued (duplicate dedupe_key or no matching users)."
      );
    }
    return res;
  };

  const handleRunDailyReminders = () =>
    apiCall(
      "/api/admin/reminders",
      { method: "POST" },
      "Ran daily_reminders() across expiring licences, pharmacists, and overdue shops."
    );

  const handleUpdateDelivery = (notificationId, channel) =>
    apiCall(
      "/api/admin/deliveries",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notification_id: notificationId, channel }),
      },
      `Marked ${channel.toUpperCase()} delivery #${notificationId} as sent.`
    );

  const countBy = (status) => state.shops.filter((s) => s.status === status).length;

  return (
    <>
      <div className={styles.header}>
        <div>
          <span className={styles.kicker}>Platform admin console</span>
          <h1>Approvals, compliance &amp; notifications</h1>
          <p className={styles.sub}>
            Signed in as admin ({state.user.mobile}).
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link href="/notifications" className={styles.secondaryBtn}>
            Open inbox
          </Link>
        </div>
      </div>

      {banner && <div className={styles.demoBanner}>{banner}</div>}

      <div className={styles.stats}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Pending approval</span>
          <strong className={styles.statValue}>{countBy("pending")}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Verified</span>
          <strong className={styles.statValue}>{countBy("verified")}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Live</span>
          <strong className={styles.statValue}>{countBy("live")}</strong>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>Suspended</span>
          <strong className={styles.statValue}>{countBy("suspended")}</strong>
        </div>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Admin workspace sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "shops"}
          className={tab === "shops" ? styles.tabActive : styles.tab}
          onClick={() => setTab("shops")}
        >
          Shops, licences &amp; QR
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "notify"}
          className={tab === "notify" ? styles.tabActive : styles.tab}
          onClick={() => setTab("notify")}
        >
          Send notifications &amp; queue ({state.notifications.length})
        </button>
      </div>

      {tab === "shops" ? (
        <AdminShopsTab
          state={state}
          onSetShopStatus={handleSetShopStatus}
          onUpdateShop={handleUpdateShop}
          onToggleLicence={handleToggleLicence}
          onAddLicence={handleAddLicence}
          onAddPharmacist={handleAddPharmacist}
          onEndPharmacist={handleEndPharmacist}
          onGenerateQr={handleGenerateQr}
        />
      ) : (
        <AdminNotifyTab
          state={state}
          onSendNotification={handleSendNotification}
          onRunDailyReminders={handleRunDailyReminders}
          onUpdateDelivery={handleUpdateDelivery}
        />
      )}
    </>
  );
}
