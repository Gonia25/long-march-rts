/**
 * Rebuild the command and selection atlas with node tools/era-portraits.mjs.
 * This is an offline orthographic bake of the actual indexed close meshes.
 * A small software rasterizer lets us light and supersample even on a build
 * machine with no GPU or browser. No external art or runtime baker.
 */
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "vite";
import sharp from "sharp";

const COLUMNS=16, ROWS=13, CELL=64;
const S=CELL*4, W=S*COLUMNS, H=S*ROWS;
const radians=Math.PI/180;
const walking=new Set(["axe","spear","blade","shield","bow","crossbow","oracle","leader","healer","scout",
  "assassin","shooter","longarm","marksman","heavy","launcher","avatar"]);
const aircraft=new Set(["jet","prop","rotor","drone"]);
const ships=new Set(["raft","sail","steamer","warship","sub","carrier"]);
const clamp=x=>Math.min(1,Math.max(0,x));
const square=x=>x*x;

function framing({id,model}) {
  if(walking.has(model)) {
    const hero=model==="leader", tall=hero?1.07:1;
    const lift=model==="avatar" || id==="merc_void_corsair" ? .235 : 0;
    if(id==="copper_axeman")return [-8,10,[-.09,1.291,.131,.944]];
    if(id==="storm_caller")return [-36,8,[-.095,1.301,.113,1.13]];
    const left=["axe","spear","blade","leader","oracle","assassin","marksman","crossbow"].includes(model);
    if(model==="bow")return [id==="shortbowman"?-27:-42,9,[.043,1.321,.083,.905]];
    if(model==="scout")return [-29,10,[.17,.789,.031,1.77]];
    if(model==="healer")return [-27,10,[.069,1.166,.107,1.15]];
    if(model==="avatar")return [-19,7,[0,1.617,.034,1.07]];
    const crown=id==="assault_grenadier" || id==="hero_a2" || id==="hero_a7" || id==="hero_a15";
    const plume=id==="legionary" || id==="halberdier" || id==="alloy_phalanx";
    const span=crown||plume?.985:model==="launcher"?.954:.845;
    return [left?-23:27,9,[0,1.339*tall+lift,.044,span*tall]];
  }
  if(model==="horse")return [id==="horse_archer"?-48:46,12,[0,1.154,.167,1.62]];
  if(aircraft.has(model))return [id.endsWith("bomber")?-34:36,34];
  if(ships.has(model))return [-47,26];
  if(model==="building")return [id.endsWith("_wall")?-28:-34,24];
  return [-35,21];
}

/** Project world positions onto the screen or the light's shadow plane.
 * Positive depth is closer to the eye. Portrait crops are in model space. */
function project(p,size,yaw,pitch,crop) {
  const c=Math.cos(yaw*radians),s=Math.sin(yaw*radians);
  const v=Math.cos(pitch*radians),w=Math.sin(pitch*radians);
  const x=new Float32Array(p.count),y=new Float32Array(p.count),z=new Float32Array(p.count);
  for(let i=0;i<p.count;i++) {
    const dx=p.getX(i),dy=p.getY(i),dz=p.getZ(i),d=s*dx+c*dz;
    x[i]=c*dx-s*dz;
    y[i]=w*d-v*dy;
    z[i]=w*dy+v*d;
  }
  const lowX=Math.min(...x),lowY=Math.min(...y),highX=Math.max(...x),highY=Math.max(...y);
  let midX=(highX+lowX)*.5,midY=(highY+lowY)*.5,span=Math.max(highX-lowX,highY-lowY)*1.074;
  if(crop) {
    const [dx,dy,dz,width]=crop;
    midX=c*dx-s*dz;
    midY=w*(s*dx+c*dz)-v*dy;
    span=width;
  }
  const scale=size/span;
  for(let i=0;i<p.count;i++) {
    x[i]=(x[i]-midX)*scale+size*.5;
    y[i]=(y[i]-midY)*scale+size*.5;
    z[i]*=scale;
  }
  return {x,y,z,size,dir:[s*v,w,c*v]};
}

/** Keep only the nearest front face. Barycentric weights address the same
 * compressed UVs, masks and normals as the running game. */
