/**
 * The king's portrait. All the control points are original, in millimetres
 * relative to the head joint. The brow, cheek and nose belong to the same
 * continuous surface. Fine work follows that surface, including the curled
 * edges of the lids and the two wings of the moustache. +Z is forward.
 *
 * The three smaller heads have their own cuts, with no concealed fine mesh.
 * This recipe runs only at asset bake time.
 */
import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';

const { sin, cos, PI, abs, min, max } = Math;
const tau = PI * 2;
const mix = (a,b,t) => a+(b-a)*t;
const limit = (x,lo=0,hi=1) => max(lo,min(hi,x));
const range = (n,f) => Array.from({length:n},(_,i)=>f(i));
const reflect = row => [...row.slice(1).reverse().map(([x,...p])=>[-x,...p]),...row];
const sides = [-1,1];
const bronze = 0xb4704b, umber = 0x413731, dark = 0x1d1513;
const matte = 0, flesh = 1, hair = 2;

// A free margin between the hide and the pin strip on the existing loom
// sheet. Five texels on each side continue the fibres for lower mips.
// Straight and curled filaments are drawn in the direction of growth.
const fibreX=784, fibreY=893, fibreWidth=215, fibreHeight=48;
const plain=[1017/1024,929/1024];
export function paintBeard(pixels) {
  let seed=10571;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const buffer=new Float32Array(fibreWidth*fibreHeight);
  for(let y=0;y<fibreHeight;y++)for(let x=0;x<fibreWidth;x++) {
    const u=x-.5*fibreWidth;
    const strand=x+2.94*sin(x*.29-y*.39)+1.7*cos(x*.17+y*.44)+y*u*.003;
    const curl=sin(.68*strand+.67*sin(y*.41));
    buffer[y*fibreWidth+x]=166+19*curl+9*cos(1.09*strand)+11*sin(.12*x+.47*y)+28*(rand()-.5);
  }
  // Taper both ends of each mark, leaving the occasional pale tip or
  // dark lock broad enough to keep its direction at tactical distance.
  for(let i=0;i<955;i++) {
    const x0=rand()*fibreWidth, y0=rand()*(fibreHeight+10)-10;
    const length=3+rand()*7, wave=rand()*tau, amp=.7+rand()*2.66;
    const slope=(.5-x0/fibreWidth)*.97+.39*(rand()-.5);
    const value=rand()<.52?-49:rand()<.24?84:52;
    for(let j=0;j<length;j++){
      const y=Math.floor(y0+j);
      if(y<0 || y>=fibreHeight)continue;
      const x=x0+slope*j+amp*sin(wave+.24*j);
      const ink=value*sin(PI*j/length)**.64;
      for(let k=Math.floor(x);k<=Math.floor(x)+1;k++) {
        if(k>=0 && k<fibreWidth)buffer[y*fibreWidth+k]+=ink*(1-abs(x-k));
      }
    }
  }
  for(let y=0;y<fibreHeight;y++)for(let x=0;x<fibreWidth;x++){
    const i=((y+fibreY)*1024+x+fibreX)*3;
    const shade=limit(buffer[y*fibreWidth+x],63,250);
    pixels[i]=shade;
    pixels[i+1]=shade*.986;
    pixels[i+2]=shade*.976;
  }
}

// The lateral stations turn sharply at the side of the nose, the malar
// eminence and the temple. The lower jaw narrows toward the neck socket.
const stations = [0,5,10,14,18,23,29,36,43,50,57,65,73,80,85,89];
// Height, fractional width, then depth at each lateral station.
const planes = [
  [-16,.39,  92, 92, 92, 91, 91, 90, 88, 85, 82, 79, 74, 68, 61, 54,46,36],
  [ -7,.62, 110,110,110,110,109,108,106,102, 97, 94, 88, 80, 68, 56,42,23],
  [  4,.74, 110,110,110,109,108,107,105,102, 96, 92, 87, 79, 68, 55,40,16],
  [ 11,.80, 106,106,106,106,106,105,103,100, 95, 91, 86, 77, 65, 53,38,12],
  [ 18,.84, 108,108,108,107,106,104,102, 98, 93, 89, 84, 76, 64, 51,36, 9],
  [ 25,.87, 109,110,109,108,107,105,102, 98, 93, 89, 83, 75, 63, 50,35, 7],
  [ 32,.89, 109,111,110,109,108,105,102, 97, 93, 89, 83, 75, 63, 50,35, 6],
  [ 38,.91, 112,113,111,110,108,105,101, 97, 94, 90, 84, 76, 64, 51,36, 5],
  [ 42,.92, 133,130,122,119,118,111,101, 97, 94, 91, 85, 76, 63, 49,35, 5],
  [ 46,.93, 141,139,130,126,127,121,105,100, 97, 94, 88, 79, 66, 52,36, 4],
  [ 50,.94, 142,141,136,127,129,122,106,102,100, 98, 93, 83, 71, 56,39, 4],
  [ 55,.96, 141,140,133,123,123,117,106,103,102,101, 96, 86, 73, 58,40, 4],
  [ 60,.97, 138,134,126,118,113,108,104,103,103,103, 98, 89, 76, 60,42, 4],
  [ 67,.99, 133,130,120,111,105,101,100,100,101,101, 97, 88, 75, 61,42, 4],
  [ 73,  1, 127,124,115,107,101, 96, 94, 94, 95, 96, 93, 84, 72, 59,41, 4],
  [ 78,  1, 123,120,111,103, 97, 93, 90, 89, 89, 90, 88, 79, 68, 55,39, 4],
  [ 83,.99, 119,116,108,100, 96, 92, 89, 87, 87, 88, 86, 77, 65, 53,38, 4],
  [ 89,.98, 115,112,104,100, 97, 94, 93, 92, 90, 88, 85, 76, 64, 51,37, 4],
  [ 94,.98, 113,112,109,109,108,106,104,101, 99, 96, 90, 80, 67, 52,38, 4],
  [100,.99, 116,116,116,116,116,116,115,113,109,103, 95, 83, 69, 54,39, 4],
  [106,  1, 115,114,114,115,115,114,113,111,108,102, 94, 83, 70, 55,39, 4],
  [114,  1, 110,109,109,110,110,109,108,106,103, 98, 92, 83, 72, 56,39, 4],
  [124,  1, 106,106,106,106,105,105,104,102, 99, 95, 90, 82, 70, 56,39, 4],
  [135,.99, 104,104,104,103,103,102,101, 99, 96, 92, 87, 79, 68, 54,38, 4],
  [148,.96, 100,100, 99, 99, 98, 97, 96, 94, 91, 87, 82, 74, 64, 51,36, 4],
];
function depth(x,y) {
  function row(r) {
    const u=min(89,abs(x)/r[1]);
    let j=1;
    while(j<stations.length-1 && u>stations[j]) j++;
    return mix(r[j+1],r[j+2],(u-stations[j-1])/(stations[j]-stations[j-1]));
  }
  let i=1;
  while(i<planes.length-1 && y>planes[i][0]) i++;
  const a=planes[i-1], b=planes[i];
  return mix(row(a),row(b),limit((y-a[0])/(b[0]-a[0])));
}

