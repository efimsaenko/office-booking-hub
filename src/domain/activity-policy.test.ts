import {expect,it} from "vitest";
import {createHmac} from "node:crypto";
import {signedIdentity} from "./identity";
import {denyActivity,visible,sessions,standardActivities,definition} from "./activity-policy";
import {atLocal,HOUR} from "./time";
const a={...standardActivities()[0],date:"2026-12-18",time:"19:00",repeat:"once" as const,visibleFrom:"2026-12-16",visibleTo:"2026-12-19",hours:24};
const start=atLocal(a.date,1140);
it("FR02/03: допустимые границы вместимости",()=>{
 for(const capacity of [5,6,20,21])expect(definition.safeParse({...a,capacity}).success).toBe(capacity===6||capacity===20);
 expect(sessions(a,start)).toEqual([start]);
});
it("FR06: граница ровно за шесть часов",()=>{
 for(const minutes of [361,360,359])expect(!!denyActivity(a,start,start-minutes*60000,false)).toBe(minutes<=360);
});
it("FR15, FR16, NFR05: видимость и окно независимы от клиентской зоны",()=>{
 expect(visible(a,atLocal("2026-12-15",1439))).toBe(false);
 expect(visible(a,atLocal("2026-12-20",0))).toBe(false);
 expect(start).toBe(Date.parse("2026-12-18T16:00:00Z"));
 expect(denyActivity(a,start,start-24*HOUR-1,true)).toContain("не открыта");
 expect(denyActivity(a,start,start-24*HOUR,true)).toBe("");
 expect(denyActivity(a,start,start,true)).toBeTruthy();
});
it("FR20: только подписанный внутренний контур, проверка срока",()=>{
 const key="x".repeat(32),stamp=String(start);
 const sig=createHmac("sha256",key).update(["hub","employee",stamp,"internal"].join("\n")).digest("hex");
 expect(signedIdentity("employee",stamp,"internal",sig,key,start)?.internal).toBe(true);
 expect(signedIdentity("employee",stamp,"public",sig,key,start)).toBeNull();
 expect(signedIdentity("employee",stamp,"internal",sig,key,start+31000)).toBeNull();
 expect(signedIdentity("other",stamp,"internal",sig,key,start)).toBeNull();
});
