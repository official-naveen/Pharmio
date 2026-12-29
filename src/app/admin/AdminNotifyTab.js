// Admin tab 2: Send notifications via notify(), run daily_reminders(),
// and manage the outgoing notification_deliveries queue.
"use client";

import { useState } from "react";
import {
  DELIVERY_CHANNELS,
  NOTIFICATION_TYPES,
  getNotificationTypeLabel,
} from "@/lib/schema";
import styles from "../dashboard/workspace.module.css";

function deliveryBadge(status) {
  if (status === "sent") return styles.badgeGreen;
  if (status === "failed") return styles.badgeRed;
  return styles.badgeAmber;
}

export default function AdminNotifyTab({
  state,
  onSendNotification,
  onRunDailyReminders,
  onUpdateDelivery,
}) {
  const [target, setTarget] = useState("all_owners");
  const [type, setType] = useState("announcement");
  const [channel, setChannel] = useState("sms");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [dedupeKey, setDedupeKey] = useState("");
  const [error, setError] = useState("");

  const userMap = new Map(state.users.map((u) => [u.id, u]));
  const shopMap = new Map(state.shops.map((s) => [s.id, s]));

  function handleSend(e) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      return setError("Notification title and message body are required.");
    }

    setError("");
    onSendNotification({
      target,
      type,
      channel,
      title: title.trim(),
      body: body.trim(),
      dedupeKey: dedupeKey.trim() || null,
    });
    setTitle("");
    setBody("");
    setDedupeKey("");
  }

  return (
    <>
      {/* 1. Composer mirroring SQL notify(p_shop, p_role, p_type, p_title, p_body, p_key) */}
      <form className={styles.panel} onSubmit={handleSend} noValidate>
        <h2>
          Send notification (<code>notify()</code>)
        </h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Send an announcement, approval/suspension notice, or compliance alert
          to a specific shop, all owners, or platform admins. Sent items appear
          immediately in <a href="/notifications" className={styles.link}>/notifications</a>.
        </p>

        <div className={styles.formGrid}>
          <label className={styles.field}>
            Recipients *
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="all_owners">All shop owners</option>
              <option value="live_owners">Live shop owners only</option>
              <option value="all_admins">All platform admins</option>
              {state.shops.map((s) => (
                <option key={s.id} value={`shop:${s.id}`}>
                  Owner of {s.name} ({s.status})
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Notification type *
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {NOTIFICATION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Delivery channel *
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              {DELIVERY_CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c.toUpperCase()}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Title *
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly stock confirmation reminder"
            />
          </label>

          <label className={styles.field}>
            Dedupe key (optional)
            <input
              value={dedupeKey}
              onChange={(e) => setDedupeKey(e.target.value)}
              placeholder="e.g. notice:2026-12"
            />
          </label>

          <label className={`${styles.field} ${styles.wide}`}>
            Message body *
            <input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the notification message..."
            />
          </label>
        </div>

        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.btnRow}>
          <button type="submit" className={styles.primaryBtn}>
            Send notification
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onRunDailyReminders}
          >
            Run daily_reminders() scan now
          </button>
        </div>
      </form>

      {/* 2. Outgoing delivery queue */}
      <div className={styles.panel}>
        <h2>
          Sent notifications &amp; delivery queue (<code>notification_deliveries</code>)
        </h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Type &amp; title</th>
                <th>Message</th>
                <th>Channel &amp; status</th>
                <th>Queue action</th>
              </tr>
            </thead>
            <tbody>
              {state.notifications.map((note) => {
                const user = userMap.get(note.user_id);
                const shop = user?.shop_id ? shopMap.get(user.shop_id) : null;
                const delivery = state.deliveries.find(
                  (d) => d.notification_id === note.id
                );

                return (
                  <tr key={note.id}>
                    <td>
                      <strong>{shop ? shop.name : "Platform Admin"}</strong>
                      <div className={styles.muted}>
                        {user ? `${user.mobile} (${user.role})` : `User #${note.user_id}`}
                      </div>
                      <div className={styles.muted}>{note.created_at}</div>
                    </td>
                    <td>
                      <span className={styles.badgeTeal}>
                        {getNotificationTypeLabel(note.type)}
                      </span>
                      <div style={{ marginTop: "0.28rem" }}>
                        <strong>{note.title}</strong>
                      </div>
                    </td>
                    <td>
                      {note.body}
                      {note.dedupe_key && (
                        <div className={styles.muted}>
                          key: <code>{note.dedupe_key}</code>
                        </div>
                      )}
                    </td>
                    <td>
                      {delivery ? (
                        <>
                          <span className={deliveryBadge(delivery.status)}>
                            {delivery.channel.toUpperCase()} · {delivery.status}
                          </span>
                          <div className={styles.muted} style={{ marginTop: "0.25rem" }}>
                            Attempts: {delivery.attempts}
                            {delivery.sent_at ? ` · Sent ${delivery.sent_at}` : ""}
                          </div>
                        </>
                      ) : (
                        <span className={styles.muted}>In-app only</span>
                      )}
                    </td>
                    <td>
                      {delivery && delivery.status !== "sent" ? (
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ padding: "0.26rem 0.6rem", fontSize: "0.75rem" }}
                          onClick={() => onUpdateDelivery(note.id, delivery.channel)}
                        >
                          {delivery.status === "failed" ? "Retry & mark sent" : "Mark sent"}
                        </button>
                      ) : (
                        <span className={styles.muted}>Delivered</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
