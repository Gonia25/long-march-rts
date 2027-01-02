/** Bounded decorative civic roads and plazas. Only unoccupied observed
 * grass gets a ground-height paver; no new simulation tiles or walkability. */
import * as THREE from "three";
import {TerrainId,type BuildingStamp,type TerrainMapView} from "./types";
import type {PropResource} from "../age1/props/layout";
import {hash2} from "./noise";
import {MAX_AUTHORED_PAVERS,type AuthoredPaver} from "../../scenarioPaving";

export const MAX_CIVIC_PAVERS=MAX_AUTHORED_PAVERS;
export const MAX_CITY_HOMES=8;
const CITY_RADIUS=32,CITY_ROUTE_LIMIT=48,CITY_TARGETS=24,CITY_BUDGET=320;
export type PavingStyle=0|1|2|3|4|5|6;
export interface CivicStamp extends BuildingStamp {paving?:PavingStyle;owner?:number;id?:string;}
export type PaverRole=0|1|2|3;
export interface Paver {x:number; z:number; style:PavingStyle; key:number;role?:PaverRole;turn?:0|1;}
export function civicPavingStyle(age:number,complete:boolean):PavingStyle|undefined {
  if(!complete||age<4)return undefined;
  return age<=5?0:age===6?1:age<=8?2:age<=12?3:age<=15?4:5;
}
export function authoredPavingStyle(age:number):PavingStyle{return civicPavingStyle(age,true)??6;}
export function civicPavers(map:TerrainMapView,stamps:readonly CivicStamp[],dressing:readonly BuildingStamp[],sites:readonly PropResource[],known?:Uint8Array,authoredAge=map.authoredAge??1):Paver[]{
  const homes=stamps.filter(b=>b.paving!==undefined).sort((a,b)=>(a.owner??0)-(b.owner??0)||a.tileY-b.tileY||a.tileX-b.tileX);
  if(!homes.length&&!map.authoredPaving?.cells.length)return [];
  const pavers:Paver[]=[], placed=new Map<number,number>(),blocked=new Set<number>(),primaryRoad=new Set<number>(),primaryWalk=new Set<number>(),manualKeys=new Set<number>();
  for(const s of sites)blocked.add(s.tileY*map.width+s.tileX);
  for(const stamp of [...stamps,...dressing]){
    const left=Math.max(0,Math.floor(stamp.tileX)),right=Math.min(map.width,Math.ceil(stamp.tileX+stamp.footprintW));
    const top=Math.max(0,Math.floor(stamp.tileY)),bottom=Math.min(map.height,Math.ceil(stamp.tileY+stamp.footprintH));
    for(let z=top;z<bottom;z++)for(let x=left;x<right;x++)blocked.add(z*map.width+x);
  }
  const available=(x:number,z:number):boolean=>{
    if(x<0||z<0||x>=map.width||z>=map.height)return false;
    const k=z*map.width+x;
    // Already explored terrain is supplied by ObservedTiles; its occupancy
    // changes only when visible. Do not pave the unrevealed world.
    return map.tiles[k]===TerrainId.Grass&&!map.occupied[k]&&map.elevation[k]!<3&&!blocked.has(k)&&(!known||known[k]!>0);
  };
  // Explicit authored cells always have first claim on the same bounded
  // native texture/instance pool. Roads hidden by a building or a resource
  // remain in the scenario data and can reappear when the tile is clear.
  const manual=new Map<number,AuthoredPaver>();
  for(const cell of map.authoredPaving?.cells??[]){
    const x=cell.tileX,z=cell.tileY,k=z*map.width+x;
    if(x<0||z<0||x>=map.width||z>=map.height||manual.has(k)||manual.size>=MAX_CIVIC_PAVERS)continue;
    const terrain=map.tiles[k];
    if((terrain===TerrainId.Grass||terrain===TerrainId.Riverbank)&&!map.occupied[k]&&map.elevation[k]!<3&&!blocked.has(k)&&(!known||known[k]!>0))manual.set(k,cell);
  }
  const kindAt=(x:number,z:number)=>x>=0&&z>=0&&x<map.width&&z<map.height?manual.get(z*map.width+x)?.kind:undefined;
  const authoredStyle=authoredPavingStyle(authoredAge);
  for(const [key,cell] of manual){
    const x=cell.tileX,z=cell.tileY,n=kindAt(x,z-1),s=kindAt(x,z+1),w=kindAt(x-1,z),e=kindAt(x+1,z);
    let role:PaverRole=cell.kind==="plaza"?2:cell.kind==="sidewalk"?1:0,turn:0|1=0;
    if(cell.kind==="road"){
      // A single-tile uninterrupted lane may have an era-appropriate centre
      // stripe. A wide road or junction never receives duplicate stripes.
      if(n==="road"&&s==="road"&&w!=="road"&&e!=="road")role=3;
      else if(w==="road"&&e==="road"&&n!=="road"&&s!=="road"){role=3;turn=1;}
    }else if(cell.kind==="sidewalk"){
      const xRoad=n==="road"||s==="road",zRoad=w==="road"||e==="road";
      if((xRoad&&!zRoad)||(!zRoad&&(w==="sidewalk"||e==="sidewalk")&&n!=="sidewalk"&&s!=="sidewalk"))turn=1;
    }
    placed.set(key,pavers.length);manualKeys.add(key);pavers.push({key,x:x+.5,z:z+.5,style:authoredStyle,role,turn});
  }
  if(map.authoredPaving?.auto===false||!homes.length||pavers.length>=MAX_CIVIC_PAVERS)return pavers;
  const emit=(x:number,z:number,style:PavingStyle,role:PaverRole=0,turn:0|1=0,primary=false,junction=false):boolean=>{
    if(!available(x,z))return false;
    const k=z*map.width+x,index=placed.get(k);
    if(index!==undefined){if(manualKeys.has(k))return false;const p=pavers[index]!;const rank=(r:PaverRole|undefined)=>r===2?4:r===3?3:r===0||r===undefined?2:1;
      if(p.style===style&&(primary||(!primaryRoad.has(k)&&(!primaryWalk.has(k)||junction)&&rank(role)>rank(p.role)))){p.role=role;p.turn=turn;if(primary){if(role===1)primaryWalk.add(k);else primaryRoad.add(k);}}return false;}
    if(pavers.length>=MAX_CIVIC_PAVERS)return false;
    placed.set(k,pavers.length);pavers.push({x:x+.5,z:z+.5,style,key:k,role,turn});if(primary){if(role===1)primaryWalk.add(k);else primaryRoad.add(k);}return true;
  };
  for(const home of homes){
    const front=Math.ceil(home.tileY+home.footprintH),left=Math.floor(home.tileX),w=Math.ceil(home.footprintW);
    for(let depth=0;depth<4;depth++)for(let dx=0;dx<w;dx++){
      if(depth>=2&&(dx===0||dx===w-1))continue;
      emit(left+dx,front+depth,home.paving!,2);
      if(pavers.length>=MAX_CIVIC_PAVERS)return pavers;
    }
  }
  const urban=(s:CivicStamp)=>!s.id||!/(?:home_base|wall|gate|tower|turret|farm|mine|dock|port|fortification)/i.test(s.id);
  const mid=(s:BuildingStamp)=>[Math.floor(s.tileX+s.footprintW/2),Math.floor(s.tileY+s.footprintH/2)] as const;
  const doors=(s:BuildingStamp):[number,number][]=>{
    const [x,z]=mid(s),l=Math.floor(s.tileX)-1,r=Math.ceil(s.tileX+s.footprintW),t=Math.floor(s.tileY)-1,b=Math.ceil(s.tileY+s.footprintH);
    return [[x,b],[l,z],[r,z],[x,t],[x-1,b],[x+1,b]];
  };
  const cities=homes.slice(0,MAX_CITY_HOMES);
  for(const [cityIndex,home] of cities.entries()){
    if(pavers.length>=MAX_CIVIC_PAVERS)return pavers;
    const style=home.paving!, [cx,cz]=mid(home), front=Math.ceil(home.tileY+home.footprintH);
    const nearby=stamps.filter(s=>s!==home&&s.owner===home.owner&&urban(s)).map(s=>({s,m:mid(s)}))
      .filter(({m})=>Math.abs(m[0]-cx)+Math.abs(m[1]-cz)<=CITY_RADIUS)
      .sort((a,b)=>(Math.abs(a.m[0]-cx)+Math.abs(a.m[1]-cz))-(Math.abs(b.m[0]-cx)+Math.abs(b.m[1]-cz))||a.m[1]-b.m[1]||a.m[0]-b.m[0])
      .slice(0,CITY_TARGETS);
    if(nearby.length<3)continue;
    const start=doors(home).find(([x,z])=>available(x,z));if(!start)continue;
    const x0=Math.max(0,cx-CITY_RADIUS),z0=Math.max(0,cz-CITY_RADIUS),x1=Math.min(map.width-1,cx+CITY_RADIUS),z1=Math.min(map.height-1,cz+CITY_RADIUS);
    const w=x1-x0+1,h=z1-z0+1,n=w*h;
    if(w<=0||h<=0)continue;
    const code=(x:number,z:number)=>(x<x0||z<z0||x>x1||z>z1)?-1:(z-z0)*w+x-x0;
    const sx=start[0],sz=start[1],root=code(sx,sz);if(root<0)continue;
    const prev=new Int32Array(n).fill(-2),dist=new Uint8Array(n),queue=new Int32Array(n);
    let read=0,write=0;queue[write++]=root;prev[root]=-1;
    const horizontalFirst=[[1,0],[-1,0],[0,1],[0,-1]],verticalFirst=[[0,1],[0,-1],[1,0],[-1,0]];
    const axisVertical=nearby.filter(({m})=>Math.abs(m[1]-cz)>=Math.abs(m[0]-cx)).length*2>=nearby.length;
    while(read<write){
      const k=queue[read++]!,x=x0+k%w,z=z0+Math.floor(k/w);
      if(dist[k]!>=CITY_ROUTE_LIMIT)continue;
      const dirs=axisVertical?verticalFirst:horizontalFirst;
      for(const [dx,dz] of dirs){
        const nx=x+dx!,nz=z+dz!,j=code(nx,nz);
        if(j<0||prev[j]!==-2||!available(nx,nz))continue;
        prev[j]=k;dist[j]=dist[k]!+1;queue[write++]=j;
      }
    }
    const targets=nearby.map(({s})=>{
      const choices=doors(s).map(([x,z])=>code(x,z)).filter(k=>k>=0&&prev[k]!==-2).sort((a,b)=>dist[a]!-dist[b]!||a-b);
      return choices[0];
    }).filter((k):k is number=>k!==undefined);
    if(targets.length<3)continue;
    const startCount=pavers.length,remaining=MAX_CIVIC_PAVERS-startCount;
    const cityLimit=startCount+Math.min(CITY_BUDGET,Math.floor(remaining/(cities.length-cityIndex)));
    const path=new Set<number>(),spine=new Set<number>();
    const forward=stamps.filter(s=>s!==home&&s.owner===home.owner&&urban(s)).map(s=>({m:mid(s)})).filter(({m})=>m[1]>=front+4&&m[1]<=front+29&&Math.abs(m[0]-cx)<=14);
    if(sx===cx&&sz===front&&forward.length>=3){
      const end=Math.min(front+25,Math.max(...forward.map(({m})=>m[1])));
      for(let z=front;z<=end;z++){const k=code(cx,z);if(k<0||prev[k]===-2)break;spine.add(k);path.add(k);}
    }
    for(const goal of targets)for(let k=goal;k>=0&&!path.has(k);k=prev[k]!)path.add(k);
    const paint=(k:number,role:PaverRole=0,turn:0|1=0,junction=false)=>{if(pavers.length<cityLimit||placed.has((z0+Math.floor(k/w))*map.width+x0+k%w))emit(x0+k%w,z0+Math.floor(k/w),style,role,turn,false,junction);};
    const roads=[...path].sort((a,b)=>Number(spine.has(b))-Number(spine.has(a))||dist[a]!-dist[b]!||a-b);
    // Allocate the entire continuous main cross-section before secondary paths.
    // Where actual scenery constrains it, narrow rather than visually bridging it.
    const halfWidth=style>=4?4:3;
    const committedSpine=new Set<number>();
    for(const k of [...spine].sort((a,b)=>a-b)){
      const x=x0+k%w,z=z0+Math.floor(k/w);
      const section:{x:number;role:PaverRole}[]=[{x,role:style>=3?3:0}];
      for(const side of [-1,1]){
        const sideCells:number[]=[];
        for(let d=1;d<=halfWidth+1;d++){
          const xx=x+d*side;if(!available(xx,z))break;
          const old=placed.get(z*map.width+xx);if(old!==undefined&&pavers[old]!.style!==style)break;
          sideCells.push(xx);
        }
        for(const [i,xx] of sideCells.entries())section.push({x:xx,role:sideCells.length>=2&&i===sideCells.length-1?1:0});
      }
      const needed=section.filter(s=>!placed.has(z*map.width+s.x)).length;
      if(pavers.length+needed>cityLimit)break;
      for(const s of section)emit(s.x,z,style,s.role,0,true);
      committedSpine.add(k);
    }
    const connected=(k:number)=>{for(let j=k;j>=0;j=prev[j]!)if(spine.has(j))return committedSpine.has(j);return true;};
    for(const k of roads){if(!connected(k))continue;paint(k,style>=3&&spine.has(k)?3:0,0,!spine.has(k));}
    const plazaRadius=halfWidth+3,plazaDepth=style>=4?3:2,plazaFront=front+2;
    const squareRoad=roads.filter(k=>connected(k)&&Math.abs(x0+k%w-cx)<=plazaRadius&&Math.abs(z0+Math.floor(k/w)-plazaFront)<=plazaDepth);
    const square=new Set(squareRoad),sq=[...squareRoad];
    for(let i=0;i<sq.length;i++){
      const k=sq[i]!,x=x0+k%w,z=z0+Math.floor(k/w);
      paint(k,2);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=x+dx!,nz=z+dz!,j=code(nx,nz);
        if(j<0||square.has(j)||prev[j]===-2||Math.abs(nx-cx)>plazaRadius||Math.abs(nz-plazaFront)>plazaDepth)continue;
        square.add(j);sq.push(j);
      }
    }
    const trunk=new Map<number,number>();
    for(const goal of targets)for(let k=goal;k>=0;k=prev[k]!)trunk.set(k,(trunk.get(k)??0)+1);
    for(const k of committedSpine)trunk.set(k,Math.max(2,trunk.get(k)??0));
    const extraStreet=new Map<number,0|1>(),edges=new Map<number,0|1>();
    const passable=(k:number)=>k>=0&&prev[k]!==-2;
    const normals=(k:number):[number,number][]=>{
      const x=x0+k%w,z=z0+Math.floor(k/w),dirs:[number,number][]=[];
      const pr=prev[k]!;
      if(committedSpine.has(k))dirs.push([1,0]);
      if(pr>=0)dirs.push([z-(z0+Math.floor(pr/w)),(x0+pr%w)-x]);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const j=code(x+dx!,z+dz!);if(j>=0&&path.has(j)&&prev[j]===k)dirs.push([dz!,-dx!]);
      }
      return dirs;
    };
    for(const k of roads){
      const x=x0+k%w,z=z0+Math.floor(k/w);
      if(!placed.has(z*map.width+x)||spine.has(k))continue;
      const main=(trunk.get(k)??0)>=2;
      for(const [nx,nz] of normals(k))for(const side of [-1,1]){
        const a=code(x+nx*side,z+nz*side),b=code(x+nx*side*2,z+nz*side*2),turn:0|1=nx===0?1:0;
        if(!passable(a))continue;
        if(main){extraStreet.set(a,turn);if(passable(b))edges.set(b,turn);}
        else if(side===1){edges.set(a,turn);}
      }
    }
    const extras=[...extraStreet].sort((a,b)=>dist[a[0]]!-dist[b[0]]!||a[0]-b[0]);
    const edgeReserve=Math.max(0,Math.floor((cityLimit-pavers.length)*.32));
    const roadLimit=cityLimit-edgeReserve;
    for(const [k,turn] of extras){if(pavers.length>=roadLimit)break;paint(k,0,turn);}
    for(const [k,turn] of [...edges].sort((a,b)=>dist[a[0]]!-dist[b[0]]!||a[0]-b[0])){
      if(pavers.length>=cityLimit)break;
      if(path.has(k)||extraStreet.has(k))continue;
      const x=x0+k%w,z=z0+Math.floor(k/w);
      const adjacent=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>{
        const nx=x+dx!,nz=z+dz!;if(nx<0||nz<0||nx>=map.width||nz>=map.height)return false;
        const i=placed.get(nz*map.width+nx);return i!==undefined&&pavers[i]!.style===style&&pavers[i]!.role!==1;
      });
      if(adjacent)paint(k,1,turn);
    }
    for(const [k,turn] of extras){if(pavers.length>=cityLimit)break;paint(k,0,turn);}

  }
  return pavers;
}

