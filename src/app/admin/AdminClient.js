// Platform admin console (users.role = 'admin', shop_id = NULL).
// Gives admins full control over shop approvals/suspensions, shop metadata,
// drug licences, pharmacist appointments, Counter QR codes, notify(), and daily_reminders().
"use client";

import { useState } from "react";
import Link from "next/link";
import { DEMO_TODAY, daysSince, isStockOverdue } from "@/lib/schema";
import {
  appendNotification,
  resetDemoState,
  saveDemoState,
  useDemoStore,
} from "@/lib/demoStore";
import AdminShopsTab from "./AdminShopsTab";
import AdminNotifyTab from "./AdminNotifyTab";
import styles from "../dashboard/workspace.module.css";

const ADMIN_USER_ID = 1;

export default function AdminClient() {
  const [tab, setTab] = useState("shops");
  const state = useDemoStore();
  const [banner, setBanner] = useState("");

  function commit(nextState, message = "") {
    saveDemoState(nextState);
    if (message) setBanner(message);
  }

  // Approve, go live, or suspend a shop + mirror shop_status_notify() trigger
  function handleSetShopStatus(shop, nextStatus) {
    if (shop.status === nextStatus) return;

    let next = {
      ...state,
      shops: state.shops.map((s) =>
        s.id === shop.id ? { ...s, status: nextStatus, updated_at: DEMO_TODAY } : s
      ),
    };

    // Auto-issue QR code if going live and none exists yet
    if (
      nextStatus === "live" &&
      !next.qrCodes.some((q) => q.shop_id === shop.id)
    ) {
      next.qrCodes = [
        ...next.qrCodes,
        {
          shop_id: shop.id,
          target_url: `https://${shop.subdomain}.pharmio.in`,
          scan_count: 0,
          created_at: DEMO_TODAY,
        },
      ];
    }

    let noteText = `Updated ${shop.name} status to "${nextStatus}".`;
    if (nextStatus === "verified" || nextStatus === "live") {
      const res = appendNotification(next, {
        shopId: shop.id,
        role: "owner",
        type: "approval",
        title: `Shop ${nextStatus}`,
        body: `${shop.name} is now ${nextStatus}.`,
      });
      next = res.state;
      noteText += ` Triggered approval notification (${res.sentCount} sent).`;
    } else if (nextStatus === "suspended") {
      const res = appendNotification(next, {
        shopId: shop.id,
        role: "owner",
        type: "suspension",
        title: "Shop suspended",
        body: "Please contact support.",
      });
      next = res.state;
      noteText += ` Triggered suspension notification (${res.sentCount} sent).`;
    }

    commit(next, noteText);
  }

  function handleUpdateShop(shopId, patch) {
    const next = {
      ...state,
      shops: state.shops.map((s) =>
        s.id === shopId ? { ...s, ...patch, updated_at: DEMO_TODAY } : s
      ),
    };
    commit(next, `Saved updated details for ${patch.name}.`);
  }

  // Toggle licence verification (respects (verified_at IS NULL) = (verified_by IS NULL))
  function handleToggleLicence(licenceId) {
    const target = state.licences.find((l) => l.id === licenceId);
    const next = {
      ...state,
      licences: state.licences.map((l) =>
        l.id === licenceId
          ? l.verified_at
            ? { ...l, verified_at: null, verified_by: null }
            : { ...l, verified_at: DEMO_TODAY, verified_by: ADMIN_USER_ID }
          : l
      ),
    };
    commit(
      next,
      target?.verified_at
        ? `Revoked verification for ${target.licence_no}.`
        : `Verified licence ${target?.licence_no}.`
    );
  }

  function handleAddLicence(shopId, { form_type, licence_no, valid_until }) {
    const nextId =
      state.licences.reduce((m, l) => Math.max(m, l.id), 0) + 1;
    const next = {
      ...state,
      licences: [
        ...state.licences,
        {
          id: nextId,
          shop_id: shopId,
          form_type,
          licence_no,
          valid_until,
          verified_at: DEMO_TODAY,
          verified_by: ADMIN_USER_ID,
        },
      ],
    };
    commit(next, `Added and verified Form ${form_type} (${licence_no}).`);
  }

  function handleAddPharmacist(shopId, { name, registration_no, reg_valid_until }) {
    const nextId =
      state.pharmacists.reduce((m, p) => Math.max(m, p.id), 0) + 1;
    const next = {
      ...state,
      pharmacists: [
        ...state.pharmacists,
        {
          id: nextId,
          shop_id: shopId,
          name,
          registration_no,
          reg_valid_until,
          photo_key: null,
          consent_at: DEMO_TODAY,
          active_from: DEMO_TODAY,
          active_to: null,
        },
      ],
    };
    commit(next, `Appointed pharmacist ${name} (${registration_no}).`);
  }

  function handleEndPharmacist(pharmacistId) {
    const next = {
      ...state,
      pharmacists: state.pharmacists.map((p) =>
        p.id === pharmacistId ? { ...p, active_to: DEMO_TODAY } : p
      ),
    };
    commit(next, "Ended pharmacist appointment (active_to set to today).");
  }

  function handleGenerateQr(shop) {
    if (state.qrCodes.some((q) => q.shop_id === shop.id)) return;
    const next = {
      ...state,
      qrCodes: [
        ...state.qrCodes,
        {
          shop_id: shop.id,
          target_url: `https://${shop.subdomain}.pharmio.in`,
          scan_count: 0,
          created_at: DEMO_TODAY,
        },
      ],
    };
    commit(next, `Issued Counter QR for ${shop.subdomain}.pharmio.in.`);
  }

  // Send custom or broadcast notification via notify()
  function handleSendNotification({ target, type, channel, title, body, dedupeKey }) {
    let next = state;
    let totalSent = 0;

    if (target === "all_owners") {
      const res = appendNotification(next, {
        shopId: null,
        role: "owner",
        type,
        title,
        body,
        dedupeKey,
        channel,
      });
      next = res.state;
      totalSent = res.sentCount;
    } else if (target === "live_owners") {
      for (const s of state.shops.filter((x) => x.status === "live")) {
        const res = appendNotification(next, {
          shopId: s.id,
          role: "owner",
          type,
          title,
          body,
          dedupeKey,
          channel,
        });
        next = res.state;
        totalSent += res.sentCount;
      }
    } else if (target === "all_admins") {
      const res = appendNotification(next, {
        shopId: null,
        role: "admin",
        type,
        title,
        body,
        dedupeKey,
        channel,
      });
      next = res.state;
      totalSent = res.sentCount;
    } else if (target.startsWith("shop:")) {
      const shopId = Number(target.slice(5));
      const res = appendNotification(next, {
        shopId,
        role: "owner",
        type,
        title,
        body,
        dedupeKey,
        channel,
      });
      next = res.state;
      totalSent = res.sentCount;
    }

    commit(
      next,
      totalSent > 0
        ? `Sent "${title}" to ${totalSent} recipient(s) via ${channel.toUpperCase()}.`
        : "No new notifications queued (duplicate dedupe_key or no matching users)."
    );
  }

  // Client mirror of daily_reminders() SQL function
  function handleRunDailyReminders() {
    let next = state;
    let totalSent = 0;

    for (const lic of state.licences) {
      if (lic.valid_until && daysSince(DEMO_TODAY, lic.valid_until) <= 30) {
        const res = appendNotification(next, {
          shopId: lic.shop_id,
          role: "owner",
          type: "licence_expiry",
          title: "Licence expiry",
          body: `${lic.licence_no} valid until ${lic.valid_until}`,
          dedupeKey: `lic:${lic.id}:${lic.valid_until}`,
        });
        next = res.state;
        totalSent += res.sentCount;
      }
    }

    for (const ph of state.pharmacists) {
      if (
        ph.active_to === null &&
        ph.reg_valid_until &&
        daysSince(DEMO_TODAY, ph.reg_valid_until) <= 30
      ) {
        const res = appendNotification(next, {
          shopId: ph.shop_id,
          role: "owner",
          type: "pharmacist_expiry",
          title: "Pharmacist registration expiry",
          body: `${ph.name} valid until ${ph.reg_valid_until}`,
          dedupeKey: `ph:${ph.id}:${ph.reg_valid_until}`,
        });
        next = res.state;
        totalSent += res.sentCount;
      }
    }

    for (const shop of state.shops) {
      if (isStockOverdue(shop, DEMO_TODAY)) {
        const res = appendNotification(next, {
          shopId: shop.id,
          role: "owner",
          type: "stock_overdue",
          title: "Update your stock",
          body: "Weekly stock update is due.",
          dedupeKey: "stock:2026-53",
        });
        next = res.state;
        totalSent += res.sentCount;
      }
    }

    commit(
      next,
      totalSent > 0
        ? `daily_reminders() queued ${totalSent} new reminder(s).`
        : "daily_reminders() ran: all due reminders are already queued (dedupe_key prevented duplicates)."
    );
  }

  function handleUpdateDelivery(notificationId, channel) {
    const next = {
      ...state,
      deliveries: state.deliveries.map((d) =>
        d.notification_id === notificationId && d.channel === channel
          ? { ...d, status: "sent", attempts: d.attempts + 1, sent_at: DEMO_TODAY }
          : d
      ),
    };
    commit(next, `Marked ${channel.toUpperCase()} delivery #${notificationId} as sent.`);
  }

  const countBy = (status) => state.shops.filter((s) => s.status === status).length;

  return (
    <>
      <div className={styles.header}>
        <div>
          <span className={styles.kicker}>Platform admin console</span>
          <h1>Approvals, compliance &amp; notifications</h1>
          <p className={styles.sub}>
            Full admin control over <code>shops</code>, <code>licences</code>,{" "}
            <code>pharmacists</code>, <code>qr_codes</code>, and{" "}
            <code>notify()</code>.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link href="/notifications" className={styles.secondaryBtn}>
            Open inbox ({state.notifications.filter((n) => n.read_at === null).length} unread)
          </Link>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => {
              resetDemoState();
              setBanner("Reset all demo data back to defaults.");
            }}
          >
            Reset demo data
          </button>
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
