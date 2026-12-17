import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/** SQLite-файл рядом с проектом: без Docker и внешней БД. Переезд на Postgres — смена драйвера. */
export const DEFAULT_DATABASE_URL = "file:./data/hub.db";

function createDb() {
  const client = createClient({ url: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof createDb>;

// В dev-режиме Next.js перезагружает модули — держим одно соединение на процесс.
const globalForDb = globalThis as typeof globalThis & { __hubDb?: Db };

export const db: Db = globalForDb.__hubDb ?? createDb();

if (process.env.NODE_ENV !== "production") {
  globalForDb.__hubDb = db;
}
