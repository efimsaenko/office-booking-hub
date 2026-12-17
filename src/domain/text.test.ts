import { describe, expect, it } from "vitest";
import { equipmentLabel, meetingType } from "./catalog";
import { initials, normalizeSearch, plural, pluralCount, safeNextPath, shortName } from "./text";

describe("plural", () => {
  const forms = ["встреча", "встречи", "встреч"] as const;

  it("склоняет по правилам русского языка", () => {
    expect(plural(1, forms)).toBe("встреча");
    expect(plural(3, forms)).toBe("встречи");
    expect(plural(5, forms)).toBe("встреч");
    expect(plural(11, forms)).toBe("встреч");
    expect(plural(21, forms)).toBe("встреча");
    expect(plural(112, forms)).toBe("встреч");
  });

  it("pluralCount добавляет число", () => {
    expect(pluralCount(2, forms)).toBe("2 встречи");
  });
});

describe("имена и поиск", () => {
  it("initials берёт первые буквы имени и фамилии", () => {
    expect(initials("Анна Северная")).toBe("АС");
    expect(initials("  мария  ")).toBe("М");
  });

  it("shortName сокращает фамилию", () => {
    expect(shortName("Анна Северная")).toBe("Анна С.");
    expect(shortName("Анна")).toBe("Анна");
  });

  it("normalizeSearch приводит ё к е и убирает лишние пробелы", () => {
    expect(normalizeSearch("  Фёдорова   Наталья ")).toBe("федорова наталья");
  });
});

describe("catalog", () => {
  it("возвращает тип встречи и запасной вариант", () => {
    expect(meetingType("planning").label).toBe("Планерка");
    expect(meetingType("unknown").id).toBe("sync");
  });

  it("подписывает оборудование", () => {
    expect(equipmentLabel("vks")).toBe("ВКС");
    expect(equipmentLabel("laser")).toBe("laser");
  });
});

describe("safeNextPath", () => {
  it("пропускает свои пути с параметрами", () => {
    expect(safeNextPath("/checkin/b-1")).toBe("/checkin/b-1");
    expect(safeNextPath("/map?focus=room:football")).toBe("/map?focus=room:football");
  });

  it("не уводит на чужой сайт после входа", () => {
    for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "evil", "", null]) {
      expect(safeNextPath(next)).toBe("/");
    }
  });
});
