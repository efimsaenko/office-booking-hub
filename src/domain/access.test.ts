import { expect, it } from "vitest";
import { permissions } from "./access";
import { signedIdentity } from "./identity";
import { createHmac } from "node:crypto";

it("Руководитель назначает смены только своей команде, отзыв роли закрывает доступ", () => {
  const lead = permissions({id:"lead", appRole:"manager"});
  expect(lead.canAssign("lead")).toBe(true);
  expect(lead.canAssign("other")).toBe(false);
  expect(lead.attendance).toBe(false);
  const employee = permissions({id:"lead", appRole:"employee"});
  expect(employee.canAssign("lead")).toBe(false);
  expect(employee.roomReport).toBe(false);
});
it("Должность HR и роль из формы не повышают права", () => {
  const staff = {id:"hr", appRole:"employee" as const, position:"HR", role:"admin"};
  expect(permissions(staff).attendance).toBe(false);
  expect(permissions({id:"coordinator",appRole:"admin"}).attendance).toBe(true);
});
it("Шлюз отклоняет подмену профиля, зоны или просроченную подпись", () => {
  const now=Date.now(), stamp=String(now), key="test-only".repeat(5);
  const sig=createHmac("sha256",key).update(["hub","staff",stamp,"internal"].join("\n")).digest("hex");
  expect(signedIdentity("staff",stamp,"internal",sig,key,now)?.internal).toBe(true);
  expect(signedIdentity("admin",stamp,"internal",sig,key,now)).toBeNull();
  expect(signedIdentity("staff",stamp,"public",sig,key,now)).toBeNull();
  expect(signedIdentity("staff",stamp,"internal",sig,key,now+31000)).toBeNull();
});
