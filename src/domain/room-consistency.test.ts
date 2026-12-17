import {expect,it} from "vitest";
import {SPB_ROOMS} from "./spb-floor";
import {MOSCOW_ROOMS,moscowRoomCatalog} from "./moscow-floor";
import {ROOMS} from "../db/seed-data/office";
import {DatabaseSync} from "node:sqlite";
import {existsSync} from "node:fs";

const rooms=[...SPB_ROOMS,...ROOMS.filter(r=>Object.hasOwn(MOSCOW_ROOMS,r.id)).map(moscowRoomCatalog)];
it("в планах 5 московских и 7 петербургских комнат, без снятых объектов",()=>{
 expect(new Set(rooms.map(r=>r.id)).size).toBe(12);
 expect(rooms.filter(r=>r.floorId==="m7")).toHaveLength(5);
 expect(rooms.map(r=>r.name).join()).not.toMatch(/Кедр|Сосна|Скалолазание/);
});
for(const file of ["data/hub.db","data/e2e.db"])it.runIf(existsSync(file))("реестр и активные строки "+file,()=>{
 const db=new DatabaseSync(file,{readOnly:true});
 try{
 const actual=db.prepare("SELECT id,name,floor_id,capacity,kind,rect FROM rooms WHERE is_active=1").all();
 expect(actual).toHaveLength(rooms.length);
 for(const room of rooms){
 const row=actual.find(x=>x.id===room.id);
 expect(row).toMatchObject({name:room.name,capacity:room.capacity,floor_id:room.floorId,kind:room.kind});
 expect(JSON.parse(String(row?.rect))).toEqual(MOSCOW_ROOMS[room.id as keyof typeof MOSCOW_ROOMS]?.bounds??room.rect);
 }
 }finally{db.close()}
});