function raster(ix,view,shadow=false) {
  const {x,y,z,size}=view;
  const depth=new Float32Array(size*size).fill(-Infinity);
  const weight=shadow ? null : new Float32Array(size*size*2);
  const face=shadow ? null : new Uint32Array(size*size);
  for(let j=0;j<ix.length;j+=3) {
    const a=ix[j],b=ix[j+1],c=ix[j+2];
    const ax=x[a],ay=y[a],az=z[a];
    const dx=x[b]-ax,dy=y[b]-ay,dz=z[b]-az;
    const ex=x[c]-ax,ey=y[c]-ay,ez=z[c]-az;
    const det=dx*ey-ex*dy;
    if(det>=-.0001)continue;
    const x0=Math.max(0,Math.floor(Math.min(ax,x[b],x[c]))), x1=Math.min(size,Math.ceil(Math.max(ax,x[b],x[c])));
    const y0=Math.max(0,Math.floor(Math.min(ay,y[b],y[c]))), y1=Math.min(size,Math.ceil(Math.max(ay,y[b],y[c])));
    for(let r=y0;r<y1;r++)for(let q=x0;q<x1;q++) {
      const u=q+.5-ax,v=r+.5-ay;
      const m=(u*ey-v*ex)/det,n=(v*dx-u*dy)/det;
      if(m<0 || n<0 || m+n>1)continue;
      const d=az+m*dz+n*ez,k=q+size*r;
      if(d<=depth[k])continue;
      depth[k]=d;
      if(!shadow) {
        face[k]=j;
        weight[k*2]=m;
        weight[k*2+1]=n;
      }
    }
  }
  return {...view,depth,face,weight};
}

function sample(texture,x,y,ch=0) {
  const u=clamp(x)*(texture.width-1),v=clamp(y)*(texture.height-1);
  const stride=texture.width*texture.channels, step=texture.channels;
  const a=Math.floor(u),b=Math.floor(v),pos=a*step+b*stride+ch;
  const t=u-a,h=v-b,data=texture.data;
  return ((data[pos]*(1-t)+data[pos+step]*t)*(1-h)+(data[pos+stride]*(1-t)+data[pos+step+stride]*t)*h)/255;
}

function keyLight(shadow,x,y,depth) {
  let lit=0;
  const k=Math.floor(x)+Math.floor(y)*shadow.size;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
    if(shadow.depth[k+dy*shadow.size+dx]<depth+1.35)lit++;
  return .32+.68*lit/9;
}

function recess(depth,k) {
  let shade=0;
  for(let r=3;r<=12;r+=9) {
    for(const off of [-r,r,-S*r,S*r]) {
      const gap=depth[k+off]-depth[k];
      if(gap>r && gap<56)shade+=(1-gap/56);
    }
  }
  return 1-.063*shade;
}

function encode(light) {
  const exposed=Math.sqrt(Math.max(0,light));
  return Math.min(255,Math.round(262*exposed/(.923+.151*exposed)));
}