/** Hand-laid stone, brick, concrete, ceramic panels, and alloy. These tiny
 * repeatable material tiles are native texture data, not a loaded asset. */
export const CIVIC_TILE_SIZE=256,CIVIC_ATLAS_SIZE=512,CIVIC_ATLAS_BYTES=1398100;
export function civicTextureData(style:PavingStyle):Uint8Array {
  const size=CIVIC_ATLAS_SIZE,tile=CIVIC_TILE_SIZE,gutter=8,inner=tile-2*gutter,data=new Uint8Array(size*size*4);
  // Primal/Agricultural/Copper custom paths are compacted earth and
  // scattered gravel, not modern curbs or historically premature paving.
  // Keep the six existing civic atlas bytes exactly unchanged.
  if(style===6){
    const colors=[[137,110,77],[163,137,99],[158,129,91],[137,110,77]] as const;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const role=Math.floor(y/tile)*2+Math.floor(x/tile),px=((x%tile-gutter+inner)%inner),py=((y%tile-gutter+inner)%inner),base=colors[role]!;
      const grain=(hash2(px,py,101)-.5)*.11,stone=hash2(Math.floor(px/3),Math.floor(py/3),102)>.985?.14:0;
      const worn=(Math.sin(px/inner*Math.PI*8+Math.cos(py/inner*Math.PI*4))*.015+Math.sin(py/inner*Math.PI*6)*.012);
      const k=(y*size+x)*4;
      for(let c=0;c<3;c++)data[k+c]=Math.max(0,Math.min(255,Math.round(base[c]!*(1+grain+worn+stone))));
      data[k+3]=255;
    }
    return data;
  }
  const road=[[119,113,99],[94,101,103],[124,76,58],[76,82,86],[61,83,98],[78,105,125]][style]!;
  const walk=[[214,196,161],[178,172,154],[202,163,122],[187,191,185],[158,185,194],[181,211,225]][style]!;
  const plaza=[[187,171,140],[156,151,135],[171,126,101],[146,154,156],[119,147,165],[137,177,200]][style]!;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const role=Math.floor(y/tile)*2+Math.floor(x/tile),bx=x%tile,by=y%tile;
    const px=((bx-gutter+inner)%inner)/inner,py=((by-gutter+inner)%inner)/inner;
    const sidewalk=role===1,square=role===2,centre=role===3;
    const base=sidewalk?walk:square?plaza:road;
    const cols=sidewalk?2:square?2:style===0?3:style===1?5:style===2?3:style===3?1:2;
    const rows=sidewalk?4:square?2:style===0?2:style===1?6:style===2?6:style===3?1:style===4?4:2;
    // Offset masonry joints from the world tile edge so neighboring road
    // cells read as a continuous material, not separate square stickers.
    const vy=py*rows+.38,row=Math.floor(vy),u=px*cols+.29+(style<=2&&!sidewalk&&!square&&(row&1)?.5:0),col=Math.floor(u);
    const fx=u-col,fy=vy-row;
    let d=Math.min(fx,fy,1-fx,1-fy);
    if(style===1&&!sidewalk&&!square){const ax=Math.max(Math.abs(fx-.5)-.33,0),ay=Math.max(Math.abs(fy-.5)-.34,0);d=.16-Math.hypot(ax,ay);}
    const seamlessConcrete=style===3&&!sidewalk&&!square;
    const joint=seamlessConcrete?0:style>=4?.018:style===1?.035:.024;
    const mortar=!seamlessConcrete&&d<joint;
    const grain=(hash2(Math.floor(px*inner),Math.floor(py*inner),71+style)-.5)*(style<=2?.085:style===3?.07:.025);
    // Periodic clean mineral variation: no dirt/weed/debris layer. The
    // same small material details meet at every repeated road cell.
    const mineral=(Math.sin(px*6.283*3+Math.sin(py*6.283*2))*.014+Math.cos(py*6.283*4+Math.sin(px*6.283*2))*.012)*(style<=3?1:.45);
    const brushed=style===5?.031*Math.sin((px+py)*6.283*7):0;
    const variation=seamlessConcrete?0:(hash2((col+cols)%cols,row%rows,17+style)-.5)*(style<=2?.10:.045);
    const bevel=seamlessConcrete?1:d<joint+.020?1.09:d<joint+.045?1.035:1;
    const curb=sidewalk&&(px<.080||px>.920),border=sidewalk&&(px<.022||px>.978);
    const circuit=style>=4&&(square||sidewalk)&&((Math.abs(px-.075)<.007)||(Math.abs(px-.925)<.007));
    const laneStripe=centre&&style>=3&&Math.abs(px-.5)<(style===3?.010:.006)&& (style!==3||py>.25&&py<.75);
    const checker=square&&style<=2&&((col+row)&1) ? .93:1;
    const k=(y*size+x)*4;
    for(let c=0;c<3;c++){
      const seam=style===5?[57,79,99][c]!:style>=4?[28,46,59][c]!:style===3?49:style===1?66:style===2?82:78;
      const cleanCurb=style>=4?[215,237,245][c]!:base[c]!+27;
      const value=laneStripe?(style===3?[211,214,207][c]!:style===4?[85,172,196][c]!:[156,218,236][c]!):circuit?[85,186,211][c]!:border?seam:curb?cleanCurb:mortar?seam:base[c]!*(bevel+grain+variation+mineral+brushed)*checker;
      data[k+c]=Math.max(0,Math.min(255,Math.round(value)));
    }
    data[k+3]=255;
  }
  return data;
}
function texture(style:PavingStyle):THREE.DataTexture {
  const size=CIVIC_ATLAS_SIZE,tex=new THREE.DataTexture(civicTextureData(style),size,size);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

interface Batch {mesh:THREE.InstancedMesh<THREE.PlaneGeometry,THREE.MeshLambertMaterial>;texture:THREE.DataTexture;roles:THREE.InstancedBufferAttribute;}
export class CivicPavingLayer {
  readonly group=new THREE.Group();
  private readonly batches=new Map<PavingStyle,Batch>();
  private readonly dummy=new THREE.Object3D();
  private readonly mapSize={value:new THREE.Vector2(1,1)};
  private readonly ground={value:null as THREE.Texture|null};
  private cells:readonly Paver[]=[];
  constructor(){this.group.name="Civic roads and squares";this.group.visible=false;}
  private get(style:PavingStyle):Batch {
    const old=this.batches.get(style);if(old)return old;
    const geometry=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
    const roles=new THREE.InstancedBufferAttribute(new Float32Array(MAX_CIVIC_PAVERS),1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("civicRole",roles);
    const tex=texture(style),material=new THREE.MeshLambertMaterial({map:tex,color:0xffffff});
    material.customProgramCacheKey=()=>"civic-paving-hd-role-v2";
    material.onBeforeCompile=shader=>{
      shader.uniforms.uCivicGround=this.ground;shader.uniforms.uCivicMap=this.mapSize;
      shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nvarying vec2 vCivicWorld; attribute float civicRole;").replace("#include <uv_vertex>",`#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv=(vec2(mod(civicRole,2.),floor(civicRole/2.))+vMapUv*.9375+.03125)*.5;
        #endif`).replace("#include <project_vertex>",`#include <project_vertex>
        vCivicWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz;`);
      shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nvarying vec2 vCivicWorld;uniform sampler2D uCivicGround;uniform vec2 uCivicMap;")
        .replace("#include <map_fragment>",`#include <map_fragment>
        float groundAO=texture2D(uCivicGround,vCivicWorld/uCivicMap).a;
        diffuseColor.rgb*=mix(vec3(.54,.56,.58),vec3(.98),smoothstep(.10,.96,groundAO));`);
    };
    const mesh=new THREE.InstancedMesh(geometry,material,MAX_CIVIC_PAVERS);mesh.count=0;mesh.visible=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.receiveShadow=true;mesh.castShadow=false;
    this.group.add(mesh);const batch={mesh,texture:tex,roles};this.batches.set(style,batch);return batch;
  }
  set(cells:readonly Paver[],map:TerrainMapView,mask:THREE.Texture):void {
    this.ground.value=mask;this.mapSize.value.set(map.width,map.height);
    if(cells.length===this.cells.length&&cells.every((p,i)=>p.key===this.cells[i]!.key&&p.style===this.cells[i]!.style&&p.x===this.cells[i]!.x&&p.z===this.cells[i]!.z&&p.role===this.cells[i]!.role&&p.turn===this.cells[i]!.turn))return;
    this.cells=cells;this.group.visible=!!cells.length;
    for(const {mesh} of this.batches.values()){mesh.count=0;mesh.visible=false;}
    for(const p of cells){
      const {mesh,roles}=this.get(p.style);
      this.dummy.position.set(p.x,.037,p.z);this.dummy.rotation.y=(p.turn??0)*Math.PI/2;this.dummy.updateMatrix();roles.setX(mesh.count,p.role??0);mesh.setMatrixAt(mesh.count++,this.dummy.matrix);
    }
    for(const {mesh,roles} of this.batches.values())if(mesh.count){mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;roles.needsUpdate=true;mesh.computeBoundingSphere();}
  }
  get instanceCount():number {return this.cells.length;}
  get activeStyles():number[]{return [...new Set(this.cells.map(p=>p.style))].sort((a,b)=>a-b);}
  get textureBytes():number {return this.batches.size*CIVIC_ATLAS_BYTES;} // 512×512 RGBA plus complete mip chain
  drawCalls():number {let n=0;for(const {mesh} of this.batches.values())if(mesh.visible)n++;return n;}
  dispose():void {for(const {mesh,texture} of this.batches.values()){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();texture.dispose();}this.batches.clear();this.group.clear();}
}
