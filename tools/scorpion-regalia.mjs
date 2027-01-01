/**
 * Original court dress of Scorpion II. Dimensions in bind metres, +Z front.
 * Curves are re-sampled independently at each distance. Woven designs use
 * identical texture coordinates on the carved and the tactical versions.
 */
import * as T from "three";
import { uvFor } from "./scorpion-textiles.mjs";

const { sin, cos, PI, abs, min, max, exp, sqrt } = Math;
const tau=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
const white=0xffffff, brass=0xd7934c, gold=0xe6a254, shadow=0x68351c, indigo=0x263854;
const neck=0xb4704b;
const metal=-1.92;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const color=new T.Color();
const keep = (a,b,w)=>[a,b,w];
const ring=(n,k)=>tau*(k/n-.5);
function cubic(t,list) {
  const a=t*(list.length-1),i=min(list.length-2,Math.floor(a));
  const p=list[i],q=list[i+1],f=a-i;
  return p.map((v,k)=>{
    const s=(q[k]-(list[i-1]??p)[k])*.5,e=((list[i+2]??q)[k]-v)*.5;
    return v+(s+(3*(q[k]-v)-2*s-e+(2*(v-q[k])+s+e)*f)*f)*f;
  });
}

class Cloth {
  p=[];rgb=[];ix=[];skin=[];weights=[];surface=[];dye=[];uv=[];motion=[];pairs=[];
  constructor(level,bones) {
    this.level=level;
    this.joints=new Map(bones.map(({name},i)=>[name,i]));
  }
  count(a,b,c,d){ return [a,b,c,d][this.level]; }
  point([x,y,z],o) {
    const {bone="Chest",pigment=white,light=1,occlusion=1,dye=0,cloth=0,skin=0,tile="plain",u=.5,v=.5,flex=0}=o;
    const [a,b,w]=typeof bone==="string"?[bone,bone,0]:bone;
    const ids=[this.joints.get(a),this.joints.get(b)];
    if(ids.some(i=>i===undefined))throw Error("Unknown joint "+a+"/"+b);
    this.p.push(x,y,z);this.skin.push(...ids,0,0);this.weights.push(1-w,w,0,0);
    color.setHex(pigment).multiplyScalar(light);
    this.rgb.push(...color.toArray());
    this.surface.push(occlusion,skin,0,cloth);
    this.dye.push(dye);
    this.motion.push(flex);
    this.uv.push(...uvFor(tile,u,v));
  }
  grid(nx,ny,read,closed=false,reverse=false) {
    for(let j=0;j<=ny;j++){
      const a=this.p.length/3;
      for(let i=0;i<=nx;i++){
        const [p,o]=read(i/nx,j/ny,i,j);
        this.point(p,o);
        if(j && i) {
          const k=a+i,b=k-nx-1;
          if(!reverse)this.ix.push(b-1,b,k-1,k-1,b,k);
          else this.ix.push(b-1,k-1,b,k-1,k,b);
        }
      }
      if(closed)this.pairs.push([a,a+nx]);
    }
  }
  // A turned surface about the local vertical. The seam lies at the back.
  lathe(n,rows,opts={},offset) {
    this.grid(n,rows.length-1,(s,t,i,j)=>{
      const [y,r,d=r,light=1,pigment=opts.pigment??white]=rows[j];
      const a=ring(n,i);
      const p=[r*sin(a),y,d*cos(a)];
      const o={...opts,light,pigment,u:s,v:1-t};
      offset?.(p,o,a,t,j,s);
      return [p,o];
    },true);
  }
  jewel(center,axis,rx,ry,d,opts={},n=10) {
    const normal=V(...axis).normalize();
    const h=V(0,1,0);
    if(abs(normal.y)>.95)h.set(0,0,1);
    const x=h.cross(normal).normalize(),y=normal.clone().cross(x);
    this.grid(n,3,(s,t,i,j)=>{
      const a=-s*tau; const k=[.8,1,.82,.025][j];
      const p=V(...center).addScaledVector(x,k*rx*cos(a)).addScaledVector(y,k*ry*sin(a)).addScaledVector(normal,d*[0,.45,.83,1][j]);
      return [p.toArray(),{...opts,light:[.5,.78,1.13,.96][j]}];
    },true,true);
  }
  // A tubular welt pinned to a parametric seam. The frame is derived
  // from the tangent and preferred normal to avoid twisting at corners.
  seam(n,m,read,normal,opts) {
    this.grid(m,n,(s,t)=>{
      const [p,r,o]=read(t);
      const tangent=V(...read(min(1,t+.001))[0]).sub(V(...read(max(0,t-.001))[0])).normalize();
      const x=V(...normal).cross(tangent).normalize(),y=tangent.clone().cross(x);
      const angle=s*tau;
      const point=V(...p).addScaledVector(x,r*cos(angle)).addScaledVector(y,r*sin(angle));
      return [point.toArray(),{...opts,...o,light:.85+.16*sin(angle)}];
    },true);
  }
  finish(skinned) {
    const g=new T.BufferGeometry();
    g.setIndex(this.ix);
    for(const [k,items,n] of [["position",this.p,3],["color",this.rgb,3],["uv",this.uv,2],["_surface",this.surface,4],["_dye",this.dye,1],["_flex",this.motion,1]]){
      g.setAttribute(k,new T.Float32BufferAttribute(items,n));
    }
    if(skinned){
      g.setAttribute("skinIndex",new T.Uint16BufferAttribute(this.skin,4));
      g.setAttribute("skinWeight",new T.Float32BufferAttribute(this.weights,4));
    }
    g.computeVertexNormals();
    const normals=g.attributes.normal;
    for(const [a,b] of this.pairs){
      const v=V().fromBufferAttribute(normals,a).add(V().fromBufferAttribute(normals,b)).normalize();
      normals.setXYZ(a,v.x,v.y,v.z);
      normals.setXYZ(b,v.x,v.y,v.z);
    }
    return g;
  }
}

