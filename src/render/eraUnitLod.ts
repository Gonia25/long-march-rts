import type { LodTier } from "./types";

/** An era army's painted mesh is selected by its real pixel footprint, not
 * the terrain tier. A 20-triangle distance proxy is only appropriate once
 * the actor is tiny or the explicit triangle allowance is exhausted. */
export interface EraUnitLodBatch {
  id:string;
  count:number;
  triangles:Readonly<Record<LodTier,number>>;
  previous:LodTier;
}
const tiers:readonly LodTier[]=["strategic","combat","close"];
function phase(id:string):number {
  // Spread rare actual mesh changes across archetypes, not all armies at
  // one camera threshold. Stable across pan, replay, ownership and device.
  let h=0;
  for(let i=0;i<id.length;i++)h=(Math.imul(h,31)+id.charCodeAt(i))|0;
  return ((h>>>0)%17-8)*.16;
}
function ideal(batch:EraUnitLodBatch,px:number):LodTier {
  const offset=phase(batch.id);
  const near=38+offset+(batch.previous==="close"?-1.5:1.5);
  const far=11+offset+(batch.previous==="strategic"?1.4:-1.4);
  if(px>=near)return "close";
  return px>=far?"combat":"strategic";
}

/** Spend the triangle allowance on existing paint/art before expensive
 * inspection geometry. Lower only as many batches as needed, and retain
 * the prior selection when small count / pixel fluctuations straddle a cut.
 * Costs count visible instances, not simulation population. No new draws. */
export function eraUnitLods(batches:readonly EraUnitLodBatch[],pixelsPerTile:number,allowance:number):Map<string,LodTier> {
  const result=new Map<string,LodTier>();
  let cost=0;
  for(const b of batches){const tier=ideal(b,pixelsPerTile);result.set(b.id,tier);cost+=b.triangles[tier]*b.count;}
  if(cost<=allowance)return result;
  // Most common crowd cuts yield the largest savings. Prefer retaining a
  // recently selected detailed tier when costs are similar. The 5% reserve
  // makes a crowded boundary a little sticky rather than frame-to-frame.
  for(const tier of ["close","combat"] as const){
    const lower=tiers[tiers.indexOf(tier)-1]!;
    const candidates=batches.filter(b=>result.get(b.id)===tier).sort((a,b)=>{
      const save=(c:EraUnitLodBatch)=>(c.triangles[tier]-c.triangles[lower])*c.count*(c.previous===tier?.96:1);
      return save(b)-save(a)||a.id.localeCompare(b.id);
    });
    for(const b of candidates){if(cost<=allowance*.95)break;result.set(b.id,lower);cost-=(b.triangles[tier]-b.triangles[lower])*b.count;}
    if(cost<=allowance*.95)break;
  }
  return result;
}
