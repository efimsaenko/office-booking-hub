import { expect, it } from "vitest";
import { allowsShift, teamDesk } from "./team-shifts";

const head = {id:"lead", departmentId:"dev", appRole:"manager" as const};
const team = {id:"dev", headId:"lead", floorId:"f7"};
const desk = {floorId:"f7", label:"П-06", isActive:true};
const person = {departmentId:"dev"};

it("Смена требует полномочий главы именно этого отдела", () => {
  expect(allowsShift(head, team, person, desk)).toBe(true);
  expect(allowsShift({...head,appRole:"employee"}, team, person, desk)).toBe(false);
  expect(allowsShift({...head,id:"another"}, team, person, desk)).toBe(false);
  expect(allowsShift({...head,departmentId:"qa"}, team, person, desk)).toBe(false);
  expect(allowsShift(head, team, {departmentId:"qa"}, desk)).toBe(false);
});

it("Закрытые места, соседний отдел, другой город и неизвестный отдел недоступны", () => {
  expect(teamDesk(team, {...desk,isActive:false})).toBe(false);
  expect(teamDesk(team, {...desk,label:"П-07"})).toBe(false);
  expect(teamDesk(team, {...desk,floorId:"m7"})).toBe(false);
  expect(teamDesk({...team,id:"unknown"},desk)).toBe(false);
  expect(teamDesk({...team,id:"product"},desk)).toBe(false);
});