function portrait(dst,offset,look,g,texture) {
  const isBuilding=look.model==="building";
  const [yaw,pitch,crop]=framing(look);
  const {position,normal,color,teamMask,uv,finish}=g.attributes,ix=g.index.array;
  const view=raster(ix,project(position,S,yaw,pitch,crop));
  const shadow=raster(ix,project(position,384,yaw-47,43),true);
  const {depth,face,weight,dir}=view;
  const [lx,ly,lz]=shadow.dir;
  const lightDir=[lx+dir[0],ly+dir[1],lz+dir[2]];
  const half=lightDir.map(k=>k/Math.hypot(...lightDir));
  const rimYaw=(yaw+113)*radians;
  const rx=Math.sin(rimYaw),rz=Math.cos(rimYaw);
  const team=[.064,.158,.63];
  let visible=0;
  for(let r=0;r<S;r++)for(let q=0;q<S;q++) {
    const k=q+r*S,p=offset+(r*W+q)*3;
    if(depth[k]===-Infinity) {
      const x=q/S-.53,y=r/S-.39;
      const glow=clamp(1-2.51*(x*x+y*y));
      const grain=(((k*8317)^(k*311)>>5)&31)/12;
      dst[p]=26+grain+58*glow;
      dst[p+1]=17+grain+38*glow;
      dst[p+2]=13+grain+22*glow;
      continue;
    }
    visible++;
    const j=face[k],a=ix[j],b=ix[j+1],c=ix[j+2];
    const m=weight[k*2],n=weight[k*2+1],o=1-m-n;
    const interp=arr=>o*arr[a]+m*arr[b]+n*arr[c];
    const value=(attr,axis)=>o*attr.getComponent(a,axis)+m*attr.getComponent(b,axis)+n*attr.getComponent(c,axis);
    const nx=value(normal,0),ny=value(normal,1),nz=value(normal,2);
    const inv=1/Math.max(.001,Math.hypot(nx,ny,nz));
    const direct=clamp((nx*lx+ny*ly+nz*lz)*inv);
    const rim=clamp((nx*rx+nz*rz+.27*ny)*inv);
    const spec=clamp((nx*half[0]+ny*half[1]+nz*half[2])*inv)**24;
    const key=keyLight(shadow,interp(shadow.x),interp(shadow.y),interp(shadow.z));
    const ao=recess(depth,k)*(isBuilding ? value(finish,1)/255:1);
    const u=value(uv,0),v=value(uv,1),mask=value(teamMask,0);
    const tile=isBuilding ? finish.getX(a) : -1;
    const grain=isBuilding ? 1 : .052+2.11*square(sample(texture,u,v));
    const sun=1.56*direct*key,gloss=(.119*spec*key+.19*rim*rim);
    for(let ch=0;ch<3;ch++) {
      let paint=value(color,ch);
      if(!isBuilding) {
        const ink=square(mask)*.69;
        paint=(square(paint)*(1-ink)+team[ch]*(.28+.47*paint)*ink)*grain;
      } else {
        const ink=clamp(2*mask-1);
        const pigment=sample(texture,u,1-v,ch);
        paint=paint*square(pigment)*(1-ink)+ink*team[ch]*(.49+pigment);
      }
      const fill=(.24+.042*ch)*(1+.31*ny);
      let rgb=((fill+sun*(1-.115*ch))*paint+gloss*(1-.196*ch))*ao;
      if(tile===7 || tile===6 || tile===12)rgb=paint*1.48;
      if(tile===16)rgb=[.18,.135,.92][ch]+rim*.53;
      if(tile===18)rgb=[1,.217,.039][ch];
      dst[p+ch]=encode(rgb);
    }
  }
  if(visible<S*S*.067)throw Error("Inadequate model coverage for "+look.id);
}

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},logLevel:"error"});
try {
  const load=p=>server.ssrLoadModule("/src/"+p+".ts");
  const {eraPortraitIds}=await load("ui/hud/eraPortraits");
  if(eraPortraitIds.length>COLUMNS*ROWS || new Set(eraPortraitIds).size!==eraPortraitIds.length) {
    throw Error("Bad or duplicate portrait index");
  }
  const {buildEraUnitKit}=await load("render/eraUnits/index");
  const {lookFor}=await load("render/eraUnits/wardrobe");
  const {swatches}=await load("render/eraUnits/surfaces");
  const {buildEraBuilding}=await load("render/era2/architecture");
  const forms=JSON.parse(await readFile("data/buildings.json","utf8"));
  const buildings=new Map(forms.filter(x=>x.age>1).map(x=>[x.id,x]));
  const {data,info}=await sharp("public/assets/eras/masonry.webp").removeAlpha().raw().toBuffer({resolveWithObject:true});
  const masonry={...info,data};
  const sheet=swatches(),cloth={...sheet.image,channels:1};
  const output=Buffer.alloc(W*H*3,17);
  for(const [k,id] of eraPortraitIds.entries()) {
    const building=buildings.get(id);
    const look=building ? {id,model:"building"} : lookFor(id);
    const [w,d]=building ? building.footprint.split("x").map(Number) : [];
    const kit=building ? buildEraBuilding(id,w,d,"Hearth-Timber") : buildEraUnitKit(id);
    const offset=3*S*((k%COLUMNS)+W*Math.floor(k/COLUMNS));
    portrait(output,offset,look,kit.close,building ? masonry : cloth);
    for(const g of new Set(Object.values(kit)))g.dispose();
  }
  sheet.dispose();
  const webp=await sharp(output,{raw:{width:W,height:H,channels:3}})
    .resize(COLUMNS*CELL,ROWS*CELL).webp({quality:91,effort:6}).toBuffer();
  if(webp.length>240*1024)throw Error("Portrait sheet exceeds the 240 KiB target");
  await mkdir("public/assets/eras",{recursive:true});
  await writeFile("public/assets/eras/portraits.webp",webp);
  console.log(eraPortraitIds.length+" portraits, "+webp.length+" bytes");
} finally {
  await server.close();
}
