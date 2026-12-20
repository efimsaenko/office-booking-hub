import { backup, DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";

const url = process.env.DATABASE_URL ?? "";
if (!/^file:\.\/data\/smoke-[a-f0-9-]{36}\.db$/.test(url)) throw Error("Ожидается отдельная тестовая база");
const target = url.slice("file:./".length);
if (existsSync(target)) throw Error("Снимок уже существует");
const source = new DatabaseSync("data/e2e.db", { readOnly: true });
try {
  await backup(source, target);
} finally {
  source.close();
}
