// Create or update a platform admin user (users.role = 'admin', shop_id = NULL).
// Usage: npm run db:admin -- 9900000001 MyStrongPassword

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
  const [mobile, password] = process.argv.slice(2);

  if (!process.env.DATABASE_URL) {
    console.error("ERROR: DATABASE_URL is not set.");
    process.exit(1);
  }
  if (!mobile || !password || password.length < 8) {
    console.error("Usage: npm run db:admin -- <10-digit-mobile> <password-min-8-chars>");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const hash = hashPassword(password);
    await pool.query(
      `INSERT INTO users (shop_id, mobile, password_hash, role)
       VALUES (NULL, $1, $2, 'admin')
       ON CONFLICT (mobile)
       DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [mobile.trim(), hash]
    );
    console.log(`Platform admin ready for mobile ${mobile.trim()}.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to create admin user:", err);
  process.exit(1);
});