function body(g) {
  const n=g.count(48,12,9,6), m=g.count(12,5,4,3);
  // Flax tunic follows the abdomen, ribs, front deltoids and clavicles.
  const corset=[[.952,.162,.122,0],[1.046,.161,.12,0],[1.14,.17,.126,-.002],
    [1.222,.185,.131,.001],[1.318,.201,.145,.006],[1.386,.219,.145,.007],
    [1.423,.23,.13,.003],[1.466,.185,.106,-.002],[1.497,.076,.071,.003]];
  g.grid(n,m,(u,t)=>{
    const [y,w,d,z]=cubic(t,corset);
    const a=tau*(u-.5),s=sin(a),c=cos(a),f=max(c,0);
    const roll=cos(15*a+t*2.3+sin(a*4+t*4))*.006+sin(21*a-2.4*t)*.004;
    const pull=.007*cos(39*t+s*7+1.4*sin(6*a-t*4))*(1-t);
    const lift=.009*f*exp(-((t-.65)**2)*72)*cos(a*5+PI);
    const offset=roll+pull+lift;
    return [[(w+offset)*s,y-.017*s*s*t*t,z+(d+offset)*c-.025*smooth(t,.69,.93)*f**5],{
      bone:keep("Spine","Chest",smooth(y,1.065,1.315)),tile:"linen",u,v:.78*(1-t),
      light:.82+roll*16+pull*16,occlusion:.62+.38*smooth(y,1.023,1.13),cloth:.07}];
  },true);
  if(!g.level) {
    // Leather binding along the armhole, tucked under the collar pins.
    // Run the edge down the serratus and then back over the scapula.
    for(const side of [-1,1])for(const line of [0,1]) {
      g.seam(16,4,t=>{
        const a=PI*t;
        const x=side*(.154+.059*sin(a)-.007*line);
        const y=1.384-(.188+.014*line)*sin(a);
        const z=(.113+.012*line)*cos(a);
        return [[x,y,z],line?.004:.012,{bone:keep("Spine","Chest",smooth(y,1.065,1.315))}];
      },[1,0,0],{pigment:line?0xac7144:0x6c3e28,dye:line?-1.63:0});
    }
  }
  // The shirt opening sits below the sternomastoid and the base of the jaw.
  const collar=g.level<2?[[1.418,.151,.112],[1.467,.133,.107],[1.505,.087,.081],
    [1.539,.062,.07],[1.593,.066,.069],[1.639,.073,.072]]:[[1.434,.148,.109],[1.532,.067,.072],[1.634,.07,.071]];
  g.lathe(g.count(24,8,6,5),collar,{pigment:neck,skin:1},(p,o,a,t)=>{
    p[2]+=.007*t;
    const cord=.0035*cos(6*a)*cos(a);
    p[2]+=cord;
    o.light=.84+.12*sin(PI*t)+cord*12;
    o.bone=keep("Chest","Neck",smooth(p[1],1.48,1.56));
  });

  // Pleated overskirt. Front and rear pleats favour the stepping thigh.
  const lower=(s,h,c)=>{
    const b=(1-h)**1.4*(.31+.69*smooth(abs(s),.03,.54));
    return keep("Hips",s>0?"ThighL":"ThighR",b+.56*b*(1-b)*smooth(c,-.06,.48)*smooth(abs(s),.22,.52));
  };
  const skirt=(u,t)=>{
    const a=tau*(u-.5),s=sin(a),c=cos(a);
    const k=1-t;
    const pleat=cos(a*24+.45*t), fold=sin(a*8+.35*t);
    const flute=(.008*pleat+.009*fold+.006*sin(15*a+1.1*t))*k;
    const w=.172+.078*k**1.08+flute, d=.128+.079*k+flute;
    const y=1.031-.401*k+(.011*fold+.012*s*s-.013*c)*k;
    return [[w*s,y,d*c+.011*k],{bone:lower(s,t,c),tile:"linen",u,v:k,
      occlusion:.62+.38*smooth(k,.1,.48),light:.911+.17*k*pleat+.098*fold,cloth:.095}];
  };
  g.grid(g.count(48,16,10,7),g.count(7,3,2,1),skirt,true);
  if(!g.level) {
    // A dark turned hem and ochre lining read when the lead leg rises.
    g.grid(24,2,(u,t)=>{
      const [p,o]=skirt(u,t);p[0]*=.872;p[2]*=.872;p[1]+=.015;
      return [p,{...o,light:.57,tile:"plain",pigment:0x664129}];
    },true,true);
    g.grid(48,2,(u,t)=>{
      const [p,o]=skirt(u,0);p[0]*=(1-.13*t);p[2]*=(1-.13*t);p[1]+=.016*t*t;
      return [p,{...o,light:.48,tile:"plain",pigment:0x9a6643}];
    },true,true);
  }

  // The central woven fall has a long gathered fold and unequal corners.
  const apron=(s,t)=>{
    const x=s*2-1,k=1-t,w=.061+.043*k;
    const crease=.004*cos(4*PI*x+t);
    return [[x*w-.016*k,1.021-.497*k+.018*x*k+.018*x*x*k,
      .151+.131*k+.023*sin(k*PI)-.019*x*x+crease],{
        tile:"fall",u:s,v:k,light:.89+.15*sin(3*x+t)+crease*16,
        bone:keep("Hips",x>0?"ThighL":"ThighR",k*(.245+.145*abs(x))),flex:-k,
      }];
  };
  g.grid(g.count(12,4,2,2),g.count(9,3,2,1),apron);
  if(!g.level)for(let i=0;i<26;i++){
    const u=(i+.5)/26;
    g.grid(1,1,(s,t)=>{
      const [p,o]=apron(u+(s-.5)*.032,.008);p[1]-=(1-t)*(.012+.014*abs(sin(i*64)));
      p[2]+=.001+(1-t)*.009*sin(i*7);
      return [p,{...o,tile:"plain",pigment:i%3?0xc79452:0x805334}];
    });
  }
  // Diagonal indigo border; the lower edge runs over the hip pleats.
  if(g.level<2)for(const sign of [-1,1]){
    g.grid(g.count(10,4),g.count(3,1),(u,t)=>{
      const q=sign<0?1-u:u;
      const a=sign*(.117+1.926*q);
      const h=.078+.73*(1-q)+.172*t;
      const [p,o]=skirt(a/tau+.5,h);
      const wide=.022-.036*smooth(q,.92,1);
      p[0]+=sin(a)*wide;p[2]+=cos(a)*wide;
      return [p,{...o,tile:"belt",u:q,v:1-t,light:.98}];
    });
    if(g.level===0)for(let j=0;j<28;j++) {
      // A comb of flax tassels hangs from each end of the woven sash.
      g.grid(1,1,(u,t)=>{
        const q=(j+.48+.73*(u-.5)*sign)/29;
        const a=sign*(.117+1.926*q);
        const [p,o]=skirt(a/tau+.5,.078+.73*(1-q)+.018);
        const lip=(.025+.004*(1-t))*(1-smooth(q,.79,1));
        p[0]+=sin(a)*lip;p[2]+=cos(a)*lip;
        p[1]-=(1-t)*(.030+.008*sin(j*37));
        return [p,{...o,tile:"plain",pigment:j%3?0xd1a76f:0xab7c52}];
      });
    }
  }
  // Girdle, rolled leather borders and a hammered sun-shaped buckle.
  const belt=g.level?[[.984,.201,.156],[1.065,.18,.145]]:
   [[.975,.184,.142,.6],[.982,.201,.156,.67],[.993,.203,.157],[1.053,.185,.15],[1.064,.182,.146],[1.07,.17,.131,.61]];
  g.lathe(g.count(32,12,8,6),belt,{tile:"belt"},(p,o,a,t)=>{
    p[1]-=.009*cos(a);o.bone=keep("Hips","Spine",.52*t);
  });
  if(g.level===0){
    g.jewel([0,1.014,.148],[0,.22,1],.047,.049,.024,{bone:"Hips",pigment:brass,dye:metal},16);
    g.jewel([0,1.017,.17],[0,.22,1],.026,.027,.012,{bone:"Hips",pigment:0xa14c25,dye:-1.78},14);
  }
}