// Interpolate landmarks along curved hairlines and brows. End tangents
// use the one-sided chord, so that the last tuft has no flare.
function curve(points,t) {
  const u=limit(t)*(points.length-1), i=min(points.length-2,Math.floor(u)), f=u-i;
  const a=points[max(0,i-1)], b=points[i], c=points[i+1], d=points[min(points.length-1,i+2)];
  return b.map((v,j)=>v+.5*f*((c[j]-a[j])+f*((2*a[j]-5*v+4*c[j]-d[j])+
    f*(-a[j]+3*v-3*c[j]+d[j]))));
}

// Weight by corner angle on the facial planes. An under-eye wrinkle
// can meet a broad cheek and the side of the nose at the same vertex.
// Area weights would pull that vertex toward the largest triangle.
function portraitNormals(geo,end) {
  const pos=geo.attributes.position, nor=geo.attributes.normal;
  const order=geo.index.array;
  const sum=new Float32Array(pos.count*3);
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
  const cross=new THREE.Vector3();
  for(let i=0;i<end;i+=3) {
    for(let j=0;j<3;j++){
      const index=order[i+j];
      a.fromBufferAttribute(pos,index);
      b.fromBufferAttribute(pos,order[i+(j+1)%3]).sub(a);
      c.fromBufferAttribute(pos,order[i+(j+2)%3]).sub(a);
      cross.crossVectors(b,c);
      const angle=Math.atan2(cross.length(),b.dot(c));
      cross.setLength(angle);
      sum[3*index]+=cross.x;
      sum[3*index+1]+=cross.y;
      sum[3*index+2]+=cross.z;
    }
  }
  for(let i=0;i<pos.count;i++) {
    a.fromArray(sum,3*i);
    if(a.lengthSq()<1e-8)continue;
    a.normalize();
    nor.setXYZ(i,a.x,a.y,a.z);
  }

  // Soften the transition from the wing of the nose to the broad cheek
  // without blunting the bridge or blurring the silhouette of the jaw.
  const neighbours=new Float32Array(pos.count*3);
  for(let i=0;i<end;i+=3)for(let j=0;j<3;j++){
    const index=order[i+j];
    for(let k=1;k<=2;k++) {
      const other=order[i+(j+k)%3];
      a.fromBufferAttribute(pos,index);
      b.fromBufferAttribute(pos,other);
      const weight=1/(.0036+a.distanceTo(b));
      c.fromBufferAttribute(nor,other).multiplyScalar(weight);
      neighbours[3*index]+=c.x;
      neighbours[3*index+1]+=c.y;
      neighbours[3*index+2]+=c.z;
    }
  }
  for(let i=0;i<pos.count;i++) {
    const x=abs(pos.getX(i)), y=pos.getY(i), z=pos.getZ(i);
    const weight=.69*limit((x-.017)/.012)*limit((.077-x)/.015)*
      limit((y-.026)/.019)*limit((.085-y)/.018)*limit((z-.047)/.031);
    if(weight<=0)continue;
    b.fromArray(neighbours,3*i).normalize();
    a.fromBufferAttribute(nor,i).lerp(b,weight).normalize();
    nor.setXYZ(i,a.x,a.y,a.z);
  }
}

// Contact shade on a much shorter scale than the body's cloth shadows.
// A fixed cosine-weighted hemisphere stays deterministic across bakes.
// Keep catchlights clear and tint only the ambient channel, leaving the
// player's moving sun and skin highlights in the renderer.
function contactShade(geometry) {
  const { position,normal,_surface }=geometry.attributes;
  const vertices=range(position.count,i=>new THREE.Vector3().fromBufferAttribute(position,i));
  const indices=geometry.index.array;
  const tree=new Octree();
  for(let i=0;i<indices.length;i+=3) {
    tree.addTriangle(new THREE.Triangle(vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]));
  }
  tree.build();
  const rays=range(24,i=>{
    const angle=i*PI*(3-Math.sqrt(5)), r=Math.sqrt((i+.5)/24);
    return [r*cos(angle),r*sin(angle),Math.sqrt(1-r*r)];
  });
  const n=new THREE.Vector3(), t=new THREE.Vector3(), b=new THREE.Vector3();
  const ray=new THREE.Ray();
  for(let i=0;i<vertices.length;i++) {
    if(!(_surface.getY(i) || _surface.getZ(i)) || vertices[i].y>.143)continue;
    n.fromBufferAttribute(normal,i);
    t.set(abs(n.y)>.9?1:0,abs(n.y)>.9?0:1,0).cross(n).normalize();
    b.crossVectors(n,t);
    ray.origin.copy(vertices[i]).addScaledVector(n,.00049);
    let shadow=0;
    for(const [x,y,z] of rays) {
      ray.direction.copy(n).multiplyScalar(z).addScaledVector(t,x).addScaledVector(b,y);
      const hit=tree.rayIntersect(ray);
      if(hit && hit.distance<.041) shadow+=1-hit.distance/.041;
    }
    _surface.setX(i,_surface.getX(i)*(1-.77*shadow/rays.length));
  }
}

