// Notifications inbox backed by GET/PATCH /api/notifications.
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  NOTIFICATION_TYPES,
  formatShortDate,
  getNotificationTypeLabel,
} from "@/lib/schema";
import styles from "../dashboard/workspace.module.css";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  ...NOTIFICATION_TYPES,
];

function typeBadge(type) {
  if (type === "suspension" || type === "licence_expiry" || type === "pharmacist_expiry") {
    return styles.badgeRed;
  }
  if (type === "stock_overdue" || type === "registration") {
    return styles.badgeAmber;
  }
  if (type === "approval") {
    return styles.badgeGreen;
  }
  return styles.badgeTeal;
}

function deliveryBadge(status) {
  if (status === "sent") return styles.badgeGreen;
  if (status === "failed") return styles.badgeRed;
  return styles.badgeAmber;
}

export default function NotificationsClient() {
  const [filter, setFilter] = useState("all");
  const [notifications, setNotifications] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState(200);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      setAuthStatus(res.status);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to load notifications.");
        return;
      }
      setError("");
      setNotifications(json.notifications ?? []);
      setDeliveries(json.deliveries ?? []);
    } catch {
      setError("Network error while loading notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(loadNotifications, 0);
    return () => window.clearTimeout(timer);
  }, [loadNotifications]);

  if (loading) {
    return <p className={styles.sub}>Loading notifications…</p>;
  }

  if (authStatus === 401) {
    return (
      <div className={styles.panel}>
        <h2>Sign in to view notifications</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Notifications are private to your account.
        </p>
        <Link href="/login" className={styles.primaryBtn}>
          Log in
        </Link>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.panel}>
        <p className={styles.error}>{error}</p>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => n.read_at === null).length;

  const visible = notifications.filter((n) => {
    if (filter === "unread") return n.read_at === null;
    if (filter === "all") return true;
    return n.type === filter;
  });

  async function toggleRead(note) {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: note.id, read: note.read_at === null }),
    });
    if (res.ok) {
      await loadNotifications();
      window.dispatchEvent(new Event("pharmio:notifications-changed"));
    }
  }

  async function markAllRead() {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    if (res.ok) {
      await loadNotifications();
      window.dispatchEvent(new Event("pharmio:notifications-changed"));
    }
  }

  return (
    <>
      <div className={styles.header}>
        <div>
          <span className={styles.kicker}>Inbox</span>
          <h1>Notifications</h1>
          <p className={styles.sub}>
            {unreadCount} unread message{unreadCount === 1 ? "" : "s"}.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={markAllRead}
          >
            Mark all as read
          </button>
        )}
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Notification filters">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={filter === f.value}
            className={filter === f.value ? styles.tabActive : styles.tab}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={styles.noteList}>
        {visible.length === 0 ? (
          <div className={styles.panel}>
            <p className={styles.sub}>No notifications in this filter.</p>
          </div>
        ) : (
          visible.map((note) => {
            const noteDeliveries = deliveries.filter(
              (d) => Number(d.notification_id) === Number(note.id)
            );
            const unread = note.read_at === null;

            return (
              <article
                key={note.id}
                className={`${styles.noteCard} ${unread ? styles.noteUnread : ""}`}
              >
                <div>
                  <div className={styles.noteMeta}>
                    <span className={typeBadge(note.type)}>
                      {getNotificationTypeLabel(note.type)}
                    </span>
                    {noteDeliveries.map((d) => (
                      <span
                        key={`${d.notification_id}-${d.channel}`}
                        className={deliveryBadge(d.status)}
                      >
                        {d.channel.toUpperCase()} · {d.status}
                        {d.attempts > 0 ? ` (${d.attempts})` : ""}
                      </span>
                    ))}
                    <span>{formatShortDate(note.created_at)}</span>
                    {note.read_at && <span>· Read {formatShortDate(note.read_at)}</span>}
                  </div>
                  <h2 className={styles.noteTitle}>{note.title}</h2>
                  <p className={styles.noteDetail}>{note.body}</p>
                </div>
                <div className={styles.noteActions}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => toggleRead(note)}
                  >
                    {unread ? "Mark read" : "Mark unread"}
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </>
  );
}
