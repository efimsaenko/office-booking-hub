export function demoTarget(url = process.env.DATABASE_URL ?? "file:./data/hub.db") {
  if (!["file:./data/hub.db", "file:./data/e2e.db"].includes(url)) {
    throw new Error("Сброс разрешён только для локальных демо-баз hub.db и e2e.db");
  }
  return url;
}
