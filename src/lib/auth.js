// Authentication, scrypt password hashing, and signed HTTP-only session cookies.
// Uses Node.js built-in crypto (zero extra dependencies).

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isDatabaseConfigured, query } from "./db";

export const SESSION_COOKIE_NAME = "pharmio_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return "dev-only-pharmio-session-secret-change-in-env";
}

// --- Password hashing (scrypt + random 16-byte salt) ---

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexDigest] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hexDigest, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// --- Signed session tokens (HMAC-SHA256) ---

export function signSessionToken(payload) {
  const data = {
    uid: Number(payload.userId),
    exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const dot = token.indexOf(".");
  if (dot === -1) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed?.uid || !parsed?.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function shouldUseSecureCookie(request) {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (request) {
    const forwardedProto = request.headers?.get?.("x-forwarded-proto");
    if (forwardedProto) {
      return forwardedProto.split(",")[0].trim() === "https";
    }
    if (typeof request.url === "string") {
      return request.url.startsWith("https://");
    }
  }
  return false;
}

export function attachSessionCookie(response, userId, request = null) {
  const token = signSessionToken({ userId });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
  return response;
}

export function clearSessionCookie(response, request = null) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}

// Read the current session cookie and look up the user row in PostgreSQL
export async function getSessionUser() {
  if (!isDatabaseConfigured()) return null;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const decoded = verifySessionToken(token);
  if (!decoded) return null;

  try {
    const { rows } = await query(
      `SELECT id, shop_id, mobile, role FROM users WHERE id = $1`,
      [decoded.uid]
    );
    const user = rows[0];
    if (!user) return null;
    return {
      id: Number(user.id),
      shopId: user.shop_id !== null ? Number(user.shop_id) : null,
      mobile: user.mobile,
      role: user.role,
    };
  } catch {
    return null;
  }
}

// Guard helper for API route handlers
export async function requireSession(allowedRoles = null) {
  if (!isDatabaseConfigured()) {
    return {
      error: NextResponse.json(
        { error: "Database is not configured. Set DATABASE_URL and run npm run db:init." },
        { status: 503 }
      ),
    };
  }
  const user = await getSessionUser();
  if (!user) {
    return {
      error: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json({ error: "Forbidden for your role." }, { status: 403 }),
    };
  }
  return { user };
}
