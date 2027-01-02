import * as THREE from "three";
import { SCALE } from "../sim/math/fixed";
import { BuildingActivity } from "../sim/world/buildingActivity";
import type { RenderCatalog, RenderSnapshot } from "./types";

type Shape="box"|"pin"|"ring";
type Vec=readonly [number,number,number];
interface Actor {
  slot:number; id:string; age:number; owner:number; x:number; z:number; yaw:number; seenTick:number; lastUpdateAt:number;
  cues:number; strength:number; dockOpen:number; farmPhase:number; farmRate:number; resourceMask:number; depositAt:number; workAt:number; depositTick:number; workTick:number; powerAngle:number; powerRate:number;
}
interface Batch { mesh:THREE.InstancedMesh; geo:THREE.BufferGeometry; count:number }
const wood=0xb88651, flax=0xddc28c, dark=0x5d422c, bronze=0xb47c3d, iron=0x525b62, steel=0x879ba3;
const resourcePaint=[0xd77842,0x528cc4,0xbda176,0x979b9f,0xe6bc4f,0xc97948] as const;
const selected=new Set(["water_well","home_base","supply_outpost","granary_silo","timber_yard","farm_plot","war_camp","war_crucible","sling_grounds","cartwright_pit","sanctuary","armor_foundry","airfield","power_plant","cyber_foundry","research_hall","dockyard","corral_stables","mercenary_guild"]);
const TAU=Math.PI*2;
const ease=(t:number)=>{const a=Math.max(0,Math.min(1,t));return a*a*(3-2*a);};
const pulse=(age:number,hold=.31)=>ease(age/.14)*(1-ease((age-hold)/.45));
const working=BuildingActivity.Training|BuildingActivity.Research|BuildingActivity.AgeUp;
const profile=(id:string,age:number)=>selected.has(id)&&(
  (id==="home_base" ? age<=3 : id==="sanctuary"?age===1 :
   id==="water_well"?(age===2||(age>=9&&age<=12)):id==="farm_plot"?age<=18 : id==="power_plant"||id==="armor_foundry"||id==="airfield"?age>=10 :
   id==="cyber_foundry"?age>=14:id==="research_hall"||id==="mercenary_guild"||id==="war_crucible"?age>=4:
   id==="dockyard"?age>=2:id==="corral_stables"?age>=3:true));

/** Visible physical attachments. Native signals move only the appropriate
 * equipment; no extra citizens, earned resources, weapon releases, floating
 * pips or hidden enemy queues. Legacy frames show stationary attachments.
 * Three shared instance batches, no new texture or per-building material. */