function collar(g) {
  // Ten courses of faience and cut shell lie on a softly curved V.
  const bib=(u,t)=>{
    const x=2*u-1, f=(sqrt(x*x+.012)-.11)/.895;
    const a=(1-t);
    const y=1.457-.295*a+(.042+.173*a)*f;
    const h=(.105+.111*Math.pow(a,.72));
    const z=.115+.041*sin(PI*a*.87)+.052*a+.014*exp(-((a-.53)**2)*28)-(.076-.012*a)*x*x;
    return [[h*x,y,z],{tile:"gorget",u,v:a,light:.98,occlusion:.94,bone:"Chest"}];
  };
  g.grid(g.count(20,8,6,4),g.count(12,4,2,2),bib);
  if(!g.level){
    // Raised strings and alternating cabochons break the edge of the collar.
    for(const v of [.02,.23,.36,.56,.79,.99]){
      g.seam(18,3,t=>{
        const [p]=bib(t,1-v);p[2]+=.003;
        return [p,.004,{}];
      },[0,0,1],{pigment:v===.23?0x346565:brass,dye:metal});
    }
    for(const [v,n,color] of [[.123,12,0x328484],[.46,14,0xf1cf8d],[.682,16,0x263e61],[.893,18,0xd38437]]) {
      for(let i=0;i<n;i++){
        const t=(i+.5)/n,[p]=bib(t,1-v);
        const normal=V(t-.5,.22,1).normalize().toArray();
        g.jewel(p,normal,.0112,.014,.012,{pigment:color,dye:v>.8?metal:-1.51},6);
      }
    }
    for(const sign of [-1,1]){
      const [p]=bib(.5+sign*.465,.23);
      g.jewel(p,[sign*.41,.17,.91],.026,.031,.013,{pigment:gold,dye:metal},10);
      p[2]+=.009;g.jewel(p,[sign*.41,.17,.91],.013,.016,.013,{pigment:indigo,dye:-1.58},8);
    }
  }
}

