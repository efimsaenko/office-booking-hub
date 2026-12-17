import { describe, expect, it } from "vitest";
import { findConflicts, freeWindows, mergeIntervals, overlaps } from "./intervals";

const iv = (start: number, end: number) => ({ start, end });

describe("overlaps", () => {
  it("находит частичное пересечение", () => {
    expect(overlaps(iv(0, 10), iv(5, 15))).toBe(true);
  });

  it("стыкующиеся интервалы не пересекаются (полуоткрытые)", () => {
    expect(overlaps(iv(0, 10), iv(10, 20))).toBe(false);
  });

  it("находит вложенность", () => {
    expect(overlaps(iv(0, 30), iv(10, 20))).toBe(true);
  });
});

describe("mergeIntervals", () => {
  it("сливает пересекающиеся и смежные интервалы и сортирует", () => {
    expect(mergeIntervals([iv(20, 30), iv(0, 10), iv(5, 12), iv(12, 15)])).toEqual([
      iv(0, 15),
      iv(20, 30),
    ]);
  });

  it("не мутирует входной массив", () => {
    const input = [iv(20, 30), iv(0, 10)];
    const snapshot = JSON.stringify(input);
    mergeIntervals(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe("freeWindows", () => {
  it("возвращает промежутки внутри окна", () => {
    expect(freeWindows([iv(10, 20), iv(30, 40)], iv(0, 50))).toEqual([
      iv(0, 10),
      iv(20, 30),
      iv(40, 50),
    ]);
  });

  it("обрезает занятость за пределами окна", () => {
    expect(freeWindows([iv(-10, 5), iv(45, 60)], iv(0, 50))).toEqual([iv(5, 45)]);
  });

  it("возвращает пустой список, если всё занято", () => {
    expect(freeWindows([iv(0, 50)], iv(0, 50))).toEqual([]);
  });
});

describe("findConflicts", () => {
  const existing = [
    { id: "a", ...iv(0, 10) },
    { id: "b", ...iv(10, 20) },
    { id: "c", ...iv(5, 15) },
  ];

  it("возвращает только пересекающиеся брони", () => {
    expect(findConflicts(iv(8, 12), existing).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("исключает редактируемую бронь", () => {
    expect(findConflicts(iv(10, 12), existing, "b").map((x) => x.id)).toEqual(["c"]);
  });
});
