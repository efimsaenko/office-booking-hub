import {useMemo} from "react";
import {buildWest,westDefaults} from "@/domain/spb-floor";
import type {useOffice} from "@/features/shell/office-context";
import {project,floorDrawing} from "@/domain/spb-drawing";

function usePlan(id: string) {
  return useMemo(()=>floorDrawing(id,buildWest(westDefaults)),[id]);
}

export function useWestMap({ floors, departments, rooms, people, desks, printers }: ReturnType<typeof useOffice>) {
  const f1 = usePlan("f1");
  const f7 = usePlan("f7");
  const f8 = usePlan("f8");
  return useMemo(() => {
    const plans = new Map([["f1", f1], ["f7", f7], ["f8", f8]]);
    const teams = new Map([...f1.teams, ...f7.teams, ...f8.teams]);
    const mappedPeople = people.map(person => {
      const b = plans.get(person.floorId)?.blocks.find(b => b.seats && b.seats.some(s => s.x === person.deskX && s.y === person.deskY));
      const seat = b && project({ x: person.deskX, y: person.deskY }, b.base, b.box);
      return seat ? { ...person, deskX: seat.x, deskY: seat.y } : person;
    });
    const mappedRooms = rooms.map(room => {
      const match = plans.get(room.floorId)?.rooms.get(room.id);
      return match ? { ...room, rect: match } : room;
    });
    const mappedTeams = departments.map(team => {
      const match = teams.get(team.id);
      return match ? { ...team, zone: match.zone } : team;
    });
    return {
      desks: desks.map(d => {
        const b = plans.get(d.floorId)?.blocks.find(b => b.id === "open");
        return b ? { ...d, ...project(d, b.base, b.box) } : d;
      }),
      printers: printers.map(p => {
        const b = plans.get(p.floorId)?.blocks.find(b => b.id === "open" && p.x < 100);
        return b ? { ...p, ...project(p, b.base, b.box) } : p;
      }),
      plans, rooms: mappedRooms, people: mappedPeople, departments: mappedTeams,
      floors: floors.map(f => ({ ...f, layout: plans.get(f.id)?.upperLayout ?? f.layout })),
      roomsById: new Map(mappedRooms.map(r => [r.id, r])),
      peopleById: new Map(mappedPeople.map(p => [p.id, p])),
      departmentsById: new Map(mappedTeams.map(d => [d.id, d])),
    };
  }, [f1, f7, f8, floors, rooms, people, departments, desks, printers]);
}


