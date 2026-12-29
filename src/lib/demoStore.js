// Simple browser-side demo store so Admin, Dashboard, Navbar, and Notifications
// stay in sync during local testing without a backend database yet.
// Uses React's useSyncExternalStore for clean, hydration-safe updates.
// When PostgreSQL + API routes are wired, replace these helpers with fetch() calls.
"use client";

import { useSyncExternalStore } from "react";
import {
  DEMO_LICENCES,
  DEMO_NOTIFICATIONS,
  DEMO_NOTIFICATION_DELIVERIES,
  DEMO_PHARMACISTS,
  DEMO_QR_CODES,
  DEMO_SHOPS,
  DEMO_TODAY,
  DEMO_USERS,
} from "./schema";

const STORAGE_KEY = "pharmio_demo_store_v1";
const CHANGE_EVENT = "pharmio:demo-store-changed";

// Build a fresh copy of the default demo tables
export function createDefaultDemoState() {
  return {
    shops: structuredClone(DEMO_SHOPS),
    users: structuredClone(DEMO_USERS),
    licences: structuredClone(DEMO_LICENCES),
    pharmacists: structuredClone(DEMO_PHARMACISTS),
    qrCodes: structuredClone(DEMO_QR_CODES),
    notifications: structuredClone(DEMO_NOTIFICATIONS),
    deliveries: structuredClone(DEMO_NOTIFICATION_DELIVERIES),
  };
}

// Cached snapshot references required by useSyncExternalStore
const SERVER_SNAPSHOT = createDefaultDemoState();
let cachedRaw = null;
let cachedSnapshot = SERVER_SNAPSHOT;

function getClientSnapshot() {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SERVER_SNAPSHOT;
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSnapshot = { ...createDefaultDemoState(), ...JSON.parse(raw) };
    }
    return cachedSnapshot;
  } catch {
    return SERVER_SNAPSHOT;
  }
}

function getServerSnapshot() {
  return SERVER_SNAPSHOT;
}

function subscribe(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

// Hook for client components to read the shared demo state cleanly
export function useDemoStore() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}

// Persist demo state and notify all subscribed components
export function saveDemoState(nextState) {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(nextState);
  cachedRaw = serialized;
  cachedSnapshot = nextState;
  window.localStorage.setItem(STORAGE_KEY, serialized);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// Reset all demo data back to initial seed rows
export function resetDemoState() {
  const fresh = createDefaultDemoState();
  saveDemoState(fresh);
  return fresh;
}

// Client mirror of the SQL notify(p_shop, p_role, p_type, p_title, p_body, p_key) function.
// Inserts into notifications (respecting dedupe_key) and queues notification_deliveries.
export function appendNotification(
  state,
  { shopId = null, role = "owner", type, title, body, dedupeKey = null, channel = "sms" }
) {
  const recipients = state.users.filter(
    (u) => u.role === role && (shopId === null || u.shop_id === shopId)
  );
  if (recipients.length === 0) return { state, sentCount: 0 };

  let nextId =
    state.notifications.reduce((max, n) => Math.max(max, n.id), 0) + 1;
  const newNotes = [];
  const newDeliveries = [];

  for (const user of recipients) {
    // Enforce UNIQUE (user_id, dedupe_key)
    if (
      dedupeKey &&
      state.notifications.some(
        (n) => n.user_id === user.id && n.dedupe_key === dedupeKey
      )
    ) {
      continue;
    }

    const id = nextId++;
    newNotes.push({
      id,
      user_id: user.id,
      type,
      title,
      body,
      dedupe_key: dedupeKey,
      read_at: null,
      created_at: DEMO_TODAY,
    });
    newDeliveries.push({
      notification_id: id,
      channel,
      status: "queued",
      attempts: 0,
      sent_at: null,
    });
  }

  return {
    sentCount: newNotes.length,
    state: {
      ...state,
      notifications: [...newNotes, ...state.notifications],
      deliveries: [...newDeliveries, ...state.deliveries],
    },
  };
}
