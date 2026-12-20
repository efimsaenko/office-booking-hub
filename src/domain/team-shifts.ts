import { permissions } from "./access";

// Демонстрационное распределение открытых рабочих мест по отделам.
const pools: Record<string, [string, string, number, number]> = {
  dev: ["f7","П",1,6], product: ["f7","П",7,9], qa: ["f7","П",10,12],
  hr: ["f7","П",13,14], finance: ["f7","П",15,16], support: ["f7","П",17,18],
  marketing: ["f7","П",19,20], compliance: ["f7","П",21,22], aho: ["f7","П",23,24],
  devops: ["f8","В",1,5], infosec: ["f8","В",6,10], itsupport: ["f8","В",11,15],
  legal: ["f8","В",16,20], management: ["f8","В",21,24],
  partners: ["m7","М",1,8], gr: ["m7","М",9,16], mskoffice: ["m7","М",17,24],
};

type Team = { id: string; floorId: string; headId: string | null };
type Desk = { floorId: string; label: string; isActive: boolean };
type Head = Parameters<typeof permissions>[0] & { departmentId: string };

export function leadsTeam(user: Head, team: Team) {
  return user.departmentId === team.id && permissions(user).canAssign(team.headId);
}

export function teamDesk(team: Team, desk: Desk) {
  if (!desk.isActive || !Object.hasOwn(pools, team.id)) return false;
  const [floor, prefix, first, last] = pools[team.id];
  const n = Number(desk.label.slice(-2));
  return floor === team.floorId && floor === desk.floorId && n >= first && n <= last
    && desk.label === prefix + "-" + String(n).padStart(2, "0");
}

export function allowsShift(user: Head, team: Team, person: {departmentId: string}, desk: Desk) {
  return leadsTeam(user, team) && person.departmentId === team.id && teamDesk(team, desk);
}