function mantle(g) {
  // Two layers of madder-dyed wool. The folds open below the shoulder
  // blades and the outside corner trails the weapon side of the body.
  const train=(u,t,inner=false)=>{
    const s=1-2*u,v=1-t;
    const a=.185+.105*sin(PI*min(1,v*2.7))+.193*v+.073*sin(PI*v)*max(0,-s);
    const fold=sin(4.8*PI*s+1.8*v+.7*cos(8*s+v));
    const fine=sin(9*PI*s+.8-v*.9);
    const x=s*a-.031-.153*v+.024*fold*v;
    const y=1.502-1.108*v+.048*v*s*s+.048*v*s+.036*v*fold-.061*(1-s*s)*v-.075*t*s*s;
    const z=-.094-.426*v**.74+.106*s*s*(1-.18*v)-.029*(1-s*s)-.014*v*v
      +(.014+.063*v)*fold+.008*fine+(inner?.011:0);
    return [[x,y,z],{tile:inner?"linen":"train",u,v,bone:keep("Chest","Spine",smooth(v,.095,.93)*.73),
      light:(inner?.37:.87)+.20*fold+.068*fine,occlusion:.65+.35*smooth(v,.03,.19),flex:v**1.45}];
  };
  const w=g.count(24,9,6,5),h=g.count(10,3,2,2);
  g.grid(w,h,(u,t)=>train(u,t));
  g.grid(w,h,(u,t)=>train(u,t,true),false,true);
  if(!g.level){
    for(const u of [0,1]){
      g.seam(22,5,t=>{
        const [p,o]=train(u,t);return [p,.006,{bone:o.bone,flex:o.flex}];
      },[1,0,0],{pigment:0xc48e54,dye:-1.53});
    }
    for(let i=0;i<52;i++)g.grid(1,1,(s,t)=>{
      const [p,o]=train((i+.12+.71*s)/52,0);
      p[1]-=(.016+.023*abs(cos(i*53)))*(1-t);
      p[2]-=.009*(1-t);
      return [p,{...o,tile:"plain",pigment:i%3?0xc5965e:0xe3bb79,light:.75+.09*cos(i)}];
    });
  }

  // A folded side of the mantle turns forwards at the outside of the
  // weapon shoulder. It carries its own narrow river stripe. The underside
  // is flax. Both faces share their hem and their two joint weights.
  if (g.level<3) {
    const overfold=(u,t,inside=false)=>{
      const v=1-t;
      const [x,y,z,r,drop,spread]=cubic(v,[
        [-.192,1.397,-.087,.072,.024,.025],
        [-.277,1.238,-.238,.108,.032,.039],
        [-.399,1.001,-.327,.154,.044,.054],
        [-.449,.85,-.395,.204,.105,.09],
        [-.44,.61,-.452,.213,.114,.066],
        [-.455,.43,-.474,.231,.082,.023],
      ]);
      const a=2*u-1,k=u*PI;
      const sag=sin(PI*v);
      const fold=sin(3.41*k+2.25*v)+.44*cos(5.29*k-1.48*v);
      const wave=(.002+.044*v+.014*sag)*fold;
      const bend=.072*sin(PI*a)*sag;
      const X=x+r*a+.028*cos(k)*sag-.082*sin(PI*v*1.16)+wave*.62;
      const Y=y+drop*a*.54+(.046*fold-.072*sin(k))*v+.046*abs(a)*t;
      const Z=z-.068*sin(k)*sag+.035*cos(k)*v-spread*a+wave+bend+.033*v*v;
      const inset=(inside?.009:0)*sin(k);
      return [[X+inset,Y,Z-inset],{
        tile:inside?"linen":"train",u:inside?u:.082+.141*u,v,light:(inside?.37:.68)+.251*fold,
        bone:keep("Chest","Spine",smooth(v,.095,.93)*.73),flex:v**1.48}];
    };
    const a=g.count(18,6,3),b=g.count(14,4,2);
    g.grid(a,b,(u,t)=>overfold(u,t),false,true);
    g.grid(a,b,(u,t)=>overfold(u,t,true));
    if(!g.level) {
      g.seam(19,4,t=>{
        const [p,o]=overfold(0,t);return [p,.005,{bone:o.bone,flex:o.flex}];
      },[0,0,1],{pigment:0xd5a45f,dye:-1.6});
      for(let i=0;i<28;i++)g.grid(1,1,(s,t)=>{
        const [p,o]=overfold((i+.075+.84*s)/28,0);
        p[1]-=(.016+.026*abs(sin(i*52)))*(1-t);
        p[2]+=.008*(1-t);
        return [p,{...o,tile:"plain",pigment:i%3?0xc39560:0xe4bc77,light:.69+.05*cos(i)}];
      },false,true);
    }
  }

  // Shoulder cloth flows around, rather than straight through, the arm.
  // It is pinned at the neck, rides the arm at the outside and tapers back.
  const cape=(u,t)=>{
    const v=1-t,a=(u-.5)*PI*1.14+.18;
    const c=cos(a),s=sin(a);
    const [y,r,rx,rz]=cubic(t,[
      [1.226,.284,.122,.146],[1.293,.277,.108,.133],
      [1.37,.25,.117,.137],[1.421,.223,.114,.127],
      [1.47,.19,.113,.118],[1.503,.144,.084,.104],
      [1.512,.097,.028,.085],
    ]);
    const lift=.35*rx*c*smooth(1.5-y,0,.125);
    const fold=(.009*cos(a*9-y*5)+.006*sin(a*6+6*y))*v;
    const x=-(r+(rx+fold)*c)+.07*s**4;
    const z=(rz+fold)*s-.024*v+.008*v*cos(4*a);
    const chest=Math.min(1,Math.max(0,(y-1.345)*3.58+.123*(1-c)**2-.137*c));
    const weight=mix(chest,1,smooth(y,1.452,1.512));
    return [[x,y+lift-.057*(1-c)*v+.036*s*v-.056*max(0,s)**4*t*t,z],{
      tile:"shoulder",u:u-.043*sin(u*PI),v,bone:keep("UpperArmR","Chest",weight),
      light:.94+fold*16-.12*cos(a*4),flex:.058*v}];
  };
  g.grid(g.count(18,7,5,3),g.count(12,4,3,2),cape);
  if(!g.level) {
    // Raised gold stitches follow the embroidered back and curved tail
    // of the scorpion even as the shoulder and chest separate in motion.
    const stitch=(x,y,w,h)=>{
      const a=.834*cos(.384),b=.834*sin(.384);
      const u=.581+(x*a-y*b)/316,v=.574+(y*a+x*b)/350;
      const [p,o]=cape(u+.043*sin(u*PI),1-v);
      const dx=V(...cape(u+.043*sin(u*PI)+.01,1-v)[0]).sub(V(...p));
      const dy=V(...cape(u+.043*sin(u*PI),1-v+.01)[0]).sub(V(...p));
      const normal=dx.cross(dy).normalize();
      g.jewel(p,normal.toArray(),w,h,.0055,
        {pigment:0xd89046,bone:o.bone,flex:o.flex,dye:-1.91},5);
    };
    for(const [x,y] of [[0,29],[5,47],[19,64],[39,75],[59,92],[55,112],[33,125],[8,126],[-15,121],[-37,113],[-52,97]]) {
      stitch(x,y,.009,.008);
    }
    for(let i=0;i<6;i++)stitch(0,-37+i*12,.014,.0055);
    g.grid(18,12,(u,t)=>{
      const [p,o]=cape(u,t);p[0]+=.009;p[1]-=.009;return [p,{...o,tile:"plain",pigment:0x5c251f}];
    },false,true);
    g.seam(24,6,s=>{
      const [p,o]=cape(s,0);return [p,.006,{bone:o.bone,flex:o.flex}];
    },[0,1,0],{pigment:brass,dye:-1.68});
    for(const u of [0,1])g.seam(14,5,t=>{
      const [p,o]=cape(u,t);
      return [p,.006,{bone:o.bone,flex:o.flex}];
    },[1,0,0],{pigment:0xe7ae63,dye:-1.68});
  }
  // A pleated throw secures the opposite shoulder. The outer rows
  // pass over the arm, while the inner folds tuck below the necklace.
  const stole=(u,t)=>{
    const a=t*PI;
    const ridge=sin(PI*6*u+.75*cos(a));
    const d=.103+.041*u+.011*ridge+.012*sin(u*PI);
    return [[.057+.186*u+.011*sin(a),1.375+.143*sin(a)-.038*u*u+.007*ridge,d*cos(a)],{
      pigment:0x9d3e31,tile:"hide",u,v:t,light:.77+.23*ridge,
      bone:keep("Chest","UpperArmL",u*u*.48),dye:.376,
    }];
  };
  g.grid(g.count(12,4,3,2),g.count(12,3,2,2),stole);
  if(!g.level){
    for(const u of [.134,.76,.88,.963]){
      g.seam(16,4,t=>{
        const [p,o]=stole(u,t);
        p[1]+=.003*sin(t*PI);
        p[2]+=.004*cos(t*PI);
        return [p,u===.88?.009:.004,{bone:o.bone}];
      },[1,0,0],{pigment:u===.88?indigo:brass,dye:u===.88?-1.52:metal});
    }
  }
  if(!g.level){
    const pin=[-.142,1.443,.131];
    g.jewel(pin,[-.3,.44,1],.046,.048,.022,{pigment:brass,dye:metal},14);
    g.jewel([-.147,1.451,.147],[-.3,.44,1],.026,.027,.012,{pigment:0xb95325,dye:metal},12);
  }
}

