import {createHmac,timingSafeEqual} from "node:crypto";

// Внутренний шлюз формирует подпись после входа в корпоративную систему.
export function signedIdentity(id:string,stamp:string,zone:string,signature:string,key:string,now:number){
 if(key.length<32||!/^[-\w.]{1,80}$/.test(id)||!/^\d{13}$/.test(stamp)||Math.abs(now-Number(stamp))>30000||
 !["public","internal"].includes(zone)||!/^[a-f0-9]{64}$/.test(signature))return null;
 const digest=createHmac("sha256",key).update(["hub",id,stamp,zone].join("\n")).digest();
 return timingSafeEqual(digest,Buffer.from(signature,"hex"))?{id,internal:zone==="internal"}:null;
}
