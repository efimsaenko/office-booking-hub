import { describe, expect, it } from "vitest";
import { isPrinterProblem, issueOwnerRole, PRINT_GUIDE, PRINTER_ISSUES } from "./printers";

describe("принтеры", () => {
  it("бумагу и тонер чинит офис-менеджер, замятие и сеть — IT", () => {
    expect(issueOwnerRole("no_paper")).toBe("office");
    expect(issueOwnerRole("low_toner")).toBe("office");
    expect(issueOwnerRole("jam")).toBe("it");
    expect(issueOwnerRole("offline")).toBe("it");
    expect(issueOwnerRole("ok")).toBeNull();
  });

  it("проблемой считается любой статус, кроме «работает»", () => {
    expect(isPrinterProblem("ok")).toBe(false);
    for (const issue of PRINTER_ISSUES) expect(isPrinterProblem(issue)).toBe(true);
  });

  it("инструкция покрывает печать, сканирование и копирование", () => {
    expect(PRINT_GUIDE.map((g) => g.id)).toEqual(["print", "scan", "copy"]);
    for (const guide of PRINT_GUIDE) expect(guide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
