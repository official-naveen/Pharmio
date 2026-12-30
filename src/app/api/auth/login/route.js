// POST /api/auth/login — verifies users.mobile + password_hash and sets session cookie.
// Supports both JSON (fetch) and form-urlencoded/multipart (native HTML form fallback).
import { NextResponse } from "next/server";
import { isDatabaseConfigured, query } from "@/lib/db";
import { attachSessionCookie, verifyPassword } from "@/lib/auth";
import { isValidMobile } from "@/lib/schema";

function redirectWithError(request, message) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", message);
  return NextResponse.redirect(url, 303);
}

export async function POST(request) {
  const contentType = request.headers.get("content-type") || "";
  const isFormSubmit =
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data");

  if (!isDatabaseConfigured()) {
    const msg = "Database is not configured. Set DATABASE_URL and run npm run db:init.";
    return isFormSubmit
      ? redirectWithError(request, msg)
      : NextResponse.json({ error: msg }, { status: 503 });
  }

  try {
    let mobile = "";
    let password = "";

    if (isFormSubmit) {
      const form = await request.formData();
      mobile = String(form.get("mobile") ?? "").trim();
      password = String(form.get("password") ?? "");
    } else {
      const body = await request.json();
      mobile = String(body.mobile ?? "").trim();
      password = String(body.password ?? "");
    }

    if (!isValidMobile(mobile) || !password) {
      const msg = "Valid 10-digit mobile number and password are required.";
      return isFormSubmit
        ? redirectWithError(request, msg)
        : NextResponse.json({ error: msg }, { status: 400 });
    }

    const { rows } = await query(
      `SELECT id, shop_id, mobile, password_hash, role
       FROM users
       WHERE mobile = $1`,
      [mobile]
    );
    const user = rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      const msg = "Invalid mobile number or password.";
      return isFormSubmit
        ? redirectWithError(request, msg)
        : NextResponse.json({ error: msg }, { status: 401 });
    }

    if (isFormSubmit) {
      const target = user.role === "admin" ? "/admin" : "/dashboard";
      const response = NextResponse.redirect(new URL(target, request.url), 303);
      return attachSessionCookie(response, user.id, request);
    }

    const response = NextResponse.json({
      user: {
        id: Number(user.id),
        shopId: user.shop_id !== null ? Number(user.shop_id) : null,
        mobile: user.mobile,
        role: user.role,
      },
    });
    return attachSessionCookie(response, user.id, request);
  } catch (err) {
    const msg = err.message || "Login failed.";
    return isFormSubmit
      ? redirectWithError(request, msg)
      : NextResponse.json({ error: msg }, { status: 400 });
  }
}
