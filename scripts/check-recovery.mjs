import { DatabaseSync, backup } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { strict as assert } from "node:assert";

// Снимок для проверки остаётся в исключённом из Git каталоге data.
const directory = mkdtempSync("data/recovery-");
const source = new DatabaseSync("data/e2e.db", {readOnly:true});
const snapshot = join(directory,"snapshot.db");
const restored = join(directory,"restored.db");
const tables = ["bookings","booking_participants","activity_signups","office_requests","activity_log"];
function rows(db, table) {
  return db.prepare("SELECT * FROM "+table+" ORDER BY rowid").all();
}
assert.ok(rows(source,"bookings").length);
await backup(source,snapshot);
const copy = new DatabaseSync(snapshot,{readOnly:true});
await backup(copy,restored);
copy.close();
const reopened = new DatabaseSync(restored,{readOnly:true});
assert.equal(reopened.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
assert.equal(reopened.prepare("PRAGMA foreign_key_check").all().length,0);
for (const table of tables) {
  const expected=rows(source,table);
  assert.deepEqual(rows(reopened,table),expected);
  console.log(table, expected.length);
}
source.close();
reopened.close();
console.log("Копия и восстановление проверены",directory);
