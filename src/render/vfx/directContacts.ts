import {terminalFacetSegments} from "./terminalFacetMark";
import {terminalContactSide,visibleTerminalPairCounts,type TerminalContactSide} from "../terminalContactSide";
import { observedSignatureContinuity } from "../signatures/observedSignals";
import { SCALE } from "../../sim/math/fixed";
import { EntityFlag } from "../../sim/worldState";
import { buildingProfile, buildingSurface, confirmedProfile, unitArt, type ContactProfile, type Surface } from "../combatArt";
import type { RenderCatalog, RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";
import { avatarContactSource } from "./avatarEchoEffects";
import { exposureFor, surfaceContact } from "./contactArt";
import { interactionRecipe, paintInteractionAccent } from "./interactionArt";
import { unitSurfaceAnchor, structureSurfaceAnchor, type ContactAnchor } from "./interactionAnchor";
import { isIndividualContact, paintIndividualContact } from "./individualContactArt";
import type { DisplayContactNotice, DisplayArrivalReceipt } from "./displayContact";
import type { BuildingDebris } from "./debris";
import type { Swing } from "./detect";
import type { EraEffects } from "./eraEffects";
import { Flight } from "./flightBatch";
import type {DisplaySurfacePoint} from "./visualContactSurface";
import {machineContactRecipe} from "./machineContactArt";
import type { ParticlePool } from "./particles";

type Actor=SnapshotEntity | SnapshotBuilding;

/** Convert the worker's sparse paired handles into one visible exposure
 * per actual release. A second soldier hitting the same wall gets a second
 * path. The wall itself has just one aggregate HP change to illustrate. */
export class DirectContacts {
  readonly handled = new Set<number>();
  readonly fired = new Set<number>();
  readonly primal = new Map<number,Swing>();
  readonly terminalSides=new Map<number,TerminalContactSide>();
  private terminalCounts=new Map<number,number>();
  private crownFracture(n:DisplaySurfacePoint,seed:number,count:number,radius:number):void {
    const flat=Math.hypot(n.nx,n.nz),ux=flat>.04?-n.nz/flat:1,uz=flat>.04?n.nx/flat:0;
    const vx=n.ny*uz,vy=n.nz*ux-n.nx*uz,vz=-n.ny*ux;
    const phase=(seed%997)*.017,point=(r:number,a:number)=>({x:n.x+.025*n.nx+r*(Math.cos(a)*ux+Math.sin(a)*vx),y:n.y+.025*n.ny+r*Math.sin(a)*vy,z:n.z+.025*n.nz+r*(Math.cos(a)*uz+Math.sin(a)*vz)});
    const root=point(0,0);let used=0;
    for(let i=0;i<3;i++){
      const a=phase+i*2.094+.11*Math.sin(seed+i*7),mid=point(radius*(.49+i*.055),a),tip=point(radius*(.86+.06*Math.sin(seed+i*11)),a+(i%2?.31:-.36));
      this.pool.ribbon("crownFracture",root.x,root.y,root.z,mid.x,mid.y,mid.z,1.05);used++;
      if(used+3-i-1<count){this.pool.ribbon("crownFracture",mid.x,mid.y,mid.z,tip.x,tip.y,tip.z,.74);used++;}
    }
  }
  private readonly bySource = new Map<number,Swing>();
  private readonly spectacleTargets = new Set<number>();

  constructor(private readonly catalog:RenderCatalog, private readonly era:EraEffects,
    private readonly pool:ParticlePool, private readonly rubble:BuildingDebris, private readonly low:boolean){}

  clear():void {
    this.handled.clear();
    this.fired.clear();
    this.primal.clear();
    this.terminalSides.clear();this.terminalCounts.clear();
    this.bySource.clear();
    this.spectacleTargets.clear();
  }

  paint(now:RenderSnapshot, strikes:readonly Swing[],
    previous:ReadonlyMap<number,SnapshotEntity>, current:ReadonlyMap<number,SnapshotEntity>,
    previousSites:ReadonlyMap<number,SnapshotBuilding>, sites:ReadonlyMap<number,SnapshotBuilding>):void {
    const pairs=now.contacts;
    if(!pairs?.length)return;
    this.terminalCounts=visibleTerminalPairCounts(pairs,now.confirmedDeaths);
    for(const s of strikes)if(!this.era.units[s.source.typeIndex])this.bySource.set(s.source.slot,s);
    for(let i=0;i+1<pairs.length;i+=2){
      const from=pairs[i]!, to=pairs[i+1]!;
      if(this.fired.has(from))continue;
      const source=from<0?sites.get(~from):current.get(from);
      const oldSource=from<0?previousSites.get(~from):previous.get(from);
      const victim=to<0?sites.get(~to):current.get(to);
      const old=to<0?previousSites.get(~to):previous.get(to);
      if(!source || !oldSource || !old || source.owner!==oldSource.owner ||
        source.typeIndex!==oldSource.typeIndex || source.owner===old.owner)continue;
      if(victim){
        if(victim.typeIndex!==old.typeIndex || victim.owner!==old.owner ||
           victim.hpMax!==old.hpMax || victim.hp>=old.hp)continue;
      }else if(!(to<0?now.destroyedBuildings?.has(~to):now.confirmedDeaths?.has(to)))continue;
      // Retain the established Hearth choreography, with the actual source.
      if(from>=0 && !this.era.units[source.typeIndex]){
        const swing=this.bySource.get(from);
        if(swing)this.primal.set(to,swing);
        continue;
      }
      this.paintPair(now.tick,from,source,oldSource,to,old,victim);
    }
  }

  private paintPair(tick:number,from:number,source:Actor,oldSource:Actor,to:number,old:Actor,victim:Actor|undefined):void {
    let id:string,profile:ContactProfile,x:number,z:number,y:number,nose:number,side=0;
    const era=this.era, catalog=this.catalog;
    if("tileX" in source){
      const def=catalog.buildings[source.typeIndex];
      if(!def)return;
      id=def.id;
      profile=buildingProfile(id);
      x=source.tileX+def.footprintW*.5;
      z=source.tileY+def.footprintH*.5;
      y=def.footprintW>2?2.36:1.78;
      nose=def.footprintW*.4;
    }else{
      const body=era.units[source.typeIndex];
      if(!body)return;
      id=catalog.unitIdByTypeIndex[source.typeIndex]!;
      profile=confirmedProfile(id);
      x=source.posX/SCALE;
      z=source.posY/SCALE;
      y=body.body;
      nose=body.nose;
      // Attachment points are local to the gameplay-scale artwork.
      switch(id){
        case "trebuchet": nose=.25; y=3.10; break;
        case "torsion_catapult": nose=.85; y=1.13; break;
        case "shortbowman": case "composite_bow": nose=1.09; y=1.02; side=.16; break;
        case "heavy_crossbow": nose=.83; y=.95; side=.06; break;
        case "horse_archer": nose=.81; y=1.32; side=.13; break;
        case "fleet_carrier": case "supercarrier": case "drone_carrier":
          nose=1.03; y=id==="supercarrier"?.72:.68; side=.15; break;
        case "rocket_artillery": nose=.12; y=1.27; break;
        case "field_cannon": nose=.69; y=.94; break;
        case "heavy_howitzer": nose=1.14; y=1.25; break;
        case "assault_marine": nose=.72; y=1.33; side=-.11; break;
        case "plasma_artillery": nose=1.76; y=2.02; break;
        case "combat_walker": nose=.87; y=1.02; side=(tick+from)&1?.58:-.58; break;
        case "stellar_siege_titan": nose=1.15; y=1.20; side=(tick+from)&1?.72:-.72; break;
        case "singularity_colossus": nose=1.34; y=2.03; break;
      }
    }
    let X:number,Y:number,Z:number,surface:Surface;
    const target=victim??old;
    const terminalEligible=!victim&&to>=0&&this.terminalCounts.get(to)===1&&"posX" in target&&
      !(target.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident))&&
      (!("posX" in source)||!(source.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident)));
    const terminalHeading=terminalEligible&&"posX" in target?era.terminalDisplayHeading?.(target):undefined;
    if("tileX" in target){
      const def=catalog.buildings[target.typeIndex];
      if(!def)return;
      X=Math.max(target.tileX,Math.min(x,target.tileX+def.footprintW));
      Z=Math.max(target.tileY,Math.min(z,target.tileY+def.footprintH));
      surface=buildingSurface(def.id,target.ownerAge);
      Y=surface==="earth"?.12:surface==="energy"?1.08:def.footprintW>2?1.23:.82;
    }else{
      const body=era.units[target.typeIndex];
      const targetId=catalog.unitIdByTypeIndex[target.typeIndex]!;
      surface=unitArt(targetId).surface;
      if(targetId==="battering_ram" || targetId==="torsion_catapult" ||
        targetId==="trebuchet" || targetId==="spiked_ram_cart" || targetId==="copper_war_cart")surface="wood";
      const shifted="posX" in old && ((target.posX-old.posX)**2+(target.posY-old.posY)**2)>(SCALE*.5)**2;
      X=(shifted?old.posX:target.posX)/SCALE;
      Z=(shifted?old.posY:target.posY)/SCALE;
      Y=body?.body??.89;
      const fraction=Math.min(.45,(body?.girth??.22)/(Math.hypot(x-X,z-Z)||1));
      X+=(x-X)*fraction;
      Z+=(z-Z)*fraction;
    }
    if(!era.nearby(X,Z))return;
    const detail=interactionRecipe(id,surface);
    let detailedSurface=false;
    let terminalSurface:DisplaySurfacePoint|undefined;
    // Stealth primary spectacle and ordinary source exposure retain their
    // original presentation point. Only the small extra receiving edge
    // may use the independently sampled fitted surface.
    let stealthSecondary:ContactAnchor|undefined;
    let stealthNormal:{nx:number;nz:number}|undefined;
    if(detail){
      const sourcePoint={x,z};
      let receipt:ContactAnchor|undefined;
      if("tileX" in target){
        const def=catalog.buildings[target.typeIndex]!;
        receipt=structureSurfaceAnchor(sourcePoint,target.tileX,target.tileY,def.footprintW,def.footprintH,Y);
      }else if("posX" in old && (!victim||((target.posX-old.posX)**2+(target.posY-old.posY)**2)<=(SCALE*.5)**2)){
        // The shared optional display-surface adapter installed by native
        // visible-kit registration supplies genuine model triangle contact
        // when available. It is read-only and exclusively after this already
        // confirmed and lens-visible pair. Older or primal kits use the
        // documented coarse receiving envelope, not an anatomical claim.
        const display=era as EraEffects&{contactDisplaySurface?:(recipient:SnapshotEntity,sx:number,sy:number,sz:number,headingOverride?:number)=>ContactAnchor|undefined};
        const fitted=display.contactDisplaySurface?.(target,x,y,z,terminalHeading);
        receipt=fitted;
        if(terminalEligible&&fitted&&id!=="stealth_bomber")terminalSurface=fitted;
        if(!receipt){
          const body=era.units[target.typeIndex];
          const halfW=body?body.girth*1.17:.24,halfD=body?body.depth:.24;
          receipt=unitSurfaceAnchor(sourcePoint,{x:target.posX/SCALE,y:Y,z:target.posY/SCALE},target.facing/SCALE,halfW,halfD);
        }
      }
      if(receipt){
        if(id==="stealth_bomber") {
          const d=Math.hypot(sourcePoint.x-receipt.x,sourcePoint.z-receipt.z);
          if(d>.0001){stealthSecondary=receipt;stealthNormal={nx:(sourcePoint.x-receipt.x)/d,nz:(sourcePoint.z-receipt.z)/d};detailedSurface=true;}
        }else{X=receipt.x;Y=receipt.y;Z=receipt.z;detailedSurface=true;}
      }
      // If visual geometry overlaps or is discontinuous, keep the already
      // established generic presentation, not a fabricated precise accent.
    }
    if(profile==="utility" || profile==="support")return;
    // Exact observer-visible terminal contact mark. Reuse an existing fitted
    // authored surface; if already absent, only the same bounded art sampler
    // can provide it. Never use a coarse envelope to classify the fall.
    if(terminalEligible && "posX" in target){
      terminalSurface??=era.contactDisplaySurface(target,x,y,z,terminalHeading);
      if(terminalSurface){X=terminalSurface.x;Y=terminalSurface.y;Z=terminalSurface.z;}
    }
    const distance=Math.hypot(X-x,Z-z)||1;
    const nx=(x-X)/distance,nz=(z-Z)/distance;
    const length=Math.min(nose,distance*.44);
    x-=nx*length+nz*side;
    z-=nz*length-nx*side;
    const seed=(Math.imul(tick,137)+Math.imul(from,23)+Math.imul(to,61))>>>0;
    const kind=exposureFor(id,profile);
    const violet=kind===Flight.Plasma || kind==="rim";
    const severity=victim ? Math.min(1,(old.hp-victim.hp)/Math.max(1,old.hpMax)) : 1;
    // Keep a local release if the destination has left the current lens.
    // When the view saturates, never displace a confirmed fall or UI sign.
    const first=!this.handled.has(to);
    const visual=from>=0?era.visualSignatures[source.typeIndex]:undefined;
    const sync=!!(first&&detail&&victim&&typeof kind==="number"&&(kind<=Flight.Stone||kind===Flight.Ember||id==="stealth_gunship"&&kind===Flight.Rocket)&&
      visual?.shape!=="seam"&&visual?.shape!=="upperHalo");
    this.handled.add(to);
    this.fired.add(from);
    // Independently bounded decorative art for an already-verified contact.
    // A prior ordinary contact on the same actor cannot hide a bomber cue.
    // Still show only one major depiction per recipient on this native tick.
    if(era.spectacle && !this.spectacleTargets.has(to) && (id==="stealth_bomber"||id==="orbital_bomber")){
      this.spectacleTargets.add(to);
      const size="tileX" in target ? Math.max(catalog.buildings[target.typeIndex]!.footprintW,catalog.buildings[target.typeIndex]!.footprintH)*.75 : Math.max(.85,era.units[target.typeIndex]?.girth??.85);
      era.spectacle.start({kind:id==="orbital_bomber"?"orbital":"stealth",x:X,z:Z,reach:size,seed});
    }
    const crownContact=id==="singularity_colossus" && "posX" in source && "posX" in oldSource &&
      observedSignatureContinuity(oldSource,source,tick-1,tick) &&
      !(source.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident)) &&
      (!("posX" in target)||!(target.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident))) &&
      (!victim||("tileX" in victim&&"tileX" in old ? victim.tileX===old.tileX&&victim.tileY===old.tileY :
        "posX" in victim&&"posX" in old&&observedSignatureContinuity(old,victim,tick-1,tick)));
    let crownSurface:DisplaySurfacePoint|undefined,crownOrigin:{x:number;y:number;z:number}|undefined;
    if(crownContact&&"posX" in source){
      const heading=era.displayHeading?.(source.slot)??source.facing/SCALE;
      crownOrigin={x:source.posX/SCALE+.665*Math.cos(heading),y:1.94,z:source.posY/SCALE+.665*Math.sin(heading)};
      if("posX" in target)crownSurface=era.contactDisplaySurface(target,crownOrigin.x,crownOrigin.y,crownOrigin.z,terminalHeading);
      if(crownSurface){X=crownSurface.x;Y=crownSurface.y;Z=crownSurface.z;terminalSurface=crownSurface;}
    }
    // Exact verified Colossus receiving artwork replaces the broad generic
    // puff; all other source/material contacts retain existing behavior.
    if(!era.reserve(crownContact?1:first?(this.low?7:13):3))return;
    if(first&&!crownContact&&!sync) surfaceContact(this.pool,this.rubble,this.low,profile,surface,X,Y,Z,nx,nz,severity,seed,violet);
    // Avatar's cinematic alternating light echoes decorate exactly this
    // existing paired native contact, never a guess or new projectile.
    if(id==="singularity_avatar" && avatarContactSource(oldSource,source,tick)){
      const continuous=victim ? ("tileX" in victim && "tileX" in old ? victim.tileX===old.tileX&&victim.tileY===old.tileY :
        "posX" in victim&&"posX" in old&&observedSignatureContinuity(old,victim,tick-1,tick)) : true;
      if(continuous)era.avatarContact(tick,source,target,X,Y,Z,!victim);
    }
    if(first&&!sync&&detail&&detailedSurface&&era.reserve(stealthSecondary?(this.low?1:3):(this.low?4:8))){
      const outcome=victim?"survives":to<0?"destroyed":"removed";
      if(isIndividualContact(id))paintIndividualContact(this.pool,this.low,id,detail,stealthSecondary?.x??X,stealthSecondary?.y??Y,stealthSecondary?.z??Z,stealthNormal?.nx??nx,stealthNormal?.nz??nz,severity,outcome,seed);
      else paintInteractionAccent(this.pool,this.low,detail,X,Y,Z,nx,nz,severity,outcome,seed);
    }
    if(first&&!sync)era.signatureRecipient(visual,X,Y,Z,seed);
    const observedTerminalSide=()=>{
      if(terminalEligible&&"posX" in target&&terminalSurface&&
         terminalSurface.x===X&&terminalSurface.y===Y&&terminalSurface.z===Z){
        const heading=terminalHeading??era.displayHeading?.(target.slot)??target.facing/SCALE;
        const side=terminalContactSide(target,terminalSurface,heading);
        if(side){
          this.terminalSides.set(to,side);
          // The Colossus has a unique brief non-gory shell-light facet at its
          // real displayed terminal receipt, before the existing component
          // and directional fold. Reuse the shared pool and leave the approved
          // crown-contact motif untouched when that exact source is present.
          if(!crownContact&&catalog.unitIdByTypeIndex[target.typeIndex]==="singularity_colossus"){
            const facets=terminalFacetSegments(terminalSurface,this.low);
            if(facets.length&&era.reserve(facets.length))for(const f of facets)this.pool.ribbon("crownFracture",...f,1.52);
          }
        }
      }
    };
    if(first&&!sync&&!crownContact)observedTerminalSide();
    // These local receiving motifs are purely visual and use only already
    // observed native receipt positions, never new actor selection or hits.
    if(!crownContact&&machineContactRecipe(id,false)&&"posX" in source&&"posX" in oldSource&&
       observedSignatureContinuity(oldSource,source,tick-1,tick)&&
       !(source.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident))&&
       (!("posX" in target)||!(target.flags&(EntityFlag.Stealthed|EntityFlag.Garrisoned|EntityFlag.HomeResident)))&&
       (!victim||("tileX" in victim&&"tileX" in old?victim.tileX===old.tileX&&victim.tileY===old.tileY:
         "posX" in victim&&"posX" in old&&observedSignatureContinuity(old,victim,tick-1,tick))))
      {
        // Existing confirmed displayed receipt only. New local motif surface
        // orientation never changes a source release, flight or gameplay.
        const artPoint="posX" in target?era.contactDisplaySurface?.(target,x,y,z):undefined;
        if(artPoint)era.machineRecipient?.(id,artPoint.x+artPoint.nx*.024,artPoint.y+artPoint.ny*.024,artPoint.z+artPoint.nz*.024,false,artPoint,surface);
        else era.machineRecipient?.(id,X,Y,Z,false,undefined,surface);
      }
    // Exclusive Colossus artwork: the existing single native confirmed visible contact receives one layered pearl/cyan-violet exposure.
    if(crownContact&&crownOrigin) {
      // Fixed fitted chest gem. Both decorative line and receiving art share
      // the same sampled authored model surface endpoint, when available.
      const {x:sx,y:sy,z:sz}=crownOrigin;
      if(era.nearby(sx,sz)&&era.reserve(3)){
        this.pool.scatter("violetGlow",sx,sy,sz,0,0,1,seed+3,.32);
        this.pool.ribbon("crownVeil",sx,sy,sz,X,Y,Z,this.low?.92:1.04);
        this.pool.ribbon("crownCore",sx,sy,sz,X,Y,Z,1);
      }
      // Compact, textured amber-red fire flare with very thin wisps at
      // the exact visible receiving point, no generic broad contact puff.
      // All layers expire within about one second and use the shared budget.
      if(era.reserve(this.low?5:9)){
        observedTerminalSide();
        this.pool.crownPoint("crownContactOuter",X,Y,Z);
        this.pool.crownPoint("crownContactCore",X,Y,Z);
        this.pool.scatter("crownContactSpark",X,Y,Z,nx,nz,this.low?2:5,seed+7,.68);
        this.pool.scatter("crownContactWisp",X,Y+.11,Z,0,0,this.low?1:2,seed+11,.42);
      }
      // Exclusive second signature: miniature crimson faceted fissure of
      // light across the existing contact-side surface, not a physical
      // wound, structure break, additional projectile or damage event.
      if(era.reserve(this.low?3:6)){
        const n=crownSurface??{x:X,y:Y,z:Z,nx,ny:0,nz};
        this.crownFracture(n,seed,this.low?3:6,"posX" in target?Math.max(.14,Math.min(.43,(era.units[target.typeIndex]?.girth??.22)*.77)):.42);
      }
      return;
    }
    // When the existing illustrative exposure really launches, move only the
    // confirmed historical receiver art to its existing visual arrival. If
    // launch is not admitted, paint the same native contact immediately.
    // Immutable sampled world point, material and outcome only: no re-aiming.
    const receipt=sync&&detail?(atArrival:boolean)=>{
      if(atArrival&&!era.nearby(X,Z))return false;
      if(atArrival&&!era.reserve(this.low?7:13))return true;
      surfaceContact(this.pool,this.rubble,this.low,profile,surface,X,Y,Z,nx,nz,severity,seed,violet);
      if(detailedSurface&&era.reserve(this.low?4:8)){
        if(isIndividualContact(id))paintIndividualContact(this.pool,this.low,id,detail,X,Y,Z,nx,nz,severity,"survives",seed);
        else paintInteractionAccent(this.pool,this.low,detail,X,Y,Z,nx,nz,severity,"survives",seed);
      }
      era.signatureRecipient(visual,X,Y,Z,seed);
      return true;
    }:undefined;
    const sourceOwner=source.owner,recipientOwner=target.owner;
    const notice=receipt?(phase:DisplayContactNotice["phase"])=>
      era.displayContactNotice?.({phase,tick,source:from,recipient:to,sourceId:id,sourceOwner,
        recipientOwner,x:X,y:Y,z:Z,surface}):undefined;
    const displayReceipt:DisplayArrivalReceipt|undefined=receipt?{
      arrive:()=>notice?.(receipt(true)?"arrived":"discarded"),
      discard:()=>notice?.("discarded"),
    }:undefined;
    // The two opted-in futuristic styles use distinctive local body and
    // recipient accents, not the old generic visible connecting ribbon.
    if(visual?.shape==="seam"||visual?.shape==="upperHalo"||visual?.shape==="motif"&&(kind==="beam"||kind==="fork"||kind==="rim"))return;
    if(kind==="local") {
      if(id==="singularity_vanguard"){
        this.pool.scatter("ion",X,Y,Z,nx,nz,2,seed,.76);
        this.pool.ribbon("pulse",x-.32*nz,y-.25,z+.32*nx,x+.32*nz,y+.32,z-.32*nx,.81);
      }
      return;
    }
    const p=this.pool, dx=X-x,dy=Y-y,dz=Z-z;
    if(typeof kind==="number"){
      const count=id==="rocket_artillery"||kind===Flight.Swarm?3:1;
      const size=id==="stellar_siege_titan"?1.22:id==="combat_walker"?1.29:1;
      if(kind===Flight.Rocket){
        p.scatter("flash",x,y,z,-nx,-nz,1,seed,1.16);
        p.scatter("soot",x,y,z,nx,nz,1,seed,.87);
      }else if(kind===Flight.Ember){
        p.scatter("flash",x,y,z,-nx,-nz,1,seed,1.32);
        if(!this.low)p.scatter("soot",x,y,z,-nx,-nz,1,seed,.94);
      }else if(kind>=Flight.Pulse)p.scatter(violet?"violetGlow":"plasma",x,y,z,-nx,-nz,1,seed,.85*size);

      // Never send an object to an actor or structure that has already
      // fallen. Use a short, resolved end-of-arc impression on that tick.
      if(victim && era.flights.launch(kind,tick,from,to,victim,x,y,z,X,Y,Z,seed,count,size,displayReceipt)){
        if(displayReceipt)notice?.("admitted");
        return;
      }
      if(receipt){receipt(false);notice?.("fallback");}
      const tail=Math.min(.34,1.14/distance);
      if(kind===Flight.Stone){
        p.ribbon("scree",X-dx*tail,Y+.69,Z-dz*tail,X,Y,Z,1.14);
        this.rubble.chips(X,Y,Z,nx,nz,this.low?3:6,seed,"stone");
      }else{
        p.ribbon(kind===Flight.Rocket?"exhaust":kind===Flight.Plasma?"violet":kind>=Flight.Pulse?"pulse":
          kind===Flight.Ember?"streak":"bolt",X-dx*tail,Y-dy*tail+.09,Z-dz*tail,X,Y,Z);
      }
      return;
    }
    switch(kind){
      case "flash": case "burst": {
        const powder=profile==="powder", large=kind==="burst";
        p.scatter("flash",x,y,z,-nx,-nz,1,seed,large?.93:powder?.74:.53);
        if(powder || large)p.scatter("soot",x,y,z,-nx,-nz,1,seed,powder?1.09:.72);
        // Sparse, short streaks only. Never a chain of dots across the map.
        if(distance>1.35 && (large || powder || (seed&3)!==0)){
          const a=.15+.34*((seed&63)/63), b=a+Math.min(.33,1.26/distance);
          p.ribbon("streak",x+dx*a,y+dy*a,z+dz*a,x+dx*b,y+dy*b,z+dz*b,large?1.19:.82);
        }
        if(large)p.scatter("flash",X,Y,Z,nx,nz,1,seed,1.01);
        break;
      }
      case "wake":
        p.ribbon("wake",x,.092,z,X,.092,Z,.78);
        p.scatter("spray",X,.14,Z,nx,nz,this.low?1:3,seed,.84);
        break;
      case "beam":
        p.ribbon("beam",x,y,z,X,Y,Z,.59);
        p.ribbon("filament",x,y,z,X,Y,Z,.89);
        break;
      case "fork":
        // Two brief lateral emitter glints flowing into one contact.
        p.ribbon("pulse",x+.92*nz,y,z-.92*nx,X,Y,Z,.78);
        p.ribbon("pulse",x-.92*nz,y,z+.92*nx,X,Y,Z,.78);
        p.scatter("halo",x+nx*.68,1.88,z+nz*.68,-nx,-nz,1,seed,.73);
        break;
      case "rim":
        p.scatter("halo",x,y,z,-nx,-nz,1,seed,.94);
        p.ribbon("violet",x,y,z,X,Y,Z,.78);
        p.ribbon("filament",x,y,z,X,Y,Z,.82);
        break;
    }
  }
}