export class BuildingActivityLayer {
  readonly group=new THREE.Group();
  private readonly mat=new THREE.MeshLambertMaterial({color:0xffffff});
  private readonly actor=new Map<number,Actor>();
  private readonly visible:Actor[]=[];
  private readonly batch:Record<Shape,Batch>;
  private readonly dummy=new THREE.Object3D();
  private readonly offset=new THREE.Vector3();
  private readonly color=new THREE.Color();
  private readonly highlightColor=new THREE.Color();
  private readonly frustum=new THREE.Frustum();
  private readonly proj=new THREE.Matrix4();
  private readonly oldView=new THREE.Matrix4();
  private readonly sphere=new THREE.Sphere(new THREE.Vector3(),3.4);
  private tick=-1;
  private elapsed=0;
  private dirty=true;
  private dynamic=false;
  constructor(){
    const shapes:Record<Shape,THREE.BufferGeometry>={
      box:new THREE.BoxGeometry(1,1,1),
      pin:new THREE.CylinderGeometry(.5,.5,1,8),
      ring:new THREE.TorusGeometry(.5,.026,5,18),
    };
    this.batch={} as Record<Shape,Batch>;
    for(const shape of Object.keys(shapes) as Shape[]){
      const geo=shapes[shape],mesh=this.newMesh(shape,geo,32);
      this.batch[shape]={mesh,geo,count:0};
    }
  }
  private newMesh(shape:Shape,geo:THREE.BufferGeometry,capacity:number){
    const mesh=new THREE.InstancedMesh(geo,this.mat,capacity);
    mesh.name="Building activity/"+shape;mesh.count=0;mesh.visible=false;
    mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh);return mesh;
  }
  reset():void {
    this.actor.clear();this.visible.length=0;this.tick=-1;this.elapsed=0;this.dirty=true;this.dynamic=false;
    for(const b of Object.values(this.batch)){b.mesh.count=0;b.mesh.visible=false;}
  }
  observe(snapshot:RenderSnapshot,catalog:RenderCatalog):void{
    if(snapshot.tick<this.tick)this.reset();
    if(snapshot.tick===this.tick)return;
    this.tick=snapshot.tick;
    const cues=new Map<number,[number,number]>();
    const stream=snapshot.buildingActivity;
    if(stream)for(let i=0;i+2<stream.length;i+=3)cues.set(stream[i]!,[stream[i+1]!,stream[i+2]!]);
    for(const b of snapshot.buildings){
      const def=catalog.buildings[b.typeIndex],id=def?.id,age=b.ownerAge??def?.age??1;
      if(!def||!id||!profile(id,age)||b.buildProgress<SCALE||b.hp<=0||b.hpMax>0&&b.hp<.4*b.hpMax)continue;
      const x=b.tileX+def.footprintW*.5,z=b.tileY+def.footprintH*.5;
      let a=this.actor.get(b.slot);
      if(!a||a.id!==id||a.age!==age||a.owner!==b.owner||a.x!==x||a.z!==z){
        a={slot:b.slot,id,age,owner:b.owner,x,z,seenTick:this.tick,lastUpdateAt:this.elapsed,
          yaw:id==="home_base"?.79:0,cues:0,strength:0,dockOpen:0,farmPhase:0,farmRate:0,resourceMask:0,depositAt:-Infinity,workAt:-Infinity,
          depositTick:-Infinity,workTick:-Infinity,powerAngle:.35,powerRate:0};
        this.actor.set(b.slot,a);this.dirty=true;
      }
      a.seenTick=this.tick;
      const signal=cues.get(b.slot), flags=signal?.[0]??0,mask=signal?.[1]??0;
      if(flags!==a.cues)this.dirty=true;
      a.cues=flags;
      if(flags&BuildingActivity.Deposit){a.depositAt=this.elapsed;a.depositTick=this.tick;a.resourceMask=mask;this.dirty=true;}
      if(flags&(BuildingActivity.FarmWork|BuildingActivity.WellWork)){a.workAt=this.elapsed;a.workTick=this.tick;this.dirty=true;}
    }
    for(const [slot,a] of this.actor)if(a.seenTick!==this.tick){this.actor.delete(slot);this.dirty=true;}
  }
  private part(a:Actor,shape:Shape,p:Vec,size:Vec,color:number,rotation:Vec=[0,0,0],localRoll=0){
    const b=this.batch[shape];
    if(b.count>=b.mesh.instanceMatrix.count){
      const old=b.mesh,mesh=this.newMesh(shape,b.geo,old.instanceMatrix.count*2);
      mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      if(old.instanceColor){for(let i=0;i<b.count;i++){old.getColorAt(i,this.color);mesh.setColorAt(i,this.color);}}
      old.removeFromParent();old.dispose();b.mesh=mesh;
    }
    this.offset.set(p[0],p[1],p[2]).applyAxisAngle(THREE.Object3D.DEFAULT_UP,a.yaw);
    this.dummy.position.set(a.x+this.offset.x,this.offset.y,a.z+this.offset.z);
    this.dummy.rotation.set(rotation[0],rotation[1]+a.yaw,rotation[2],"YXZ");
    if(localRoll)this.dummy.rotateY(localRoll);
    this.dummy.scale.set(size[0],size[1],size[2]);this.dummy.updateMatrix();
    b.mesh.setMatrixAt(b.count,this.dummy.matrix);
    b.mesh.setColorAt(b.count++,this.color.setHex(color));
  }
  private hinge(a:Actor,x:number,y:number,z:number,w:number,d:number,angle:number,color:number){
    // Pivot lies along the back edge: a genuine hinged lid, not floating
    // cargo. The small horizontal hinge pin remains physically attached.
    this.part(a,"box",[x,y+Math.sin(angle)*d*.5,z+Math.cos(angle)*d*.5],[w,.035,d],color,[-angle,0,0]);
    this.part(a,"pin",[x,y,z],[.042,w*.91,.042],dark,[0,0,Math.PI*.5]);
  }
  private art(a:Actor,t:number){
    const f=a.strength,d=pulse(Math.max(t-a.depositAt,(this.tick-a.depositTick)/20)),
      work=pulse(Math.max(t-a.workAt,(this.tick-a.workTick)/20),.46),old=a.age===1;
    const phase=t+((a.slot*0.61803398875)%1)*TAU;
    switch(a.id){
      case "home_base":{
        // Side clappers hang from the known bent-sapling entry posts;
        // the arch remains open and no unit spawns early from it.
        for(const s of [-1,1]){
          const x=s*.775,z=2.49,p=.10*Math.sin(phase*1.7+s)+(.32*f+.23*d)*Math.sin(phase*3.1+s);
          this.part(a,"pin",[x,1.52,z],[.042,.17,.042],flax,[0,0,p]);
          this.part(a,"box",[x+.14*Math.sin(p),1.365,z],[.112,.18,.042],wood,[0,0,p]);
          this.part(a,"pin",[x+.17*Math.sin(p),1.28,z],[.062,.07,.062],bronze,[0,0,p]);
        }
        break;
      }
      case "supply_outpost":{
        // Six existing coloured sorting compartments each collect their
        // own observed resource cue. The drawer lid moves, never a fake load.
        for(let i=0;i<6;i++){
          const hit=d*((a.resourceMask>>i)&1);
          if(old)this.hinge(a,-.348+i*.149,.946,.812,.126,.112,.12+hit*.83,resourcePaint[i]!);
          else{
            const x=-.748+(i%3)*.214,y=.206+Math.floor(i/3)*.242;
            this.part(a,"box",[x,y+.175,.503+hit*.095],[.158,.032,.106],resourcePaint[i]!);
            this.part(a,"pin",[x,y+.167,.545+hit*.095],[.036,.084,.036],a.age<9?flax:steel,[0,0,Math.PI*.5]);
          }
        }break;
      }
      case "granary_silo":{
        // The visible chute lip is the pivot. Only a genuine credited
        // deposit operates the gate; grain mesh and stock stay unchanged.
        const h=old?.51:.43,z=old?.752:.83;
        this.hinge(a,0,h,z,.29,.16,.22+d*.93,a.age<9?wood:steel);
        this.part(a,"box",[.207,h-.034,z+.04],[.047,.18,.05],dark,[0,0,-.3*d]);
        // Four tiny dry grain flecks follow the actual exposed delivery
        // chute, *only* for credited food, never a resource amount readout.
        if(a.age<=8&&(a.resourceMask&1)&&d>0){
          const elapsed=Math.max(t-a.depositAt,(this.tick-a.depositTick)/20);
          for(let i=0;i<4;i++){const u=(elapsed-i*.05)/.49;if(u<=0||u>=1)continue;
            const travel=u*u;this.part(a,"pin",[(i%2?.052:-.052)*(.8+.2*u),h-(old?.34:.24)*travel,z+.04+(old?.17:.12)*travel],
              [.043,.06,.044],i%2?0xf0cd75:0xcb9245,[.25,0,.29+i*.42]);}
        }
        break;
      }
      case "timber_yard":{
        // A locking clamp on the existing loaded yard; travels a short
        // distance after a positive wood unload. No counterfeit saw cuts.
        const x=old?-.696:.456,y=old?.26:.71,z=old?.758:.599,tilt=(a.resourceMask&4)?d*.58:0;
        this.part(a,"box",[x,y+.13,z],[.09,.26,.09],old?wood:iron);
        this.part(a,"box",[x+.18*Math.cos(tilt),y+.24+.18*Math.sin(tilt),z],[.39,.06,.073],old?flax:steel,[0,0,tilt]);
        this.part(a,"pin",[x,y+.24,z],[.12,.09,.12],old?dark:bronze,[Math.PI*.5,0,0]);
        // A single short log rolls into the visible pile on one genuine
        // wood unload. It is an accent, never a stock count or simulated load.
        if(a.age<=8&&(a.resourceMask&4)&&d>0){const u=Math.min(1,Math.max(0,Math.max(t-a.depositAt,(this.tick-a.depositTick)/20)/.68));
          const q=ease(u);if(u<1){const px=old?-.63+.34*q:-.72+.35*q,py=old?.14+.08*q:.18+.09*q,pz=old?1.06-.30*q:.85-.30*q;
            this.part(a,"pin",[px,py,pz],[.19,.43,.19],old?wood:0xa57441,[Math.PI*.5,old?.701:0,0],u*3.2);}
        }
        break;
      }
      case "farm_plot":{
        // Age One uses a small wicker gathering-basket, later terraced
        // plots a short irrigation latch. Native food gain is the cue;
        // quiet wind-driven stalks remain the existing material motion.
        if(old){
          this.part(a,"pin",[.67,.12,.67],[.29,.21,.29],wood);
          this.hinge(a,.67,.23,.55,.26,.24,work*.90,flax);
        }else if(a.age<=8){
          this.part(a,"box",[.72,.19,-.84],[.16,.22,.11],wood);
          this.part(a,"box",[.66,.25+work*.08,-.84],[.27,.047,.067],bronze,[0,0,work*.38]);
        }else if(a.age<=12){
          // Ride the original mechanized farm's visible irrigation rail.
          const x=.22+.52*(.5-.5*Math.cos(a.farmPhase)),y=.505,z=.245,frame=a.age<11?bronze:steel;
          this.part(a,"box",[x,y+.055,z],[.18,.10,.165],frame);
          for(const s of [-1,1])this.part(a,"pin",[x+s*.073,y-.025,z],[.092,.106,.092],iron,[Math.PI*.5,0,0]);
          this.part(a,"box",[x,y-.025,z+.09],[.132,.036,.065],a.age<11?0xe2c37b:0xc2e5df);
        }else{
          // Two linked circulation accents follow the existing greenhouse ring
          // only while the real native farm worker actually harvests.
          const orbital=a.age>=16,r=(orbital?.69:.761)+.035,y=orbital?.621:.484;
          for(const angle of [a.farmPhase,a.farmPhase+Math.PI]){
            const xx=r*Math.sin(angle),zz=-.112+r*Math.cos(angle);
            this.part(a,"box",[xx,y,zz],[.18,.075,.09],orbital?0x675879:0x42635f,[0,angle,0]);
            this.part(a,"box",[xx,y+.045,zz],[.13,.027,.063],orbital?0xe2acff:0x91ead2,[0,angle,0]);
          }
        }break;
      }
      case "water_well":{
        // Existing axle and exposed industrial pump face. Only confirmed
        // native positive water carry moves these decorative fittings.
        const theta=a.farmPhase;
        if(a.age===2){
          const x=-.945,y=1.58,z=0,r=.32;
          const yy=y+r*Math.cos(theta),zz=z+r*Math.sin(theta);
          this.part(a,"box",[x,y+r*.5*Math.cos(theta),z+r*.5*Math.sin(theta)],[.073,r,.069],wood,[theta,0,0]);
          this.part(a,"pin",[x,yy,zz],[.10,.09,.10],bronze,[0,0,Math.PI*.5]);
          this.part(a,"pin",[x-.12,yy,zz],[.075,.23,.075],dark,[0,0,Math.PI*.5]);
        }else{
          const y=.646,z=.304,r=.26;
          for(let k=0;k<3;k++){
            const angle=theta+k*TAU/3,xx=r*.5*Math.cos(angle),yy=y+r*.5*Math.sin(angle);
            this.part(a,"box",[xx,yy,z],[r,.07,.045],a.age<11?bronze:steel,[0,0,angle]);
          }
          this.part(a,"pin",[0,y,z+.03],[.15,.095,.15],iron,[Math.PI*.5,0,0]);
          this.part(a,"pin",[0,y,z+.08],[.079,.024,.079],a.age<11?0xd4b777:0x9dbdc3,[Math.PI*.5,0,0]);
        }break;
      }
      case "war_crucible":{
        // Warm inset workshop seam, beside the actual central display.
        // Native Research alone drives it; training and cancellation do
        // not claim a finished manufacture. Existing statue stays in place.
        const metal=a.age<13?0x9b6239:0x6888a0;
        for(const s of [-1,1]){
          const p=.76+.24*Math.sin(phase*2.2+s),amp=f*p;
          const ink=this.color.setHex(metal).lerp(this.highlightColor.setHex(a.age<13?0xffbe64:0x71e6e9),amp).getHex();
          this.part(a,"box",[s*.99,.69,.553],[.31,.042,.026],ink);
          this.part(a,"box",[s*.42,.436,.272],[.08,.054,.035],ink,[0,0,s*.12*f]);
        }break;
      }
      case "war_camp":{
        // Suspended practice counterweight alongside the existing drill
        // frame. Training is a gentle loop, not an invented actual hit.
        const p=f*.46*Math.sin(phase*3.2);
        if(old){
          this.part(a,"pin",[.245,1.105,1.22],[.061,.12,.061],dark,[0,0,p]);
          this.part(a,"box",[.245+.15*Math.sin(p),1.02,1.31],[.22,.13,.057],flax,[0,0,p]);
        }else{
          // The retained barracks has an actual suspended muster bell.
          this.part(a,"pin",[-.696+.065*Math.sin(p),1.11,1.041],[.043,.18,.043],dark,[0,0,p]);
          this.part(a,"pin",[-.696+.15*Math.sin(p),1.012,1.041],[.095,.10,.095],a.age<13?bronze:steel,[0,0,p]);
        }break;
      }
      case "sling_grounds":{
        // A rope counterweight on the target stand, with no projectile.
        const p=f*.085*Math.sin(phase*3.9);
        const x=old?-.41:0,z=old?.51:.647,y=old?.84:1.13;
        this.part(a,"pin",[x,y+p,z],[.048,.30,.048],a.age<9?flax:iron);
        this.part(a,"pin",[x,y-.18+p,z],[.13,.14,.13],a.age<9?wood:steel);break;
      }
      case "cartwright_pit":{
        // Vise fitted to the real lashing bench. Its carved handle makes
        // a slow quarter cycle while a real production timer advances.
        const turn=.32*f*Math.sin(phase*3.1);
        if(old){
          this.part(a,"box",[-.62,.602,.88],[.22,.11,.14],dark);
          this.part(a,"pin",[-.62,.688,.88],[.071,.27,.071],flax,[0,0,Math.PI*.5+turn]);
          this.part(a,"pin",[-.62,.688,.88],[.12,.08,.12],wood,[Math.PI*.5,0,0]);
        }else{
          // The existing elevated gantry has a fixed rope on the right;
          // a second service block travels along that same overhead rail.
          const x=-.77+.43*f*Math.sin(phase*1.9),y=1.44+.18*Math.abs(turn);
          this.part(a,"box",[x,1.67,.82],[.19,.16,.19],steel);
          this.part(a,"pin",[x,(y+1.58)*.5,.82],[.034,1.58-y,.034],dark);
          this.part(a,"ring",[x,y-.03,.82],[.14,.14,.14],bronze);
        }break;
      }
      case "sanctuary":{
        // A hanging carved prayer chime, subtly turns during a paid
        // research/recruit timer. The real offering flame stays unchanged.
        const sway=.09*Math.sin(phase*1.8)+f*.34*Math.sin(phase*2.35);
        this.part(a,"pin",[-1.10,1.12,.70],[.035,.25,.035],flax,[0,0,sway]);
        this.part(a,"ring",[-1.10+.16*Math.sin(sway),.91,.70],[.20,.20,.20],bronze,[0,sway,.13*sway]);break;
      }
      case "armor_foundry":{
        // Ground-level model has a recessed assembly bay and crossbeam.
        // Overhead trolley and vertical strap track within that bay;
        // the displayed incomplete chassis remains the authored kit.
        const advanced=a.age>=13;
        const x=(advanced?0:.207)+.52*f*Math.sin(phase*1.53), z=advanced?.47:1.575,
          lift=.26*f*(.5+.5*Math.cos(phase*2.15)),y=advanced?1.52:1.56;
        this.part(a,"box",[advanced?0:.207,y,z],[1.44,.061,.123],iron);
        this.part(a,"box",[x,y-.07,z],[.24,.15,.19],steel);
        this.part(a,"pin",[x,y-.20-lift*.5,z],[.034,.14+lift,.034],dark);
        this.part(a,"ring",[x,y-.34-lift,z],[.15,.15,.15],advanced?0x70d6f1:bronze);
        break;
      }
      case "power_plant":{
        // Three-dimensional spokes in front of the existing flywheel
        // face. Actual own power drives the wheel; no stock or weapon
        // status is exposed. Hub stays fixed on the authored axle.
        const angle=a.powerAngle;
        if(a.age<13){
          const x=-.413,y=.911,z=1.386;
          this.part(a,"ring",[x,y,z],[.73,.73,.73],iron);
          for(let i=0;i<3;i++)this.part(a,"box",[x,y,z],[.68,.041,.045],bronze,[0,0,angle+i*Math.PI/3]);
          this.part(a,"pin",[x,y,z+.04],[.18,.09,.18],steel,[Math.PI*.5,0,0]);
        }else{
          // The later plant already has its floating core; mechanical
          // regulator shoes around its existing lower halo cycle instead.
          for(let i=0;i<4;i++){
            const t=i*TAU/4,stroke=.075*(.5+.5*Math.sin(angle+i*1.4)),
              r=.80+stroke*(a.powerRate/2.8);
            this.part(a,"box",[r*Math.sin(t),.947,r*Math.cos(t)],[.25,.12,.14],steel,[0,t,0]);
            this.part(a,"box",[r*Math.sin(t),1.016,r*Math.cos(t)],[.175,.031,.087],0x64bec7,[0,t,0]);
          }
        }break;
      }
      case "airfield":{
        // A paired row of small inset apron shutters. A native
        // training timer makes a sequential sweep down the runway.
        const future=a.age>=13;
        for(const s of [-1,1])for(let i=0;i<(future?4:3);i++){
          const signal=f*Math.max(0,Math.sin(phase*3.8-i*1.9));
          const x=future?s*1.265:-.227+s*1.203,z=future?.434+i*.412:[.974,1.387,1.789][i]!,y=future?.184:.124;
          this.part(a,"box",[x,y+.018*signal,z],[.105,.041,.106],signal>.33?0xffc478:iron);
          this.part(a,"box",[x,y+.027+.01*signal,z],[.065,.017,.065],signal>.33?0xffdf9a:0x9a683e);
        }break;
      }
      case "research_hall":{
        // The archive galleries have register panels on either side of
        // their portal. Two inset cabinet louvres articulate only during
        // a native paid research/age timer; no unread research item leaks.
        const future=a.age>=13;
        for(const s of [-1,1]){
          const x=s*(a.age===4?.49:1.011),z=a.age===4?1.345:.817;
          for(let i=0;i<2;i++){
            const p=f*.48*(.5+.5*Math.sin(phase*2+i*1.8+s));
            this.part(a,"box",[x,.65+i*.19,z],[.31,.058,.053],future?steel:bronze,[p,0,0]);
          }
        }
        // One outer adjustable meridian bracket around the real rooftop
        // orrery, independent of its existing ambient celestial rings.
        // Changes in tilt are obvious even from ordinary RTS distance.
        const h=a.age===4?2.817:2.483,size=a.age===4?1.12:1.55,
          tilt=.18+f*.52*Math.sin(phase*1.73);
        this.part(a,"ring",[0,h,0],[size,size,size],future?0xb192c3:bronze,[tilt,.45,0]);
        for(const s of [-1,1])this.part(a,"pin",[s*size*.5*Math.cos(.45),h,-s*size*.5*Math.sin(.45)],[.105,.13,.105],future?0xe4a7cc:bronze);
        break;
      }
      case "cyber_foundry":{
        // Two articulated service manipulators are mounted to the actual
        // side gantries. A paid assembly timer drives a deliberate,
        // phased lift and fold around the existing display, not a new unit.
        for(const s of [-1,1]){
          const outer=.846*s,elbow=(.64-.09*f*Math.sin(phase*1.8+s))*s,
            tip=(.43-.13*f*Math.sin(phase*1.8+s+.5))*s,
            y1=1.37,y2=1.13+.10*f*Math.cos(phase*1.8+s),y3=.91+.16*f*Math.cos(phase*1.8+s+.6),z=.50;
          const link=(x0:number,h0:number,x1:number,h1:number)=>{
            const x=(x0+x1)*.5,y=(h0+h1)*.5,len=Math.hypot(x1-x0,h1-h0),rot=-Math.atan2(x1-x0,h1-h0);
            // Carbon chassis, inset brushed-gold splines and a narrow
            // violet inlay match the actual Singularity model palette.
            this.part(a,"box",[x,y,z],[.122,len,.123],0x393348,[0,0,rot]);
            this.part(a,"box",[x,y,z+.065],[.081,len*.79,.025],0x9f805c,[0,0,rot]);
            this.part(a,"box",[x,y,z+.081],[.033,len*.51,.013],0xd18cce,[0,0,rot]);
          };
          link(outer,y1,elbow,y2);link(elbow,y2,tip,y3);
          this.part(a,"pin",[elbow,y2,z+.034],[.159,.111,.159],0x3e354e,[Math.PI*.5,0,0]);
          this.part(a,"ring",[elbow,y2,z+.094],[.123,.123,.123],0xc995c8);
          this.part(a,"pin",[elbow,y2,z+.101],[.064,.022,.064],0xbf9868,[Math.PI*.5,0,0]);
          this.part(a,"box",[tip,y3,z+.035],[.163,.095,.154],0x5b4769);
          for(const j of [-1,1]){
            this.part(a,"box",[tip+j*.060,y3-.073,z+.071],[.043,.086,.084],0xa48b65,[0,0,j*.18]);
            this.part(a,"box",[tip+j*.060,y3-.11,z+.071],[.032,.026,.057],0xd18cce);
          }
        }break;
      }
      case "dockyard":{
        // A small paired mooring reel at the edge of the real pier.
        // Fishing unload or paid boat training animates the crank,
        // never a fabricated catch, launch, or moving boat.
        const t=(f+d)*.70*Math.sin(phase*2.2),x=1.19,y=.44,z=a.age===2?.66:1.20;
        this.part(a,"box",[x,y-.12,z],[.23,.25,.21],a.age<9?wood:iron);
        this.part(a,"pin",[x,y,z],[.16,.21,.16],a.age<9?bronze:steel,[Math.PI*.5,0,0]);
        this.part(a,"box",[x+.15*Math.cos(t),y+.15*Math.sin(t),z+.10],[.32,.055,.05],bronze,[0,0,t]);
        // Fitted louvres on the existing dock lantern, opened only by
        // paid boat preparation or an actual food delivery.
        const ancient=a.age===2,bx=ancient?.979:.967,bz=ancient?.167:-.431,by=ancient?1.87:1.805;
        const r=ancient?.158:.289,w=ancient?.105:.175,h=ancient?.185:.235;
        const turn=Math.max(a.dockOpen,(a.resourceMask&1)?d:0)*.85;
        for(const s of [-1,1]){
          const px=bx+s*r*.82,pz=bz+r+.018,angle=s*turn,lx=-s*w*.5;
          const xx=px+lx*Math.cos(angle),zz=pz-lx*Math.sin(angle);
          this.part(a,"box",[xx,by,zz],[w,h,.035],a.age<9?0xa4763c:a.age<13?iron:steel,[0,angle,0]);
          this.part(a,"box",[xx+.024*Math.sin(angle),by+.02,zz+.024*Math.cos(angle)],[w*.67,h*.48,.012],a.age<9?0xffd184:a.age<13?0xdda56c:0x79d5c9,[0,angle,0]);
        }break;
      }
      case "corral_stables":{
        // An existing stall/preparation rail carries a pivoting latch.
        // Keep the passage physically clear; it is not a fake path blocker.
        for(const s of [-1,1]){
          const x=s*.74,y=a.age===3?.79:.59,z=a.age===3?1.28:1.12;
          this.part(a,"box",[x,y,z],[.36,.052,.066],a.age<9?wood:steel,[0,f*.43*s,0]);
          this.part(a,"pin",[x-s*.16,y+.04,z],[.075,.13,.075],dark);
        }break;
      }
      case "mercenary_guild":{
        // The notice board is already a defining façade. A short
        // brass leaf flips over its lower edge during a paid recruit.
        const x=a.age===4?-1.041:-.821,z=a.age===4?1.388:1.112,y=a.age===4?.36:.71;
        const angle=.13+f*.42*(.5+.5*Math.sin(phase*2.1));
        this.hinge(a,x,y,z,.287,.145,angle,a.age<13?bronze:steel);break;
      }
    }
  }
  update(dt:number,camera:THREE.Camera):void{
    const delta=Math.min(.10,Math.max(0,dt));
    this.elapsed+=delta;
    this.proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const moved=!this.oldView.equals(this.proj);
    if(!this.dirty&&!moved&&!this.dynamic)return;
    if(this.dirty||moved){
      this.oldView.copy(this.proj);this.frustum.setFromProjectionMatrix(this.proj);
      this.visible.length=0;
      for(const a of this.actor.values()){
        this.sphere.center.set(a.x,1.3,a.z);
        if(this.frustum.intersectsSphere(this.sphere))this.visible.push(a);
      }
    }
    this.dynamic=false;
    for(const b of Object.values(this.batch))b.count=0;
    // A stationary camera does not scan every building each animation
    // frame. Actual cue/layout changes and a pan rebuild this cull list.
    for(const a of this.visible){
      const span=Math.min(.2,this.elapsed-a.lastUpdateAt);a.lastUpdateAt=this.elapsed;
      const target=a.cues&(a.id==="war_crucible"?BuildingActivity.Research:working)?1:0;
      a.strength+=Math.max(-span*6,Math.min(span*6,target-a.strength));
      if(a.id==="dockyard"){const desired=a.cues&BuildingActivity.Training?1:0;a.dockOpen+=Math.max(-span*6,Math.min(span*6,desired-a.dockOpen));}
      if(a.id==="water_well"||a.id==="farm_plot"&&a.age>=9){const recent=Math.max(this.elapsed-a.workAt,(this.tick-a.workTick)/20)<.68;const desired=recent?3.2:0;a.farmRate+=Math.max(-span*7,Math.min(span*7,desired-a.farmRate));a.farmPhase=(a.farmPhase+span*a.farmRate)%TAU;}
      const rate=a.cues&BuildingActivity.Power?2.8:0;
      a.powerRate+=Math.max(-span*7,Math.min(span*7,rate-a.powerRate));
      a.powerAngle=(a.powerAngle+a.powerRate*span)%TAU;
      this.art(a,this.elapsed);
      if(a.strength>0||a.dockOpen>0||a.farmRate>0||Math.max(this.elapsed-a.depositAt,(this.tick-a.depositTick)/20)<.9||Math.max(this.elapsed-a.workAt,(this.tick-a.workTick)/20)<1||a.id==="home_base"||a.id==="sanctuary"||
          a.id==="power_plant"&&(a.cues&BuildingActivity.Power||a.powerRate>0))this.dynamic=true;
    }
    for(const b of Object.values(this.batch)){
      b.mesh.count=b.count;b.mesh.visible=b.count>0;
      if(b.count){
        b.mesh.instanceMatrix.clearUpdateRanges();b.mesh.instanceMatrix.addUpdateRange(0,b.count*16);
        b.mesh.instanceMatrix.needsUpdate=true;
        if(b.mesh.instanceColor){b.mesh.instanceColor.clearUpdateRanges();b.mesh.instanceColor.addUpdateRange(0,b.count*3);b.mesh.instanceColor.needsUpdate=true;}
      }
    }
    this.dirty=false;
  }
  drawCalls():number {return Object.values(this.batch).filter(b=>b.mesh.count>0).length;}
  triangles():number {return Object.values(this.batch).reduce((n,b)=>n+b.count*(b.geo.index?.count??b.geo.getAttribute("position").count)/3,0);}
  instanceCount():number{return Object.values(this.batch).reduce((n,b)=>n+b.mesh.count,0);}
  dispose():void {for(const b of Object.values(this.batch)){b.geo.dispose();b.mesh.dispose();}this.mat.dispose();this.group.clear();this.actor.clear();this.visible.length=0;}
}
