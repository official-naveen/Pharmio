// Database initialization script: applies db/schema.sql to PostgreSQL 15+.
// Usage:
//   npm run db:init
//   npm run db:init -- --reset   (drops and recreates the public schema first)

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Pool } from "pg";

function loadEnvFiles() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!(key in process.env)) process.env[key] = val;
    }
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

async function main() {
  loadEnvFiles();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL is not set. Create .env.local from .env.example.");
    process.exit(1);
  }

  const shouldReset = process.argv.includes("--reset");
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    if (shouldReset) {
      console.log("Resetting public schema...");
      await pool.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
    } else {
      const { rows } = await pool.query("SELECT to_regclass('public.shops') AS tbl");
      if (rows[0]?.tbl) {
        console.log("Schema already exists (public.shops found). Pass --reset to recreate.");
        return;
      }
    }

    const schemaSql = fs.readFileSync(
      path.join(process.cwd(), "db", "schema.sql"),
      "utf8"
    );
    await pool.query(schemaSql);
    console.log("Applied db/schema.sql successfully.");

    const adminMobile = process.env.ADMIN_MOBILE?.trim();
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (adminMobile && adminPassword) {
      const passwordHash = hashPassword(adminPassword);
      await pool.query(
        `INSERT INTO users (shop_id, mobile, password_hash, role)
         VALUES (NULL, $1, $2, 'admin')
         ON CONFLICT (mobile) DO NOTHING`,
        [adminMobile, passwordHash]
      );
      console.log(`Ensured platform admin account for mobile ${adminMobile}.`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Database initialization failed:", err);
  process.exit(1);
});
