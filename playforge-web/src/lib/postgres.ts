import { AsyncLocalStorage } from "node:async_hooks";
import type { PoolClient } from "pg";
import { getPgPool } from "./pg-adapter";

const transaction = new AsyncLocalStorage<PoolClient>();

export const postgres = {
  prepare(sql: string) {
    let index = 0;
    const ignore = /INSERT OR IGNORE INTO/i.test(sql);
    const text = sql.replace(/INSERT OR IGNORE INTO/i, "INSERT INTO")
      .replace(/\?/g, () => "$" + ++index) + (ignore ? " ON CONFLICT DO NOTHING" : "");
    async function query(...args: unknown[]) {
      const client = transaction.getStore() ?? getPgPool();
      const result = await client.query(text, args);
      // COUNT and SUM(integer) are returned as int8 strings by pg.
      for (const field of result.fields) {
        if (field.dataTypeID !== 20) continue;
        for (const row of result.rows) {
          if (row[field.name] == null) continue;
          const value = Number(row[field.name]);
          if (!Number.isSafeInteger(value)) throw new RangeError("Integer exceeds safe range");
          row[field.name] = value;
        }
      }
      return result;
    }
    return {
      async get(...args: unknown[]) { return (await query(...args)).rows[0]; },
      async all(...args: unknown[]) { return (await query(...args)).rows; },
      async run(...args: unknown[]) { return { changes: (await query(...args)).rowCount }; },
    };
  },
};

export async function pgTransaction<T>(fn: () => Promise<T>) {
  const client = await getPgPool().connect();
  let discard = false;
  try {
    await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    const result = await transaction.run(client, fn);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}
