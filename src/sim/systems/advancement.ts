import { embarked } from "../world/navalOrders";
import { indexUnits } from "../pathing/avoidance";
import { advancedStats, buildingHealthPct, isInfantry, isTank, unitHealthPct, value } from "../data/advances";
import { fxFromInt, type Fixed } from "../math/fixed";
import { lookupStats } from "../pathing/rules";
import { tryGetCombatPathing, type CombatPathingSession } from "../pathing/session";
import type { EconomySession } from "../world/session";

/** Rebuild derived, per-seat catalogue entries on learning or loading only.
 * The save already contains the actual HP, so restoring never heals a unit. */
export function refreshResearch(session: EconomySession,owner:number,unlocked?:string):void{
  const {world,registry}=session;
  const combat=tryGetCombatPathing(world);
  const known=session.researched[owner];
  if(combat){
    const stats=combat.advances[owner]??=new Map();
    stats.clear();
    // No additional catalogue or stat changes for Hearth play.
    if(known?.size && (world.players.age[owner]??1)>1){
      for(const def of [...registry.units,...registry.buildings]){
        const base=lookupStats(registry,def.id);
        stats.set(def.id,advancedStats(registry,known,base));
      }
    }
    combat.combinedArms[owner]=known?.has("tech_a11_mil")?value(registry,"tech_a11_mil"):0;
    combat.compositeArmor[owner]=known?.has("tech_a13_mil")?value(registry,"tech_a13_mil"):0;
  }
  if(!unlocked || !known)return;
  const prior=new Set(known);
  prior.delete(unlocked);
  const e=world.entities, b=world.buildings;
  for(let i=0;i<e.count;i++){
    if((!e.alive[i] && !embarked(e,i)) || e.owner[i]!==owner)continue;
    const type=e.typeIndex[i]!;
    const def=registry.units[type];
    let delta=0;
    if(def){
      const now=unitHealthPct(registry,known,def);
      const old=unitHealthPct(registry,prior,def);
      delta=Math.round(def.hp*now/100)-Math.round(def.hp*old/100);
      if(now!==old && prior.has("tech_crucible_tempered_plate") && def.attack>0 && def.upgrade_line!=="hero_warrior")
        delta=Math.round(delta*(100+value(registry,"tech_crucible_tempered_plate"))/100);
    }
    if(unlocked==="tech_crucible_tempered_plate" && world.match.hpBonusApplied[i]){
      const troop=def??registry.mercenaries[type-registry.units.length];
      if(troop && troop.attack>0 && def?.upgrade_line!=="hero_warrior")
        delta+=Math.round(e.hpMax[i]!*value(registry,unlocked)/100);
    }
    if(delta>0){e.hpMax[i]=e.hpMax[i]!+delta;e.hp[i]=e.hp[i]!+delta;}
  }
  for(let i=0;i<b.count;i++){
    if(!b.alive[i] || b.owner[i]!==owner)continue;
    const def=registry.buildings[b.typeIndex[i]!];
    if(!def)continue;
    const change=buildingHealthPct(registry,known,def)-buildingHealthPct(registry,prior,def);
    if(change<=0)continue;
    const extra=Math.round(def.hp*change/100);
    b.hpMax[i]=b.hpMax[i]!+extra;
    b.hp[i]=b.hp[i]!+(session.buildingComplete[i]?extra:Math.trunc(extra*b.buildProgress[i]!/fxFromInt(1)));
  }
}

const formations=new WeakMap<CombatPathingSession,{tick:number,index:ReturnType<typeof indexUnits>}>();

// Test proximity on a shot, not every tick. The fast path is two seat reads
// unless either side has actually researched a situational modifier.
export function situationalDamage(session:CombatPathingSession, attacker:number,target:number,building:boolean,dmg:Fixed):Fixed{
  const e=session.world.entities;
  const owner=e.owner[attacker]!;
  const bonus=session.combinedArms[owner]!;
  const armor=building?0:session.compositeArmor[e.owner[target]!]!;
  if(!bonus && !armor)return dmg;
  const troop=session.registry.units[e.typeIndex[attacker]!];
  if(!troop)return dmg;
  if(armor && (troop.damage_class==="explosive_aoe" || troop.damage_class==="anti_armor")){
    const victim=session.registry.units[e.typeIndex[target]!];
    if(victim && isTank(victim))dmg=Math.round(dmg*(100+armor)/100);
  }
  if(!bonus || (!isTank(troop) && !isInfantry(troop)))return dmg;
  const needed=isTank(troop)?isInfantry:isTank;
  const radius=fxFromInt(8);
  const x=e.posX[attacker]!,y=e.posY[attacker]!;
  let formation=formations.get(session);
  if(formation?.tick!==session.world.tick) {
    formation={tick:session.world.tick,index:indexUnits(session.world)};
    formations.set(session,formation);
  }
  const nearby=formation.index;
  const supports=(i:number)=>{
    if(!e.alive[i] || e.owner[i]!==owner || i===attacker)return false;
    const other=session.registry.units[e.typeIndex[i]!];
    return !!other && needed(other) && (e.posX[i]!-x)**2+(e.posY[i]!-y)**2<=radius*radius;
  };
  if(!nearby){
    for(let i=0;i<e.count;i++)if(supports(i))return Math.round(dmg*(100+bonus)/100);
    return dmg;
  }
  const tx=x>>16,ty=y>>16;
  for(let row=Math.max(0,ty-8);row<=Math.min(nearby.height-1,ty+8);row++){
    for(let col=Math.max(0,tx-8);col<=Math.min(nearby.width-1,tx+8);col++){
      for(let n=nearby.heads[row*nearby.width+col]!;n>0;n=nearby.next[n-1]!){
        if(supports(n-1))return Math.round(dmg*(100+bonus)/100);
      }
    }
  }
  return dmg;
}
