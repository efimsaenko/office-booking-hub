import { describe, expect, it } from "vitest";
import { buildIcs } from "./ics";
import { parseIcs } from "./ics-parse";
import { atLocal } from "./time";

const OUTLOOK_INVITE = [
  "BEGIN:VCALENDAR",
  "METHOD:REQUEST",
  "PRODID:Microsoft Exchange Server 2019",
  "BEGIN:VTIMEZONE",
  "TZID:Russian Standard Time",
  "END:VTIMEZONE",
  "BEGIN:VEVENT",
  "ORGANIZER;CN=Участник 05:mailto:demo01@example.invalid",
  "ATTENDEE;ROLE=REQ-PARTICIPANT;CN=Участник 22:mailto:demo02@example.invalid",
  "ATTENDEE;CUTYPE=RESOURCE;CN=Футбол:mailto:football@rooms.example.invalid",
  "UID:040000008200E00074C5B7101A82E008",
  "SUMMARY;LANGUAGE=ru-RU:Архитектурный синк\\, итоги",
  "DESCRIPTION:Повестка:\\nвыплаты\\; лимиты",
  "DTSTART;TZID=Russian Standard Time:20261103T100000",
  "DTEND;TZID=Russian Standard Time:20261103T113000",
  "LOCATION:Переговорка «Футбол»",
  "SEQUENCE:2",
  "STATUS:CONFIRMED",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("parseIcs", () => {
  it("разбирает приглашение Outlook с часовым поясом Москвы", () => {
    const [event] = parseIcs(OUTLOOK_INVITE);
    expect(event).toMatchObject({
      uid: "040000008200E00074C5B7101A82E008",
      title: "Архитектурный синк, итоги",
      description: "Повестка:\nвыплаты; лимиты",
      location: "Переговорка «Футбол»",
      start: atLocal("2026-11-03", 600),
      end: atLocal("2026-11-03", 690),
      organizerEmail: "demo01@example.invalid",
      sequence: 2,
      cancelled: false,
    });
    expect(event.attendeeEmails).toEqual(["demo02@example.invalid", "football@rooms.example.invalid"]);
  });

  it("склеивает перенесённые строки (folding)", () => {
    const folded = OUTLOOK_INVITE.replace("SUMMARY;LANGUAGE=ru-RU:Архитектурный синк\\, итоги", "SUMMARY:Архитектурный\r\n  синк");
    expect(parseIcs(folded)[0].title).toBe("Архитектурный синк");
  });

  it("понимает UTC и длительность вместо DTEND", () => {
    const ics = ["BEGIN:VEVENT", "UID:x1", "SUMMARY:Созвон", "DTSTART:20261103T070000Z", "DURATION:PT45M", "END:VEVENT"].join("\n");
    const [event] = parseIcs(ics);
    expect(event.start).toBe(Date.UTC(2026, 10, 3, 7, 0));
    expect(event.end).toBe(Date.UTC(2026, 10, 3, 7, 45));
  });

  it("распознаёт отмену и пропускает события на весь день", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "METHOD:CANCEL",
      "BEGIN:VEVENT",
      "UID:c1",
      "SUMMARY:Отменённая",
      "DTSTART:20261103T070000Z",
      "DTEND:20261103T080000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:allday",
      "SUMMARY:Отпуск",
      "DTSTART;VALUE=DATE:20261104",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const events = parseIcs(ics);
    expect(events).toHaveLength(1);
    expect(events[0].cancelled).toBe(true);
  });

  it("возвращает пустой список для мусора", () => {
    expect(parseIcs("не календарь")).toEqual([]);
  });

  it("читает собственные приглашения хаба без потерь (round-trip)", () => {
    const event = {
      uid: "b-1",
      title: "Планерка; итоги, план",
      description: "Строка\nдва",
      location: "«Футбол», 3 этаж",
      start: Date.UTC(2026, 10, 3, 7, 0),
      end: Date.UTC(2026, 10, 3, 8, 0),
      organizer: { name: "Анна", email: "anna@example.invalid" },
      attendees: [{ name: "Дмитрий", email: "d@example.invalid" }],
    };
    const [parsed] = parseIcs(buildIcs(event, 0));
    expect(parsed).toMatchObject({
      uid: "b-1@hub.example.invalid",
      title: event.title,
      description: event.description,
      location: event.location,
      start: event.start,
      end: event.end,
      organizerEmail: "anna@example.invalid",
      attendeeEmails: ["d@example.invalid"],
      cancelled: false,
    });
    expect(parseIcs(buildIcs(event, 0, "CANCEL"))[0].cancelled).toBe(true);
  });
});

describe("parseIcs: недоверенный ввод", () => {
  const event = (lines: string[]) =>
    ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "DTSTART:20261103T070000Z", "DTEND:20261103T080000Z", ...lines, "END:VEVENT", "END:VCALENDAR"].join("\r\n");

  it("событие без UID не получает угадываемый идентификатор", () => {
    expect(parseIcs(event(["SUMMARY:Без UID"]))[0].uid).toBe("");
  });

  it("убирает управляющие символы и обрезает слишком длинные поля", () => {
    const [parsed] = parseIcs(event(["UID:x", "SUMMARY:Синк\u0007\u001b[31m", `DESCRIPTION:${"а".repeat(5000)}`]));
    expect(parsed.title).toBe("Синк[31m");
    expect(parsed.description.length).toBeLessThanOrEqual(2000);
  });
});
