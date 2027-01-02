/** Exact late-era contact-only visual motifs and Hound's neutral small mark.
 * Only admitted visible receiver events; no source release or travel, weapon
 * systems, beam extension, actual damage, status, or physical displacement. */
import type {InteractionOutcome,InteractionRecipe} from "./interactionArt";
import type {ParticlePool,RibbonKind} from "./particles";
export const ADVANCED_CONTACT_SIGNATURES=Object.freeze({
  scout_hound:["Hound Paw Crest","Twin Ear Flecks"],
  stealth_fighter:["Muted Facet Stamp","Invisible-Edge Receipt"],
  stealth_gunship:["Silent Panel Crease","Sable Mist Stitch"],
  rail_sniper:["Rail-Violet Slit","Neural Bead Extinction"],
  de_aa_squad:["Directed-Energy Contact Fan","Cooled Facet Line"],
  rail_lance_inf:["Lance Iris Stamp","Phase-Edge Crumbs"],
  phase_sniper:["Phase Aperture Nick","Ghost-Facet Residue"],
} as const);
export type AdvancedContactId=keyof typeof ADVANCED_CONTACT_SIGNATURES;
export function isAdvancedContact(id:string):id is AdvancedContactId{return Object.hasOwn(ADVANCED_CONTACT_SIGNATURES,id);}
export function paintAdvancedContact(pool:ParticlePool,low:boolean,id:AdvancedContactId,r:InteractionRecipe,
    x:number,y:number,z:number,nx:number,nz:number,severity:number,outcome:InteractionOutcome,seed:number){
  const loss=Math.max(0,Math.min(1,severity)),gone=outcome!=="survives";if(!gone&&loss<=0)return;
  const s=r.scale*(.83+.24*loss),side=seed&1?1:-1,tx=-nz*side,tz=nx*side;
  const soft=r.receiver==="soft"||r.receiver==="mounted",field=r.receiver==="field",wet=r.receiver==="wet",earth=r.receiver==="earth";
  const py=earth?.105:y;
  const mark=(kind:RibbonKind,a:number,b:number,h:number,A:number,B:number,H:number,p:number)=>
    pool.ribbon(kind,x+(nx*a+tx*b)*s,(kind==="wake"?.11:py)+h*s,z+(nz*a+tz*b)*s,
    x+(nx*A+tx*B)*s,(kind==="wake"?.11:py)+H*s,z+(nz*A+tz*B)*s,p*s);
  const scatter=(kind:Parameters<ParticlePool["scatter"]>[0],h:number,count:number,st:number,p:number,turn:number)=>
    pool.scatter(kind,x,py+h*s,z,nx*.65+tx*turn,nz*.65+tz*turn,count,seed+st,p*s);
  // For aerial and energy recipients, finish stays at the observed surface,
  // not a fabricated ground mark beneath an airborne/floating model.
  const finishY=r.receiver==="aerial"||field?py:wet?.11:r.receiver==="hard"||r.receiver==="timber"||r.receiver==="masonry"?py*.72:.075;
  const settle=(kind:Parameters<ParticlePool["scatter"]>[0],n:number,st:number,p:number)=>
    pool.scatter(kind,x,finishY,z,nx*.31-tx*.22,nz*.31-tz*.22,n,seed+st,p*s);
  switch(id){
    case "scout_hound":
      // Hound Paw Crest: a low uneven neutral scallop; Twin Ear Flecks fold.
      mark("scree",.01,-.21,.06,.12,-.04,.17,.76);
      if(!low){mark("scree",.12,-.04,.17,.06,.20,.045,.58);mark("scree",.015,-.10,.025,.11,.14,.045,.32);}
      scatter(soft?"fibre":r.chips,.03,low?1:2,5,.65,.36);
      scatter(r.cloud,.02,1,23,.57,-.41);
      settle(r.finish,gone&&!low?2:1,53,gone?.91:.48);
      return;
    case "stealth_fighter":
      // Muted Facet Stamp: broad sloped neutral face. Invisible-Edge
      // Receipt: adjacent dark low edge, recognizable without tiny filament.
      mark(soft?"scree":"glint",.04,-.24,.15,.13,.04,.27,.72);
      mark(wet?"wake":"scree",.035,.05,.01,.16,.30,.015,.79);
      if(!low)mark(soft?"scree":"filament",.13,.04,.27,.16,.23,.055,.69);
      scatter(r.chips,.035,low?1:2,13,.63,-.31);
      scatter(r.cloud,.025,1,41,.52,.24);
      if(!low)settle(r.finish,gone?2:1,71,gone?.92:.46);
      return;
    case "stealth_gunship":
      // Silent Panel Crease: extended diagonal panel edge. Sable Mist
      // Stitch: contrasting narrow, long, dark diagonal below it.
      mark(soft?"scree":"glint",.015,-.36,.26,.17,.31,-.06,.78);
      mark(wet?"wake":"scree",.09,-.29,.005,.23,.28,.125,.86);
      if(!low)mark(soft?"scree":"violet",.07,-.23,.20,.19,.21,-.055,.50);
      scatter(r.chips,.045,low?1:2,19,.72,.34);
      scatter(field?"ion":soft?r.cloud:"soot",.045,1,43,.49,-.27);
      if(!low)settle(r.finish,gone?2:1,73,gone?.96:.50);
      return;
    case "rail_sniper":
      // Rail-Violet Slit: tall local violet slit. Neural Bead Extinction:
      // small separated points with visibly unequal extents, not a phase corner.
      mark("violet",.04,-.035,-.09,.04,-.035,.31,.92);
      mark("pulse",.10,.14,.07,.10,.19,.105,.76);
      if(!low)mark("pulse",.10,.25,.035,.10,.28,.055,.43);
      scatter(field?"ion":r.chips,.04,low?1:2,7,.60,.24);
      scatter("violetGlow",.05,1,29,.28,-.38);
      if(!low)settle(field?"ion":r.finish,gone?2:1,59,gone?.85:.43);
      return;
    case "de_aa_squad":
      // Directed-Energy Contact Fan: compact local fan, no connecting beam.
      mark("pulse",.025,-.19,.065,.13,.005,.19,.73);
      if(!low){
        mark("filament",.025,-.16,.045,.19,.11,.14,.57);
        mark("filament",.06,-.06,.01,.15,.21,.065,.45);
      }
      scatter(field?"ion":r.chips,.045,low?1:2,17,.75,-.39);
      scatter(field?"halo":"flash",.04,1,37,.44,.26);
      settle(field?"ion":r.finish,gone&&!low?2:1,67,gone?.98:.53);
      return;
    case "rail_lance_inf":
      // Lance Iris Stamp: a tiny angular three-sided aperture at contact.
      mark("violet",.02,-.16,.09,.13,.04,.22,.93);
      if(!low){
        mark("filament",.13,.04,.22,.11,.22,.025,.70);
        mark("pulse",.11,.22,.025,.02,-.16,.09,.52);
      }
      scatter(field?"ion":r.chips,.055,low?1:2,23,.82,.39);
      scatter("violetGlow",.03,1,47,.42,-.33);
      settle(field?"ion":r.finish,gone&&!low?2:1,83,gone?1.03:.59);
      return;
    case "phase_sniper":
      // Phase Aperture Nick: open corner, not Rail's upright slit. Ghost
      // Facet Residue: a spatially separated, translucent offset corner.
      mark("violet",.025,-.24,.07,.125,-.04,.25,.81);
      mark("pulse",.16,.025,.08,.19,.28,.08,.72);
      if(!low){
        mark("violet",.125,-.04,.25,.125,-.04,.015,.72);
        mark("filament",.19,.28,.08,.19,.28,.23,.70);
      }
      scatter(field?"ion":r.chips,.035,low?1:2,11,.59,-.34);
      scatter("violetGlow",.055,1,31,.27,.25);
      if(!low)settle(field?"ion":r.finish,1,61,gone?.84:.40);
      return;
  }
}