export function garment(level,bones) {
  const g=new Cloth(level,bones);
  body(g);mantle(g);collar(g);
  return g.finish(true);
}

export function headdress(level,bones) {
  const g=new Cloth(level,bones);
  // Low back edge follows the base of the skull. The crown rolls back
  // from a copper diadem to a woven ivory bulb at the apex.
  const crown=[
    [.095,.103,.12,1],[.118,.106,.125,1],[.149,.10,.12,1],[.193,.09,.11,1],
    [.247,.071,.088,1],[.299,.055,.067,1],[.333,.049,.055,1],[.36,.054,.057,1],
    [.386,.05,.052,1],[.404,.035,.034,1],[.417,.003,.003,1],
  ];
  const choice=[[0,1,2,3,4,5,6,7,8,9,10],[0,2,5,8,10],[0,2,6,10],[0,2,9,10]][level];
  const tilt=(p,o,a)=>{
    const y=p[1];p[2]-=.003+.108*smooth(y,.122,.403);
    p[1]+=(.027*cos(a)+.012*max(0,cos(a)))*(1-smooth(y,.137,.298));
    o.light*=.94+.039*cos(a*16);
  };
  g.lathe(g.count(20,10,7,5),choice.map(i=>crown[i]),{tile:"crown"},tilt);
  g.lathe(g.count(20,10,7,5),level?[[.088,.111,.128],[.132,.111,.129]]:[
    [.079,.098,.119,.54],[.084,.11,.13,.74],[.09,.113,.134,1.18],[.099,.11,.129,.9],
    [.126,.107,.128,1],[.131,.11,.131,1.12],[.134,.104,.125,.73]],{tile:"metal",dye:metal},tilt);
  if(level<2) {
    const knots=level?[0]:[-2,-1,0,1,2];
    for(const s of knots) {
      const ray=t=>[s*(.006+.022*sin(PI*t*.58)),.152+t*(.120-.012*abs(s)),.141-.061*t*t-.004*abs(s)*t];
      if(!level)g.seam(10,6,t=>[ray(t),.004+.010*sin(PI*t),{}],[0,0,1],{pigment:s%2?0x873b21:brass,dye:metal});
      else g.grid(2,2,(u,t)=>[[.041*(2*u-1)*(1-t*.81),.128+.108*t,.135-.041*t*t+.01*sin(u*PI)],{pigment:gold,dye:metal}]);
    }
    if(!level){
      g.jewel([0,.143,.116],[0,.18,1],.034,.038,.025,{pigment:0xd58338,dye:metal},14);
      g.jewel([0,.145,.14],[0,.18,1],.022,.024,.011,{pigment:0x1a465b,dye:-1.61},12);
      g.jewel([0,.148,.151],[0,.18,1],.01,.012,.004,{pigment:gold,dye:metal},10);
    }
  }
  // Indigo woven into ivory. A raised middle pleat, rolled gold edges
  // and a shaped lining keep it readable from either side of the neck.
  const nape=(u,t,back=false)=>{
    const a=(.5-u)*PI*.876,v=1-t,c=cos(a);
    const rib=sin(11*a+v*.77);
    const w=(.104+.069*v+.012*exp(-((v-.66)**2)*38)+.008*v*rib);
    const recessed=back?.008*sin(u*PI):0;
    return [[sin(a)*(w-recessed),.103-.209*v-.039*c+.014*v*rib,
      -.001-(.123+.031*v)*c-.151*v**1.39-.013*rib*v+recessed],{
        tile:back?"hide":"linen",u,v,pigment:0xf7dfc2,light:.85+.175*rib,flex:v*.06}];
  };
  g.grid(g.count(20,6,4,2),g.count(8,2,1,1),(u,t)=>nape(u,t));
  if(!level) {
    g.grid(20,8,(u,t)=>nape(u,t,true),false,true);
    for (const u of [.039,.143,.352,.648,.857,.961]){
      g.grid(2,8,(s,t)=>{
        const [p,o]=nape(u+.061*(s-.5),t);
        p[2]-=.002;
        p[0]+=(.5-u)*.009;
        return [p,{...o,tile:"plain",pigment:s===.5?indigo:brass,dye:s===.5?-.67:metal}];
      });
    }
    for(const u of [0,1])g.seam(8,4,t=>{
      const [p,o]=nape(u,t);
      return [p,.005,{flex:o.flex}];
    },[0,0,1],{pigment:gold,dye:-1.76});
  }
  return g.finish(false);
}