export function face(level=0) {
  const xyz=[], rgb=[], surface=[], indices=[], uv=[], palette=new Map();
  // Keep the full band seat above the temple while drawing in the
  // lower jaw. The same proportions are used at all four distances.
  function contour(x,y) {
    const t=limit((y-39)/86);
    return x*(.883+.117*t*t*(3-2*t));
  }
  function point(x,y,z,ink=bronze,light=1,type=flesh,ao=1) {
    const i=xyz.length/3;
    let c=palette.get(ink);
    if(!c) { c=new THREE.Color(ink); palette.set(ink,c); }
    xyz.push(.001*contour(x,y),.001*y,.001*z);
    uv.push(...plain);
    rgb.push(limit(c.r*light),limit(c.g*light),limit(c.b*light));
    surface.push(ao,type===flesh?1:0,type===hair?.5:0,0);
    return i;
  }
  function fibres(id,u,v) {
    uv[id*2]=(fibreX+5+(fibreWidth-10)*limit(u))/1024;
    uv[id*2+1]=(fibreY+5+(fibreHeight-10)*limit(v))/1024;
    return id;
  }
  function tri(a,b,c,flip=false) {
    if(a!==b && a!==c && b!==c) indices.push(a,flip?c:b,flip?b:c);
  }
  function join(a,b,flip=false,closed=false) {
    for(let i=0;i<a.length-(closed?0:1);i++){
      const j=(i+1)%a.length;
      tri(a[i],a[j],b[i],flip);
      tri(b[i],a[j],b[j],flip);
    }
  }
  function cap(row,p,flip=false) {
    for(let i=0;i<row.length;i++) tri(row[i],row[(i+1)%row.length],p,flip);
  }
  function grid(n,m,fn,flip=false,closed=false) {
    let a;
    for(let j=0;j<=m;j++) {
      const b=range(closed?n:n+1,i=>fn(i/n,j/m,i,j));
      if(a)join(a,b,flip,closed);
      a=b;
    }
  }

  // Match neighbouring sections with different station counts. A straight
  // cheek needs a fraction of the samples that define the nose and eyes.
  function bridge(a,b) {
    for(let i=0,j=0;i+1<a.length || j+1<b.length;){
      const stepA=i+1<a.length && (j+1===b.length ||
        abs(a[i+1][0]-b[j][0])<abs(a[i][0]-b[j+1][0]));
      if(stepA){tri(a[i][1],a[i+1][1],b[j][1]);i++;}
      else {tri(b[j][1],a[i][1],b[j+1][1]);j++;}
    }
  }

  function cranium() {
    // Red warmth where the skin is thin. Deep pockets around the nose
    // and temples are painted much cooler than the bridge and cheeks.
    let prev;
    const underside=point(0,-11,28,bronze,.54);
    const left=[],right=[];
    for(const [y,width,...zs] of planes) {
      const selected=y<8 ? [0,5,8,11,13,15] :
        y<32 ? [0,4,7,9,11,13,15] :
        y<42 ? [0,1,3,5,6,8,10,12,14,15] :
        y<68 ? [0,1,2,3,4,5,6,7,8,9,10,12,14,15] :
        y<112 ? [0,2,3,4,5,6,7,8,9,10,12,14,15] :
        [0,1,2,4,7,9,11,13,14,15];
      const row=range(31,i=>i).filter(i=>selected.includes(abs(i-15))).map(i=>{
        const j=abs(i-15), x=(i<15?-1:1)*stations[j]*width, u=abs(x);
        const at=(a,b,w,h)=>Math.exp(-((u-a)**2/w**2+(y-b)**2/h**2));
        const socket=at(33,85,24,11), temple=at(73,89,13,22), hollow=at(58,38,19,12);
        const lip=at(9,43,13,4), crease=at(25,49,4,10), cheek=at(49,60,19,10);
        const cast=at(5,111,3,13);
        const fold=at(24+(49-y)*.57,37,3.8,19);
        const warmth=.74*at(48,57,25,18)+.58*at(10,52,16,9);
        const tone=(1+.015*sin(j*137+y*2.7)+.18*cheek+.14*at(2,67,7,21)-
          .32*socket-.26*temple-.22*hollow-.22*lip-.26*crease-.105*fold-.135*cast);
        const occlusion=1-.24*socket-.19*temple-.21*lip-.24*limit((y-107)/23);
        return [i,point(x,y,zs[j],warmth>.29?0xbd7148:bronze,tone,flesh,occlusion)];
      });
      if(prev)bridge(prev,row);
      else for(let i=1;i<row.length;i++)tri(row[i][1],row[i-1][1],underside);
      left.push(row[0][1]);right.push(row.at(-1)[1]);prev=row;
    }
    // A compact occipital dome under the crown. Each rear course meets
    // the same left/right endpoints as the front of the head.
    let back, previous;
    const heights=[0,2,5,9,13,18,24];
    for(const k of heights) {
      const [y,width]=planes[k], z=planes[k].at(-1);
      const nape=limit((y+16)/85);
      const rear=range(10,i=>{
        if(!i)return right[k];
        if(i===9)return left[k];
        const a=i/9*PI;
        const wave=cos(4.86*i+y*1.41);
        const curls=k>=5;
        const bump=curls ? 2.26+wave : 0;
        return point((89*width+bump)*cos(a),y,z-(44+72*nape+bump)*sin(a),
          curls?umber:bronze,curls?1+.31*wave:.68,curls?hair:flesh);
      });
      if(back) {
        join(back.slice(1,-1),rear.slice(1,-1));
        for(let l=previous;l<k;l++) {
          tri(right[l],back[1],right[l+1]);
          tri(left[l],back.at(-2),left[l+1],true);
        }
        tri(back[1],rear[1],right[k]);
        tri(back.at(-2),rear.at(-2),left[k],true);
      }
      else for(let i=1;i<rear.length;i++)tri(rear[i],rear[i-1],underside);
      back=rear;previous=k;
    }
    let crown=[...prev.map(p=>p[1]),...back.slice(1,-1)];
    for(const [y,x,z,n] of [[187,73,82,12],[214,45,51,8]]){
      const ring=range(n,i=>point(-x*cos(tau*i/n),y,z*sin(tau*i/n)-5,bronze,.8));
      const closed=a=>[...a,a[0]].map((v,i)=>{
        const angle=Math.atan2(xyz[3*v+2],-xyz[3*v])/tau;
        return [i===0?0:i===a.length?1:angle<0?angle+1:angle,v];
      });
      bridge(closed(crown),closed(ring));
      crown=ring;
    }
    cap(crown,point(0,227,-7,bronze,.79));
  }

  // Sample the actual triangles for fine marks rather than interpolating
  // the original landmarks. At a crow's foot the difference is visible
  // even when a fold is less than a millimetre above the cheek.
  let skinEnd=0;
  const feathered=[];
  function contact(x,y) {
    const px=contour(x,y)*.001,py=y*.001;
    for(let i=0;i<skinEnd;i+=3) {
      const a=indices[i]*3, b=indices[i+1]*3, c=indices[i+2]*3;
      const u=xyz[b]-xyz[a],v=xyz[b+1]-xyz[a+1];
      const w=xyz[c]-xyz[a],h=xyz[c+1]-xyz[a+1];
      const area=u*h-w*v;
      if(area<=0)continue;
      const dx=px-xyz[a],dy=py-xyz[a+1];
      const p=(dx*h-dy*w)/area, q=(dy*u-dx*v)/area;
      if(p>=0 && q>=0 && p+q<=1)
        return {z:(xyz[a+2]*(1-p-q)+xyz[b+2]*p+xyz[c+2]*q)*1000, a:a/3,b:b/3,c:c/3,p,q};
    }
    return {z:depth(x,y)};
  }
  // Fade fine folds into the normal and colour of the underlying skin.
  // This is baked into the final arrays, with no second layer in the shader.
  function feather(id,hit,weight) {
    if(hit.a!==undefined && weight>0)feathered.push({id,hit,weight});
    return id;
  }
  function finishFolds(geometry) {
    const {normal,color,_surface}=geometry.attributes;
    for(const {id,hit:{a,b,c,p,q},weight} of feathered) {
      for(const attr of [normal,color,_surface]) {
        for(let i=0;i<attr.itemSize;i++){
          const base=attr.getComponent(a,i)*(1-p-q)+attr.getComponent(b,i)*p+attr.getComponent(c,i)*q;
          attr.setComponent(id,i,mix(attr.getComponent(id,i),base,weight));
        }
      }
    }
    geometry.normalizeNormals();
  }
  function weather() {
    skinEnd=indices.length;
    function crease(side,trace,n,width,opacity) {
      grid(n,3,(t,r,i,j)=>{
        const [u,v]=curve(trace,t);
        const [x0,y0]=curve(trace,t-.04),[x1,y1]=curve(trace,t+.04);
        const length=Math.hypot(x1-x0,y1-y0);
        const taper=.085+.915*sin(PI*t)**.54;
        const off=(r-.5)*taper*width;
        const x=side*(u-off*(y1-y0)/length);
        const y=v+off*(x1-x0)/length;
        const hit=contact(x,y);
        const z=hit.z+.37+taper*width*[.012,.025,.089,.02][j];
        const wash=1+opacity*taper*[-.08,-.41,.11,.015][j];
        const id=point(x,y,z,bronze,wash,flesh,1-.21*opacity*Number(j===1));
        return feather(id,hit,1-taper*[0,.92,.72,0][j]);
      },side<0);
    }
    for(const s of sides) {
      crease(s,[[23,51],[25,44],[30,37],[34,28],[36,21]],6,5.3,.73);
      crease(s,[[51,79],[57,76.8],[64,75.2+s]],3,2.52,.61);
      crease(s,[[52,81],[58,80],[68,80.6+s]],3,1.97,.61);
      crease(s,[[7,100],[5.3,105],[6,112],[10,115+.7*s]],4,2.68,.54);
      crease(s,[[20,72],[25,69.7],[33,68.3],[44,69.4],[54,74]],6,3.8,.74);
    }
  }

  function eye(side) {
    // The upper eyelid cuts across the iris. The outer canthus sits
    // slightly higher than the inner one. The lid margins, lower bag and
    // supraorbital fold are modeled separately from the exposed eye.
    const flip=side<0;
    const aperture=t=> {
      const curve=sin(PI*t)**.77;
      const base=79.78+2.86*t+.27*side;
      const lo=base-.38-3.36*curve*(.84+.32*t);
      const hi=base+.23+4.39*curve*(1.19-.38*t);
      return [lo,hi];
    };
    const x0=17.28, span=35.48;
    const globe=(x,y)=>{
      const dx=x-34.6, dy=y-81;
      return 97.9-.316*dx-.011*dx*dx-.019*dy*dy;
    };
    grid(12,2,(t,r)=>{
      const x=x0+t*span, [lo,hi]=aperture(t);
      const y=mix(lo,hi,r);
      return point(side*x,y,globe(x,y),t<.12?0x9d5540:0xd6c09e,
        (.56+.44*sin(PI*t))*(1-.65*r*r),matte,.96);
    },flip);

    for(const upper of [false,true]) {
      // Height, roll, pigment, light and ambient occlusion.
      const cuts=upper?[
        [0,.62,0x211412,.62,.68],[1.25,1.5,0x251713,.88,.79],
        [2.75,2.6,0x95513b,1,.95],[4.4,1.81,0xa86247,1,1],
        [6.1,.42,0x572a22,.84,.71],[10.9,.05,bronze,.9,.95],
      ]:[
        [0,.53,0x442921,.86,.78],[1.18,1.06,0xa4604d,.98,.93],
        [2.65,1.38,0xc47555,1.02,1],[5.02,.37,0x92503b,.94,.88],
        [8.75,2.19,0xb36a48,.99,.97],[14.5,-.05,bronze,1,1],
      ];
      grid(11,cuts.length-1,(t,r,i,j)=>{
        const x=x0+t*span+(upper?2:6)*r*r*(2*t-1);
        const margin=aperture(t)[upper?1:0];
        const [rise,roll,pigment,tone,ao]=cuts[j];
        const blend=.12+.88*sin(PI*t)**.48;
        const y=margin+(upper?1:-1)*rise*blend;
        const hit=contact(side*x,y);
        const z=mix(globe(x0+t*span,margin),hit.z+.34,r*r)+roll*blend;
        const id=point(side*x,y,z,pigment,tone,j<2?matte:flesh,ao);
        return feather(id,hit,j===5?1:j===4?.41:0);
      },upper?flip:!flip);
    }
    const cx=35.36, cy=82.25+.22*side;
    // Intersect each spoke with the lid once. Keep the four ring
    // addresses ordered even where the upper lid shades the pupil.
    const spokes=range(12,i=>{
      const a=i/12*tau, dx=cos(a), dy=sin(a);
      let start=0,end=7.25;
      for(let q=0;q<8;q++){
        const mid=(start+end)*.5;
        const [lo,hi]=aperture((cx+mid*dx-x0)/span);
        if(cy+mid*dy<lo-.23 || cy+mid*dy>hi+.23)end=mid;
        else start=mid;
      }
      return [dx,dy,start];
    });
    const ring=(r,k,ink,margin)=>spokes.map(([dx,dy,limit],i)=>{
      const rad=min(r,limit-margin);
      const x=cx+rad*dx,y=cy+rad*dy;
      return point(side*x,y,globe(x,y)+k,ink,(1-.53*dy)*(.93+.15*(i%2)),matte);
    });
    const rim=ring(6.94,.57,0x211814,0);
    const iris=ring(6.14,.72,0x522d17,.17);
    const amber=ring(4.16,.83,0x7d492a,.29);
    const pupil=ring(3.63,.97,0x100b0b,.47);
    join(rim,iris,flip,true);
    join(iris,amber,flip,true);
    join(amber,pupil,flip,true);
    cap(pupil,point(side*cx,cy,globe(cx,cy)+1.35,0x090908,1,matte),flip);
    const x=cx-1.93*side, y=cy+1.79;
    const glint=range(5,i=>point(side*(x+1.04*cos(tau*i/5)),y+1.01*sin(tau*i/5),
      globe(x+1.04*cos(tau*i/5),y+1.01*sin(tau*i/5))+1.68,0xfff8df,1,matte));
    for(let i=1;i<4;i++)tri(glint[0],glint[i],glint[i+1],flip);

    // Dense sloping brow. A lower, heavier root gives way to a slender
    // high tail, running out into the upper corner of the eye socket.
    const crest=[[8,99,.66],[15,98.5,4.28],[27,99.9,5.62],[41,103.1,5.38],
      [50,102.2,4.65],[58,98.6,3.13],[65,93.2,.24]];
    grid(14,3,(t,r,i,j)=>{
      const [x,y0,h]=curve(crest,t);
      const y=y0+(2*r-1)*h+.73*side*t+.43*cos(i*8.6+side*.9);
      const hit=contact(side*x,y);
      const z=hit.z+.84+sin(PI*r)*1.16*(.29+.71*sin(PI*t));
      const id=point(side*x,y,z,j===3?0x664a39:0x4c3b32,[.74,.94,1.11,1.12][j]*
        (.82+.4*(i%2)),hair);
      return fibres(feather(id,hit,j===3?.16:j===0?.08:0),.63+.11*r,t);
    },flip);
    // A quick sweep of charcoal at the outer corner.
    const end=range(3,i=>{
      const [x,y]=[[48.75,83.03],[58,86.27],[50,85.16]][i];
      return point(side*x,y,depth(x,y)+(i===1?.59:4.04),dark,.69,matte);
    });
    tri(...end,flip);
  }

  function nose(side) {
    // The alar cartilage rolls out from the columella and returns to a
    // narrow groove on the cheek. Project the overhang in front of the
    // nostril, so the profile retains both the soft wing and its shadow.
    const wing=[
      [[6,40,0],[12,39,0],[18,39,0],[23,41,0],[27,44,0]],
      [[6,41,128],[12,41,125],[18,42,123],[23,43,118],[27,45,110]],
      [[6,42,130],[12,43,126],[18,44,125],[23,44.5,121],[27,46,111]],
      [[6,43,133],[12,46,130],[18,46,130],[23,46,124],[28,47,113]],
      [[6,45,137],[12,49,132],[18,50,132],[24,50,124],[28,49,113]],
      [[6,48,139],[12,53,131],[18,54,128],[24,55,120],[28,51,111]],
      [[6,51,0],[12,57,0],[18,60,0],[24,58,0],[28,53,0]],
    ];
    grid(8,6,(t,r,i,j)=>{
      const [x,y,z]=curve(wing[j],t);
      const hit=contact(side*x,y);
      const cover=sin(PI*t)**.54;
      const ink=[bronze,0x854633,0x401c13,0x81432a,0xc17b50,0xbd7450,bronze][j];
      const shade=[1,.82,.62,.87,1.04,1.06,1][j];
      const relief=max(hit.z+.44,z);
      const id=point(side*x,y,mix(hit.z+.24,relief,cover),ink,shade,
        j===2?matte:flesh,j===2?.56:j===1?.79:1);
      return feather(id,hit,1-cover*[0,.65,1,.91,.74,.57,0][j]);
    },side<0);
  }

  function mouth() {
    // Compressed upper lip, a fuller lower lip and a crisp dark seal.
    // The high points of the vermilion border follow the philtrum.
    grid(14,8,(t,r,i,j)=>{
      const x=29*(2*t-1), q=abs(2*t-1), shape=1-q*q;
      const seal=19.8-1.62*q*q+.35*cos(2.4*PI*q);
      const high=6+1.93*sin(min(1,q*2)*PI);
      const [h,relief,ink,tone]=[
        [-11.2,-.23,bronze,.83],[-9.2,2.6,0x814636,.9],[-6.3,8.45,0xc17957,1.17],
        [-2.4,8.75,0xb2674b,1.05],[-.7,5.6,0x51281f,.72],[.57,6.3,0x371b16,.7],
        [2.28,7.57,0x8c4332,.93],[high-.86,5.9,0xa3533c,1],[high+1,1.5,bronze,.85],
      ][j];
      const y=seal+h*(.07+.93*shape);
      return point(x,y,depth(x,y)+1+relief*(.08+.92*shape),ink,tone*(1-.41*q*q),
        j===4||j===5?matte:flesh,.75+.25*shape);
    });
  }

  function moustache(side) {
    // Full roots tucked under the columella. The sweeps turn down to
    // meet the beard behind either corner of the mouth.
    const bottom=[[0,28.28,115],[9,27.58,115],[17,25.81,113],[25,21.7,108],[29.6,12,105],[30,2.4,104]];
    const top=[[0,37.9,113],[10,39,111.7],[20,36,107.4],[28,30,103],[36,19,99],[43,9,92]];
    grid(12,5,(t,_,i,j)=>{
      // Roll both margins back into the face. The underside is visible
      // on the far side of the mouth as he turns into three-quarter view.
      const r=[0,.036,.34,.65,.95,1][j];
      const [x0,y0,z0]=curve(bottom,t), [x1,y1,z1]=curve(top,t);
      const roll=sin(PI*r);
      const x=mix(x0,x1,r), y=mix(y0,y1,r)+.75*sin(31*t+4*r);
      const z=j===0 || j===5 ? contact(side*x,y).z-.46 :
        mix(z0,z1,r)+(.92+4.35*roll)*(.64+.36*sin(PI*t))+.34*sin(i+j*3);
      const ink=j<2?0x362b26:(j>3?0x55423b:0x413531);
      return point(side*x,y,z,ink,(.76+.34*(j%2))*(.85+.36*sin(16*t+3.7*r)**2),hair,.96);
    },side<0);
  }

  function ear(side) {
    // Ear tucked against the skull and rotated forward. Travel around
    // the helix, then down into the concha. Keep a solid posterior shell.
    function at(u,y,d,ink=bronze,k=1,ao=1) {
      return point(side*(96+.54*u+.854*d),34+.92*(y-36),7-1.17*u+.52*d,ink,k,flesh,ao);
    }
    const contour=[[-5,36],[3,36.5],[9,41],[12,50],[15,63],[19,79],[18,90],[13,99],
      [6,103],[-3,104],[-10,100],[-15,90],[-15,78],[-11,68],[-13,54],[-12,43]];
    const posterior=at(-3,68,-10,0x8c4633,.63);
    let a;
    for(const [w,h,d,ink,k,ao] of [
      [.91,.956,-4.7,0x91492f,.77,.79],[1,1,.6,bronze,.91,.94],
      [.816,.91,5.32,0xc57b57,1.16,1],[.605,.76,1.19,0x9c5037,.98,.87],
      [.346,.46,1.22,0x8b4832,.87,.8],
    ]){
      const b=contour.map(([u,y])=>{
        const lobe=limit((62-y)/23);
        return at(u*w-3*(1-w),69+(y-69)*h,d+3.4*lobe,ink,k*(1+.14*lobe),ao);
      });
      if(a)join(a,b,side<0,true);
      else cap(b,posterior,side>0);
      a=b;
    }
    cap(a,at(-4,68,-.25,0x592417,.58,.58),side<0);

    // The forked antihelix and rounded tragus break the inner shadow.
    const ridge=[[-6,50,.3],[.5,55,2],[5,68,2.55],[5,78,2.23],[-.5,87,1.8],[-8,89,.3]];
    grid(8,3,(t,r,i,j)=>{
      const [u,y,width]=curve(ridge,t);
      const raised=sin(PI*r)*sin(PI*t)**.44;
      const [x0,y0]=curve(ridge,t-.06), [x1,y1]=curve(ridge,t+.06);
      const off=(2*r-1)*width*1.26/Math.hypot(x1-x0,y1-y0);
      return at(u+(y1-y0)*off,y-(x1-x0)*off,1.26+raised*4.17,
        j===1?0xc17751:j===2?0xa46244:0x804127,.85+.15*raised);
    },side>0);
    const fork=[[2,77,3.8],[5,78,4.1],[10,88,2.5],[12,86,1.9]];
    const branch=fork.map(([u,y,d])=>at(u,y,d,0xb06543));
    tri(branch[0],branch[1],branch[2],side<0);
    tri(branch[1],branch[3],branch[2],side<0);
    const lobe=range(7,i=>at(-11+5*cos(tau*i/7),65+7.13*sin(tau*i/7),2.2,0xa75e40));
    cap(lobe,at(-10.2,65.6,7.4,0xcd8562),side<0);
  }

  function beard() {
    // Each meridian passes under the jaw and back up over the chin.
    // The top cut rises into the sideburn behind the cheekbone.
    const cuts=[
      [[0,-14,31],[18,-13,30],[35,-10,28],[48,-7,26],[56,-5,23],[61,-2,18],[63,0,13],[63,2,7],[64,6,0],[64,9,-7]],
      [[0,-39,66],[15,-38,65],[30,-35,63],[44,-31,58],[56,-25,50],[66,-19,38],[71,-12,27],[73,-5,19],[72,6,8],[69,13,3]],
      [[0,-51,96],[15,-50,95],[29,-46,92],[44,-40,86],[56,-33,75],[68,-25,60],[76,-17,43],[80,-7,26],[80,4,13],[71,16,4]],
      [[0,-46,116],[14,-45,115],[29,-41,110],[44,-35,101],[57,-28,89],[70,-19,74],[80,-8,55],[85,4,35],[85,16,20],[75,26,10]],
      [[0,-30,127],[14,-29,125],[28,-27,119],[43,-23,109],[56,-17,98],[70,-7,83],[81,7,63],[88,21,42],[89,34,25],[81,39,12]],
      [[0,-13,125],[13,-13,123],[27,-11,119],[40,-8,111],[54,-2,101],[68,9,86],[80,23,67],[87,40,47],[90,55,29],[85,57,14]],
      [[0,1.2,117],[14,-4,115],[26,-3,111],[38,7,106],[53,12,97],[67,21,82],[78,37,65],[86,55,47],[90,73,30],[85,78,17]],
      [[0,7.4,112],[13,.1,111],[25,2,108],[37,13,101],[51,19,94],[64,28,80],[76,43,63],[84,63,45],[89,81,31],[85,86,16.5]],
      [[0,8.35,105],[13,1.7,106],[25,4,102],[37,15,93],[51,21,86],[64,30,74],[76,45,57],[83,69,43],[85,89,29],[82,96,14]],
    ];
    grid(44,cuts.length-1,(t,r,i,j)=>{
      const s=t<.5?-1:1, u=abs(2*t-1);
      const [x,y,z]=curve(cuts[j],u);
      const lock=sin(1.47*i+1.86*j)+.53*cos(3.43*i-2.26*j);
      const ridge=sin(PI*r)**.85;
      const wave=.49*(lock+.24*(i%2))*ridge*limit((1-u)*7);
      const glint=sin(2.43*i+1.91*j+1.4*s);
      const pepper=sin(i*1.392+2.8*r)**12;
      const highlight=pepper*limit((u-.39)/.42)*limit((r-.32)/.44);
      const ink=highlight>.44?0x756c65:(j<2?0x4a4240:0x605852);
      const light=.74+.36*ridge+.21*wave+.17*glint+.15*highlight;
      return fibres(point(s*(x+wave*1.41*u)+.74*ridge*cos(29*u+j*1.95),
        y+1.21*wave+.68*cos(4.36*i)*r,z+1.88*wave*(1-u*.54),ink,max(.32,light),hair,.82+.18*ridge),t,mix(1,0,r));
    });
    // Break the knife edge of the cheek line with short, irregular
    // whiskers. Bury each root in the beard and let its fine tip settle
    // back against the cheek instead of pointing out from the face.
    for(const side of sides)for(let i=0;i<21;i++) {
      const t=.062+i*.036+.007*sin(4*i+side);
      const [x,y]=curve(cuts[7],t);
      const [a,b,c]=curve(cuts[6],t-.013);
      const [u,v,w]=curve(cuts[7],t+.023);
      const end=x+1.51+1.13*sin(35*i);
      const height=y+2.36+1.28*cos(i*24);
      const base=point(side*a,b,c+1.47,0x382823,.94,hair);
      const skin=contact(side*end,height);
      const tip=feather(point(side*end,height,skin.z+.45,0x64493c,.89,hair),skin,.4);
      const edge=point(side*u,v,w+1.11,0x4c372f,.88,hair);
      tri(base,edge,tip,side<0);
    }
  }

  function crop() {
    // Fold the temple locks over the join between skin and nape.
    for(const side of sides) {
      const locks=[
        [[79,51,44],[83,57,38],[84,64,28],[81,71,16],[86,69,3],[84,65,-10],[80,40,-21],[73,22,-29]],
        [[81,66,50],[86,69,41],[90,78,27],[86,85,11],[86,84,-1],[87,73,-15],[85,54,-31],[78,40,-55]],
        [[79,86,59],[85,89,47],[91,94,32],[87,96,12],[87,94,-7],[92,87,-23],[89,71,-36],[77,59,-62]],
        [[79,106,58],[85,108,49],[91,109,31],[92,111,12],[92,114,-7],[91,107,-21],[86,98,-42],[74,87,-70]],
        [[76,126,56],[81,127,45],[86,128,29],[88,127,9],[87,129,-6],[83,132,-26],[79,131,-49],[67,133,-66]],
      ];
      grid(9,4,(t,r,i,j)=>{
        const [x,y,z]=curve(locks[j],t);
        const wave=sin(4.33*i+1.6*j);
        const id=point(side*(x+.76*wave),y+wave,z,0x605650,.94+.15*wave,hair);
        return fibres(id,.44+.29*t,1-r);
      },side<0);
    }
  }

  function distance(tier) {
    // At village and battle scales the cheek, nose, jaw, hair and throat
    // are a single silhouette. Preserve the width of the crown socket.
    const field=tier===1, combat=tier===2;
    const profile=[
      [[0,4,111],[19,6,109],[31,8,105],[48,16,94],[70,33,72],[85,62,20],[59,18,-57],[0,9,-81]],
      [[0,38,113],[18,39,109],[31,40,101],[49,43,92],[71,49,71],[85,68,21],[62,42,-72],[0,37,-100]],
      [[0,51,142],[19,52,119],[31,55,104],[50,59,101],[71,61,75],[86,75,21],[63,62,-76],[0,64,-111]],
      [[0,80,122],[18,80,96],[32,80,89],[52,82,88],[72,84,65],[86,87,20],[65,87,-79],[0,87,-112]],
      [[0,103,116],[18,103,115],[32,103,113],[52,105,101],[72,105,72],[88,105,20],[65,105,-78],[0,105,-110]],
      [[0,137,104],[18,137,103],[32,137,100],[52,137,91],[72,137,68],[88,137,17],[65,137,-73],[0,137,-109]],
    ];
    const keep=field?[0,1,2,3,4,5,6,7]:combat?[0,1,3,5,6,7]:[0,2,5,7];
    const levels=field?[0,1,2,3,4,5]:combat?[0,2,3,5]:[0,2,5];
    let row, rear;
    for(const j of levels) {
      const half=keep.map(k=>{
        const [x,y,z]=profile[j][k];
        const shade=j===3 && k>=1 && k<4?.57:k===5?.66:k===4?.84:j===0?.69:1;
        const cropped=k>5 || k===5 && j<5;
        return [x,y,z,cropped?umber:bronze,shade,cropped?hair:flesh];
      });
      const ring=reflect(half).slice(1).map(p=>point(...p));
      if(row)join(row,ring,false,true);
      else rear=tier<3?[ring.at(-3),ring.at(-2),ring.at(-1),ring[0],ring[1]]:[ring.at(-2),ring.at(-1),ring[0]];
      row=ring;
    }
    cap(row,point(0,227,-7,bronze,.77));

    const front=keep.filter(k=>k<6);
    let jaw=reflect(front.map(k=>profile[0][k])).map(p=>point(...p,0x2a211e,.91,hair));
    const underside=point(0,-10,34,dark,.67,hair);
    for(let i=1;i<rear.length;i++)tri(rear[i],rear[i-1],underside);
    function fold(lower,upper) {
      join(lower,upper);
      tri(upper.at(-1),lower.at(-1),underside);
      tri(lower[0],upper[0],underside);
    }
    if(field) {
      const body=[[0,-22,127],[18,-21,124],[34,-18,116],[54,-10,99],[73,3,74],[85,21,17]];
      const ring=reflect(body).map(([x,y,z])=>point(x,y,z,0x433832,abs(x)===34?1.14:1,hair));
      fold(ring,jaw);
      jaw=ring;
    }
    const heel=[[0,-51,102],[17,-49,98],[32,-44,90],[48,-36,81],[66,-23,55],[72,-3,14]];
    const base=reflect(front.map(k=>heel[k])).map(p=>point(...p,0x382a23,.74,hair));
    fold(base,jaw);
    for(let i=1;i<base.length;i++)tri(base[i],base[i-1],underside);

    for(const side of sides) {
      const flip=side<0;
      const p=(x,y,z,ink=dark,k=1,type=matte)=>point(x*side,y,z,ink,k,type);
      if(field) {
        const inner=p(17,79,103,0xb99270), outer=p(54,83,89,0xc3a17f);
        const lo=p(33,77,99,0xf2d1af), hi=p(33,85,100,0x886754);
        tri(inner,lo,hi,flip);tri(lo,outer,hi,flip);
        const pupil=[p(27,81,102),p(34,77,101,0x512d1b),p(41,82,100),p(34,86,103)];
        tri(pupil[0],pupil[1],pupil[2],flip);tri(pupil[0],pupil[2],pupil[3],flip);
        const arch=[p(9,95,114),p(39,97,113),p(63,98,89),p(42,106,111),p(15,103,118)];
        for(const [a,b,c] of [[0,1,4],[1,3,4],[1,2,3]])tri(arch[a],arch[b],arch[c],flip);
        // Opposite faces of the ear have independent lighting normals.
        const rim=()=>[p(86,34,15,bronze),p(102,51,0,bronze),p(104,92,-13,0xcb8654),p(85,95,21,bronze)];
        cap(rim(),p(94,64,6,0x713421),flip);
        const back=rim();
        tri(back[0],back[2],back[1],flip);tri(back[0],back[3],back[2],flip);
        tri(p(6,43,125,0x602e1d),p(20,43,117,dark),p(15,47,126,0x4f2215),flip);
        const sweep=[p(0,29,116),p(20,23,111),p(32,9,104),p(24,30,108),p(0,38,114)];
        for(const [a,b,c] of [[0,1,4],[1,3,4],[1,2,3]])tri(sweep[a],sweep[b],sweep[c],flip);
      } else {
        const e=p(17,83,combat?106:119), f=p(53,88,combat?91:94), g=p(34,75,combat?99:108);
        tri(e,g,f,flip);
        if(combat) {
          tri(e,f,p(38,95,103),flip);
          tri(p(36,81,100,0xe9c9a1),p(50,85,95),p(39,86,101,0xf6d8b2),flip);
        }
        tri(p(80,40,16,bronze),p(99,72,-1,0xc3764a),p(83,98,12,bronze),flip);
      }
    }
    if(field || combat) {
      const a=point(-25,17,field?107:112,dark),b=point(25,17,field?107:112,dark);
      tri(a,point(0,9,field?113:119,0xbb634c),b);
      tri(a,b,point(0,27,field?116:125,field?0x743124:dark));
    }
  }

  if(level===0) {
    cranium();
    weather();
    for(const side of sides) {
      eye(side);
      ear(side);
      nose(side);
      moustache(side);
    }
    mouth();
    crop();
    beard();
  } else distance(level);

  // Advance the muzzle and chin together, letting the nasolabial fold
  // meet the cheek before the adjustment reaches the ear and neck.
  for(let i=0;i<xyz.length;i+=3) {
    const forward=limit((xyz[i+2]-.042)/.066)*limit((.048-xyz[i+1])/.028);
    xyz[i+2]+=.0066*forward;
  }
  const geom=new THREE.BufferGeometry();
  geom.setIndex(indices);
  geom.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geom.setAttribute('_surface',new THREE.Float32BufferAttribute(surface,4));
  if(level===0)geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geom.computeVertexNormals();
  if(level===0) {
    portraitNormals(geom,skinEnd);
    contactShade(geom);
    finishFolds(geom);
  }
  return geom;
}

// Sample the continuous nasal bridge, cheek and orbital planes for the cast.
export { depth as faceDepth };
