import {expect,it} from "vitest";
import {EntityFlag} from "../../sim/worldState";
import {SCALE} from "../../sim/math/fixed";
import type {SnapshotEntity} from "../types";
import {confirmedStatusReceipt} from "./confirmedStatusReceipt";
it("exact owner-only native status application may show own translucent source; never another observer or missing visible lineage",()=>{
 const a:SnapshotEntity={slot:1,owner:0,typeIndex:10,posX:3*SCALE,posY:3*SCALE,facing:0,hp:100,hpMax:100,flags:EntityFlag.Alive|EntityFlag.Stealthed};
 const b={...a,slot:2,owner:1,typeIndex:20,posX:4*SCALE,flags:EntityFlag.Alive};
 expect(confirmedStatusReceipt(a,a,b,b,1,2,0)).toBe(true);
 expect(confirmedStatusReceipt(a,a,b,b,1,2,1)).toBe(false);
 expect(confirmedStatusReceipt(a,a,b,b,1,3,0)).toBe(false);
 expect(confirmedStatusReceipt(a,a,b,{...b,typeIndex:21},1,2,0)).toBe(false);
 expect(confirmedStatusReceipt(a,a,b,{...b,flags:EntityFlag.Alive|EntityFlag.Stealthed},1,2,0)).toBe(false);
 expect(confirmedStatusReceipt(undefined,a,b,b,1,2,0)).toBe(false);
});