export function scepter(level,bones){
  const g=new Cloth(level,bones);
  const n=g.count(14,6,5,4),head=g.count(32,8,6,4);
  // Keep the original contact extent and grip axis of the heirloom.
  g.lathe(n,level?[[-.225,.024],[.51,.022]]:[
    [-.228,.01],[-.214,.031],[-.199,.032],[-.18,.022],[-.096,.018],
    [.087,.017],[.117,.021],[.209,.019],[.33,.021],[.403,.023],[.465,.023],[.51,.032]
  ],{pigment:0x764227,tile:"hide"});
  if(!level) {
    for(const [y,r,h] of [[-.184,.028,.025],[-.098,.023,.018],[.081,.023,.018],[.159,.022,.009],
      [.177,.022,.008],[.345,.024,.024],[.446,.027,.033],[.485,.039,.03]]){
      g.lathe(7,[[y,r*.86],[y+.003,r],[y+h-.003,r],[y+h,r*.83]],{dye:metal,tile:"metal"});
    }
    g.lathe(12,[[-.247,.005],[-.241,.023],[-.22,.034],[-.198,.032],[-.183,.018]],{dye:metal,pigment:brass});
  }
  const boss=level?[ [.486,.034],[.545,.098],[.651,.104],[.701,.065],[.737,.007] ]:[
    [.474,.031],[.482,.058],[.498,.068],[.513,.064],[.533,.087],
    [.565,.104],[.614,.112],[.659,.098],[.688,.075],[.697,.055],[.711,.059],[.717,.043],[.737,.008]];
  g.lathe(head,boss,{dye:-1.8},(p,o,a,t,i)=>{
    const rib=(i>=3 && i<=8 && !level);
    o.pigment=rib && cos(a*8)>-.15?0x2c3a50:i===0?shadow:0xd78235;
    o.light=rib?.92+.26*sin(8*a):.85+.075*cos(5*a);
    if(rib){ const f=1-.053*cos(8*a);p[0]*=f;p[2]*=f; }
    o.dye=o.pigment===0xd78235?metal:-1.56;
  });
  if(!level) {
    g.jewel([0,.718,0],[0,1,0],.042,.042,.019,{pigment:brass,dye:metal},12);
    for(const y of [.496,.70])g.lathe(16,[[y-.004,.059],[y,.069],[y+.004,.064]],{pigment:gold,dye:metal});
  }
  if(!level)for(let i=0;i<8;i++){
    const a=i*PI/4;
    g.seam(7,4,t=>{
      const [y,r]=cubic(t,boss.slice(3,10));
      return [[sin(a)*r,y,cos(a)*r],.0035+.002*sin(t*PI),{}];
    },[sin(a),0,cos(a)],{pigment:gold,dye:metal});
  }
  return g.finish(false);
}
