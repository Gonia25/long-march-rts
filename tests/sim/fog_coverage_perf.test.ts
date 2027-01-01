import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createSimWorld} from "../../src/sim/worldState";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../src/sim/pathing/session";
import {stepFog,maxVisibleElevation} from "../../src/sim/systems/fog";
import {FX_HALF,fxFromInt} from "../../src/sim/math/fixed";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync('docs/GAME_DESIGN_DOCUMENT.md','utf8'),buildPlan:readFileSync('docs/BUILD_PLAN.md','utf8')};

describe("exact dense fog geometry",()=>{
 it("matches a brute per-tile oracle across all centered phases, map borders, fractional motion, deaths and terrain edits",()=>{
  const world=createSimWorld({seed:345,playerCount:2,registry});
  const session=attachCombatPathing(world,registry,{width:96,height:96,docs});
  const {grid}=session;const {entities:e,buildings:b}=world;
  for(let i=0;i<grid.elevation.length;i++)grid.elevation[i]=(i*37+(i>>>7))%4;
  const kinds=["civilian","clubman","rock_slinger","trail_scout","singularity_avatar","singularity_colossus","recon_jeep","trench_rifleman"];
  for(let i=0;i<220;i++){
   const x=(i*17)%96*65536+(i&1?FX_HALF:0),y=(i*31)%96*65536+(i&2?FX_HALF:0);
   expect(spawnCatalogUnit(session,{owner:i%2,contentId:kinds[i%kinds.length]!,x,y})).toBeGreaterThanOrEqual(0);
  }
  spawnCatalogBuilding(session,{owner:0,contentId:"home_base",tileX:2,tileY:1});
  spawnCatalogBuilding(session,{owner:1,contentId:"watchtower",tileX:93,tileY:93});
  const expected=session.fog.slice(0,2).map(p=>p.slice());
  const detection=session.detectors.slice(0,2).map(p=>p.slice());
  const stamp=(plane:Uint8Array,cx:number,cy:number,radius:number,value:number)=>{
   if(radius<=0)return;const maxElevation=maxVisibleElevation(session,cx,cy),r2=radius*radius;
   for(let y=0;y<grid.height;y++)for(let x=0;x<grid.width;x++){
    const i=y*grid.width+x,dx=x*65536+FX_HALF-cx,dy=y*65536+FX_HALF-cy;
    if(grid.elevation[i]!<=maxElevation&&dx*dx+dy*dy<=r2)plane[i]=value;
   }
  };
  for(let pass=0;pass<5;pass++){
   if(pass===1){for(let i=0;i<e.count;i+=5){e.posX[i]=e.posX[i]!+7000;e.posY[i]=e.posY[i]!+10013;}}
   if(pass===2){grid.elevation[2]=3;grid.elevation[15]=0;for(let i=3;i<e.count;i+=11)e.alive[i]=0;}
   // Invalid scenario elevation values force the exact scalar fallback;
   // restoring them must rebuild every word before packed stamps resume.
   if(pass===3){grid.elevation[250]=-1;grid.elevation[991]=4;}
   if(pass===4){grid.elevation[250]=1;grid.elevation[991]=2;}
   for(let p=0;p<2;p++){for(let i=0;i<expected[p]!.length;i++)if(expected[p]![i]===2)expected[p]![i]=1;detection[p]!.fill(0);}
   for(let i=0;i<e.count;i++){
    if(!e.alive[i])continue;const stats=session.statsForSlot(i),p=e.owner[i]!,x=e.posX[i]!,y=e.posY[i]!;if(!stats)continue;
    stamp(expected[p]!,x,y,stats.visionFx+(grid.elevationAt(x>>16,y>>16)>0?session.rules.highGround.downhillRangeBonusFx:0),2);
    stamp(detection[p]!,x,y,stats.detectionFx,1);
   }
   for(let i=0;i<b.count;i++){
    if(!b.alive[i])continue;const stats=session.buildingStats(i),p=b.owner[i]!;if(!stats)continue;
    const x=fxFromInt(b.tileX[i]!)+(fxFromInt(stats.footprintW)>>1),y=fxFromInt(b.tileY[i]!)+(fxFromInt(stats.footprintH)>>1);
    stamp(expected[p]!,x,y,stats.id==="home_base"?fxFromInt(15):stats.visionFx>0?stats.visionFx:stats.detectionFx,2);
    stamp(detection[p]!,x,y,stats.detectionFx,1);
   }
   stepFog(world);
   for(let p=0;p<2;p++){expect(session.fog[p]).toEqual(expected[p]);expect(session.detectors[p]).toEqual(detection[p]);}
  }
 });
});
