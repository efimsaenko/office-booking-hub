import { describe, expect, it } from "vitest";
import { buildIcs, buildIcsFeed, toRRule } from "./ics";

describe("buildIcs", () => {
  const ics = buildIcs(
    {
      uid: "b1",
      title: "Планерка; итоги, план",
      description: "Строка 1\nСтрока 2",
      location: "Футбол, 3 этаж",
      start: Date.UTC(2026, 10, 3, 7, 0),
      end: Date.UTC(2026, 10, 3, 8, 0),
      organizer: { name: "Анна", email: "anna@example.invalid" },
      attendees: [{ name: "Дмитрий", email: "d@example.invalid" }],
    },
    Date.UTC(2026, 10, 2, 9, 0),
  );

  it("собирает календарь с CRLF", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("пишет время в UTC", () => {
    expect(ics).toContain("DTSTART:20261103T070000Z");
    expect(ics).toContain("DTEND:20261103T080000Z");
    expect(ics).toContain("DTSTAMP:20261102T090000Z");
  });

  it("экранирует спецсимволы", () => {
    expect(ics).toContain("SUMMARY:Планерка\\; итоги\\, план");
    expect(ics).toContain("DESCRIPTION:Строка 1\\nСтрока 2");
  });

  it("добавляет организатора и участников", () => {
    expect(ics).toContain("ORGANIZER;CN=Анна:mailto:anna@example.invalid");
    expect(ics).toContain("ATTENDEE;CN=Дмитрий;ROLE=REQ-PARTICIPANT:mailto:d@example.invalid");
  });

  const base = {
    uid: "s1",
    title: "Планерка",
    start: Date.UTC(2026, 10, 3, 7, 0),
    end: Date.UTC(2026, 10, 3, 7, 30),
    organizer: { name: "Анна", email: "anna@example.invalid" },
    attendees: [],
  };

  it("описывает серию через RRULE", () => {
    const series = buildIcs({ ...base, rule: { weekdays: [3, 1], count: 8 } }, 0);
    expect(series).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=8");
    expect(toRRule({ weekdays: [5], intervalWeeks: 2, untilDateKey: "2026-12-01" })).toBe(
      "RRULE:FREQ=WEEKLY;BYDAY=FR;INTERVAL=2;UNTIL=20261201T235959Z",
    );
  });

  it("отмена: METHOD:CANCEL и STATUS:CANCELLED, для одной встречи из серии — RECURRENCE-ID", () => {
    const cancel = buildIcs({ ...base, rule: { weekdays: [2], count: 4 }, recurrenceId: base.start, sequence: 3 }, 0, "CANCEL");
    expect(cancel).toContain("METHOD:CANCEL");
    expect(cancel).toContain("STATUS:CANCELLED");
    expect(cancel).toContain("RECURRENCE-ID:20261103T070000Z");
    expect(cancel).toContain("SEQUENCE:3");
    expect(cancel).not.toContain("RRULE");
  });

  it("лента подписки собирает несколько встреч", () => {
    const feed = buildIcsFeed([base, { ...base, uid: "s2" }], 0, "Office Booking Hub");
    expect(feed).toContain("METHOD:PUBLISH");
    expect(feed).toContain("X-WR-CALNAME:Office Booking Hub");
    expect(feed.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});
