import type { ContactProfile, Surface } from "../combatArt";
import type { BuildingDebris, DebrisMaterial } from "./debris";
import { Flight } from "./flightBatch";
import type { ParticlePool } from "./particles";

export type Exposure = Flight | "local" | "flash" | "beam" | "fork" | "rim" | "wake" | "burst";

/** Distinguish the emitted shape from the material response. A powered
 * infantryman, a walker and a field emitter may share a profile without
 * sharing a silhouette. This never confers an attack. */
export function exposureFor(id:string, profile:ContactProfile):Exposure {
  switch(profile){
    case "arrow": return id==="heavy_crossbow" ? Flight.Bolt : Flight.Arrow;
    case "stone": return Flight.Stone;
    case "rocket": return Flight.Rocket;
    case "air": return id==="orbital_gunship" || id==="void_interceptor" || id==="merc_void_corsair"
      ? Flight.Pulse : id==="attack_heli" || id==="stealth_gunship" ? Flight.Rocket : "flash";
    case "naval": return "wake";
    case "aa": return id==="mobile_sam" || id==="manpads_squad" || id==="sam_site" ? Flight.Rocket : "burst";
    case "powder":
    case "rifle": return "flash";
    case "shell": return Flight.Ember;
    case "burst": return id==="orbital_bomber" ? Flight.Plasma : "burst";
    case "energy":
      switch(id){
        case "swarm_titan": case "drone_carrier": return Flight.Swarm;
        case "stellar_siege_titan": return Flight.Titan;
        case "plasma_artillery": case "plasma_sea_fortress": return Flight.Plasma;
        case "rail_sniper": case "phase_sniper": case "railgun_cruiser": case "railgun_tank":
        case "rail_lance_inf": case "relativistic_cannon": case "laser_point_defense":
        case "de_aa_squad": case "laser_aa_walker": case "laser_tower": case "aa_mech": return "beam";
        case "singularity_colossus": return "fork";
        case "singularity_avatar": case "hero_a18": return "rim";
        default: return Flight.Pulse;
      }
    default: return "local";
  }
}

export function rubbleFor(surface:Surface):DebrisMaterial {
  if(surface==="wood" || surface==="woodHull")return "wood";
  if(surface==="stone" || surface==="concrete" || surface==="earth")return "stone";
  return "metal";
}

/** One damage response, at the observed contact. Severity is the measured
 * loss of health on that target. It never infers a stun or a second hit.
 * Normal points back out from the receiving surface, in world space. */
export function surfaceContact(p:ParticlePool, debris:BuildingDebris, low:boolean,
    profile:ContactProfile, surface:Surface, x:number,y:number,z:number, nx:number,nz:number,
    severity:number, seed:number, violet=false):void {
  const stone=profile==="stone";
  const heavy=stone || profile==="ram" || profile==="shell" || profile==="rocket";
  const light=profile==="rifle" || profile==="powder" || profile==="arrow" || profile==="aa";
  const force=(light?.62:heavy?1.24:.92)+Math.min(.35,severity*.6);
  const count=low?1:heavy?4:light?1:2;
  const glow=profile==="energy";
  const prism=violet?"violetGlow":"plasma";
  // A glancing edge catches the light just above the guard. Keep it
  // attached to confirmed, close contacts, visible even over a saddle.
  if ((profile==="blade" || profile==="pierce") &&
      (surface==="guard" || surface==="mounted" || surface==="armor")) {
    const tip=y+(surface==="mounted"?.35:.27);
    const dx=nz*((seed&1)?.24:-.24), dz=-nx*((seed&1)?.24:-.24);
    p.ribbon("glint",x-dx*.75,tip-.24,z-dz*.75,x+dx,tip+.32,z+dz,1);
    p.ribbon("streak",x+dx,tip-.07,z+dz,x-dx,tip+.15,z-dz,1.18);
  }
  if(surface==="energy"){
    // A thin ring and a few edge filaments, no masonry or burning timber.
    p.scatter("halo",x,y,z,nx,nz,1,seed,heavy?1.75:1.03);
    p.scatter(prism,x,y,z,nx,nz,1,seed+1,.82*force);
    p.scatter("ion",x,y,z,nx,nz,count,seed,.81*force);
    return;
  }
  if(glow) {
    p.scatter(prism,x,y,z,nx,nz,1,seed,1.06*force);
    if(!low)p.scatter("ion",x,y,z,nx,nz,2,seed,.84);
  }
  const wet=surface==="water" || surface==="metalHull" || surface==="woodHull" || surface==="sub";
  if(wet){
    const shelf=.37*force;
    p.ribbon("wake",x-nz*shelf,.098,z+nx*shelf,x+nz*shelf,.098,z-nx*shelf,1.43*force);
    p.scatter("spray",x,.16,z,nx,nz,low?2:4,seed,force);
    if(surface==="sub" || surface==="water")return;
  }
  switch(surface){
    case "earth":
      p.scatter("grit",x,.088,z,nx,nz,count+1,seed,force);
      p.spawn("chaff",x,.18,z,count,.18);
      break;
    case "wood": case "woodHull":
      p.scatter("wood",x,y,z,nx,nz,count+1,seed,force);
      if(!glow)p.scatter("powder",x,y,z,nx,nz,1,seed,.78*force);
      if(heavy)debris.chips(x,y,z,nx,nz,low?1:3,seed,"wood");
      break;
    case "stone": case "concrete": {
      const concrete=surface==="concrete";
      if(heavy && !stone && profile!=="ram")p.scatter("flash",x,y,z,nx,nz,1,seed,1.38);
      p.scatter(concrete?"chalk":"powder",x,y,z,nx,nz,heavy&&!low?3:1,seed,force);
      p.scatter("mortar",x,y,z,nx,nz,count,seed,concrete?.79*force:force);
      if(heavy){
        p.scatter("grit",x,.096,z,nx,nz,count,seed,1.32);
        // The visible cobble sheds its own fragments as it vanishes.
        if(!stone)debris.chips(x,y,z,nx,nz,low?1:3,seed,"stone");
      }
      break;
    }
    case "cloth": case "mounted":
      p.scatter("fibre",x,y,z,-nx,-nz,count+1,seed,force);
      if(!glow)p.scatter("powder",x,y,z,nx,nz,1,seed,.65*force);
      if(surface==="mounted")p.scatter("grit",x,.08,z,nx,nz,count,seed,.95);
      break;
    case "guard":
      p.scatter("fibre",x,y,z,-nx,-nz,1,seed,.74);
      p.scatter("fleck",x,y,z,nx,nz,count,seed,.72*force);
      break;
    default: {
      const armor=surface==="armor";
      p.scatter("alloy",x,y,z,nx,nz,count,seed,armor?.68*force:force);
      if(!glow)p.scatter("slag",x,y,z,nx,nz,light?1:count+1,seed,light?.61:force);
      if(heavy || severity>.33 && !light){
        p.scatter("soot",x,y,z,nx,nz,1,seed,surface==="air"?.83:1.36);
        if(heavy && !stone)p.scatter("flash",x,y,z,nx,nz,1,seed,1.17);
      }
    }
  }
}
