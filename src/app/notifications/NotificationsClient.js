// Notifications inbox aligned to notifications + notification_deliveries tables.
// Syncs with demoStore.js so messages sent from /admin show up here immediately.
"use client";

import { useState } from "react";
import {
  DEMO_TODAY,
  NOTIFICATION_TYPES,
  getNotificationTypeLabel,
} from "@/lib/schema";
import { saveDemoState, useDemoStore } from "@/lib/demoStore";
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
  const store = useDemoStore();
  const [filter, setFilter] = useState("all");

  const userMap = new Map(store.users.map((u) => [u.id, u]));
  const shopMap = new Map(store.shops.map((s) => [s.id, s]));

  const unreadCount = store.notifications.filter((n) => n.read_at === null).length;

  const visible = store.notifications.filter((n) => {
    if (filter === "unread") return n.read_at === null;
    if (filter === "all") return true;
    return n.type === filter;
  });

  function toggleRead(id) {
    saveDemoState({
      ...store,
      notifications: store.notifications.map((n) =>
        n.id === id ? { ...n, read_at: n.read_at ? null : DEMO_TODAY } : n
      ),
    });
  }

  function markAllRead() {
    saveDemoState({
      ...store,
      notifications: store.notifications.map((n) => ({
        ...n,
        read_at: n.read_at ?? DEMO_TODAY,
      })),
    });
  }

  return (
    <>
      <div className={styles.header}>
        <div>
          <span className={styles.kicker}>notifications &amp; notification_deliveries</span>
          <h1>Notifications</h1>
          <p className={styles.sub}>
            {unreadCount} unread message{unreadCount === 1 ? "" : "s"} scoped by{" "}
            <code>app.user_id</code> (RLS).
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
            const deliveries = store.deliveries.filter(
              (d) => d.notification_id === note.id
            );
            const recipient = userMap.get(note.user_id);
            const shop = recipient?.shop_id ? shopMap.get(recipient.shop_id) : null;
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
                    {deliveries.map((d) => (
                      <span
                        key={`${d.notification_id}-${d.channel}`}
                        className={deliveryBadge(d.status)}
                      >
                        {d.channel.toUpperCase()} · {d.status}
                        {d.attempts > 0 ? ` (${d.attempts})` : ""}
                      </span>
                    ))}
                    <span>
                      To: {shop ? shop.name : "Admin"} ({recipient?.role ?? "user"})
                    </span>
                    <span>{note.created_at}</span>
                    {note.read_at && <span>· Read {note.read_at}</span>}
                  </div>
                  <h2 className={styles.noteTitle}>{note.title}</h2>
                  <p className={styles.noteDetail}>{note.body}</p>
                  {note.dedupe_key && (
                    <p className={styles.muted} style={{ marginTop: "0.3rem" }}>
                      dedupe_key: <code>{note.dedupe_key}</code>
                    </p>
                  )}
                </div>
                <div className={styles.noteActions}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => toggleRead(note.id)}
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
