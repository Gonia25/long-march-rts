import { BufferGeometry, Color, Float32BufferAttribute } from "three";

// Rigid ornaments use the source grip pivots. Cuts, contact shade and the
// animation sampler see normal meshes. No prop is mounted again at runtime.
function surface() {
  const pos=[],col=[],mask=[],dye=[],uv=[],faces=[];
  return {
    add(x,y,z,ink,light=1,u=0,v=0) {
      const index=pos.length/3, pigment=new Color(ink);
      pos.push(x,y,z);
      col.push(pigment.r*light,pigment.g*light,pigment.b*light);
      mask.push(1,0,0,0);
      dye.push(0);
      uv.push(u,v);
      return index;
    },
    join(before,after,width,open=false) {
      for(let j=0;j<width-(open?1:0);j++){
        const k=(j+1)%width;
        faces.push(before+j,before+k,after+j,after+j,before+k,after+k);
      }
    },
    finish() {
      const g=new BufferGeometry();
      g.setIndex(faces);
      for(const [key,data,n] of [["position",pos,3],["color",col,3],["_surface",mask,4],["_dye",dye,1],["uv",uv,2]]) {
        g.setAttribute(key,new Float32BufferAttribute(data,n));
      }
      g.computeVertexNormals();
      return g;
    },
  };
}

export function staffOfDawn() {
  const mesh=surface();
  // A continuous crescent of horn with a gold waist. The amber bead is
  // set low inside the arc, leaving the space between the tips open.
  const stations=[
    [-.981,.024,0x563122],[.49,.033,0x6a3721],[.548,.057,0xc17c37],
    [.635,.036,0x2a907e],[.712,.082,0xffb835],[.827,.005,0xffdf84],
  ];
  let last;
  for(const [y,r,ink] of stations) {
    let start;
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      const n=mesh.add(Math.sin(a)*r,y,Math.cos(a)*r,ink,.91+.19*Math.cos(a));
      start??=n;
    }
    if(last!==undefined)mesh.join(last,start,5);
    last=start;
  }
  last=undefined;
  for(let i=0;i<=9;i++){
    const t=i/9;
    const a=3.14-.42+t*(Math.PI+.84);
    const x=Math.cos(a),y=Math.sin(a);
    const r=.198, w=.006+.056*Math.sin(t*Math.PI);
    const ink=i<2||i>7?0xffe6bc:i===2||i===7?0x3c9492:0xde9545;
    const start=mesh.add(x*(r-w),.846+y*(r-w),-.052*y,ink);
    mesh.add(x*(r+w*.57),.846+y*(r+w*.57),-.052*y-w,ink,.68);
    mesh.add(x*(r+w*.57),.846+y*(r+w*.57),-.052*y+w,ink,1.21);
    if(last!==undefined)mesh.join(last,start,3);
    last=start;
  }
  return mesh.finish();
}

/** A bent band of painted bark. The handprint repeats on the reverse
 * while the stone chips stand proud of it at the sides and crown. */
export function clubWrap() {
  const mesh=surface();
  for(const sign of [-1,1]) {
    let last;
    for(const [v,y,r] of [[1,.415,.081],[.51,.555,.102],[0,.688,.102]]) {
      let start;
      for(let i=0;i<=4;i++) {
        const u=i*.25, a=(u-.5)*Math.PI;
        const n=mesh.add(sign*Math.sin(a)*r+.005,y,sign*Math.cos(a)*r,0xffecd4,
          .96+.16*Math.cos(a),(786+224*u)/1024,(262+224*v)/1024);
        start??=n;
      }
      if(last!==undefined)mesh.join(last,start,5,true);
      last=start;
    }
  }
  return mesh.finish();
}

export function inlay(prim,mace) {
  const points=prim.getAttribute("POSITION"), colour=prim.getAttribute("COLOR_0");
  for(let i=0;i<points.getCount();i++){
    const [x,y,z]=points.getElement(i,[]);
    const rim=Math.hypot(x,z);
    if(mace && y<.423 || !mace && rim<.052)continue;
    const ink=mace ? y>.698 || rim<.052 ? 0xf2ab4d :
      Math.cos(Math.atan2(z,x)*8)>.2 ? 0x318e86 : 0xc36a2d :
      y>.574?0xaddaec:y>.439?0x5b463e:0xd9a94c;
    colour.setElement(i,new Color(ink).toArray());
  }
}

/** Nest the load inside the existing creel. The mouth follows the same
 * joint as the wicker, including the motions on the gathering takes. */
export function creelContents(wide) {
  const mesh=surface();
  const dx=wide?.159:.135;
  // Concentric rings place the high points at the centre of the pile.
  let previous;
  for(const [r,y] of [[1,.107],[.44,.162]]) {
    let start;
    for(let i=0;i<8;i++) {
      const t=i*Math.PI/4;
      const x=r*Math.sin(t), z=r*Math.cos(t);
      const n=mesh.add(x*dx,y+(i%2?.005:0),-.252+z*.117,0xfffcf2,1,
        (822+30*x)/1024,(44+30*z)/1024);
      start??=n;
    }
    if(previous!==undefined)mesh.join(previous,start,8);
    previous=start;
  }
  const cap=mesh.finish(),ix=Array.from(cap.index.array);
  for(let i=1;i<7;i++)ix.push(8,8+i,9+i);
  cap.setIndex(ix);
  // A fixed hinge direction for the pile keeps it within the wicker
  // circumference as it rises out of the empty position.
  const normals=cap.getAttribute("normal");
  for(let i=0;i<normals.count;i++)normals.setXYZ(i,0,1,0);
  return cap;
}
