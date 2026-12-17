import { expect, it } from "vitest";
import { countMapPlannings } from "./map-plannings";

it("считает подтверждённые планёрки по показанным комнатам и границам периода", () => {
  const planning = { roomId: "handball", typeId: "planning", status: "confirmed", start: 10 } as const;
  expect([...countMapPlannings([
    planning, { ...planning, start: 19 }, { ...planning, start: 20 },
    { ...planning, start: 9 }, { ...planning, status: "cancelled" },
    { ...planning, typeId: "demo" }, { ...planning, roomId: "climbing" }, { ...planning, roomId: null },
  ], ["handball", "sambo"], 10, 20)]).toEqual([["handball", 2], ["sambo", 0]]);
});
