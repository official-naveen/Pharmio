// PostgreSQL connection pool and role-scoped query helpers.
// Enforces the exact database roles from db/schema.sql:
//   - Privileged server pool : auth, signup, staff creation, admin actions
//   - withShopSession()      : SET LOCAL ROLE shop_app + app.shop_id + app.user_id (RLS)
//   - withPublicRole()       : SET LOCAL ROLE shop_public for public_* views & search_shops()

import { Pool } from "pg";

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }
  if (!globalThis.__pharmioPool) {
    globalThis.__pharmioPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalThis.__pharmioPool;
}

// Run a single query using the server role
export async function query(sql, params = []) {
  const pool = getPool();
  return pool.query(sql, params);
}

// Run multiple statements atomically inside a transaction
export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// Switch to a restricted role inside the current transaction.
// On managed PostgreSQL (e.g. Neon where the owner is not superuser), grants membership once if needed.
async function setLocalRoleSafe(client, roleName) {
  try {
    await client.query(`SET LOCAL ROLE ${roleName}`);
  } catch (err) {
    if (err.code !== "42501") throw err;
    await client.query("ROLLBACK");
    await getPool().query(`GRANT ${roleName} TO CURRENT_USER`);
    await client.query("BEGIN");
    await client.query(`SET LOCAL ROLE ${roleName}`);
  }
}

// Run queries as the tenant-isolated shop_app role with RLS session variables set
export async function withShopSession({ shopId, userId }, fn) {
  if (!shopId || !userId) {
    throw new Error("shopId and userId are required for shop_app session.");
  }
  return withTransaction(async (client) => {
    await setLocalRoleSafe(client, "shop_app");
    await client.query("SELECT set_config('app.shop_id', $1, true)", [String(shopId)]);
    await client.query("SELECT set_config('app.user_id', $1, true)", [String(userId)]);
    return fn(client);
  });
}

// Run read-only queries as the public shop_public role
export async function withPublicRole(fn) {
  return withTransaction(async (client) => {
    await setLocalRoleSafe(client, "shop_public");
    return fn(client);
  });
}
