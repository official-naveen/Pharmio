// POST /api/admin/reminders — runs PostgreSQL daily_reminders() function.
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST() {
  const { error } = await requireSession(["admin"]);
  if (error) return error;

  try {
    await query(`SELECT daily_reminders()`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to run daily_reminders()." }, { status: 400 });
  }
}
