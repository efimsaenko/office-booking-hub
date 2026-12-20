import { expect, it } from "vitest";
import { demoTarget } from "../db/demo-target";
it("Демо-инициализация не работает с удалённой базой или другим файлом", () => {
  expect(demoTarget("file:./data/e2e.db")).toBe("file:./data/e2e.db");
  for (const url of ["https://example.invalid","libsql://example.invalid","file:./data/archive.db","file:../prod.db"]) {
    expect(()=>demoTarget(url)).toThrow();
  }
});
