/** Small, joint-local forms for the two pushers. All colour and modelling
 * work happens once, before the cart's shared animation textures are baked. */
import * as THREE from "three";

type Point = [x: number, y: number, z: number, shade: number];
const { sin, cos, PI } = Math;

function mesh(points: Point[], faces: number[], linkLength = 1) {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [], colors: number[] = [];
  for (const [x,y,z,light] of points) {
    positions.push(x,y,z);
    colors.push(light,light,light);
  }
  geometry.setIndex(faces);
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  // The pose sampler transforms rigid normals with the joint's linear
  // matrix. Counter that stretch for the unit-length limb profiles.
  if (linkLength !== 1) {
    const n = geometry.getAttribute("normal");
    for (let i=0;i<n.count;i++) n.setY(i,n.getY(i)/(linkLength*linkLength));
    geometry.normalizeNormals();
  }
  return geometry;
}

function ring(count: number, point: (a:number,i:number)=>Point) {
  return Array.from({length:count},(_,i)=>point(2*PI*i/count,i));
}

// Closed around the axis. Buried ends meet the next joint, so only the
// crown, instep and shoulder need a final fan of triangles.
function shell(rows: Point[][], top?: Point, bottom?: Point, length=1) {
  const n = rows[0]!.length, points = rows.flat(), faces: number[] = [];
  const last = points.length-n;
  for (let i=0;i<n;i++) {
    const next=(i+1)%n;
    for (let j=0;j<last;j+=n) {
      faces.push(j+i,j+next,j+i+n,j+next,j+next+n,j+i+n);
    }
    if (top) faces.push(last+i,last+next,points.length);
    if (bottom) faces.push(next,i,points.length+(top?1:0));
  }
  if (top) points.push(top);
  if (bottom) points.push(bottom);
  return mesh(points,faces,length);
}

export function operatorBody(side:number) {
  const back = shell([
    ring(8,a=>[.119*sin(a),.037,.094*cos(a),.59]),
    ring(8,a=>[.121*sin(a),.138,.092*cos(a),.98-.21*Math.abs(sin(a))]),
    ring(8,a=>[.169*sin(a),.235+.028*sin(a)**2,.121*cos(a)-.005,
        .98-.096*cos(2*a)-.13*Math.abs(sin(a))]),
    ring(8,a=>[.145*sin(a),.298+.009*sin(a)**2,.088*cos(a),1.131]),
    ring(8,a=>[.055*sin(a),.366-.021*sin(a)**2,.059*cos(a)+.022,.62]),
  ]);
  // The split wrap widens over the flexed thighs. Keep the rear hem short
  // enough to settle on the ground as the operator falls backwards.
  const wrap = shell([
    ring(8,(a,i)=>[.169*sin(a),-.064-.06*sin(a)**2+.031*sin(3*a),.149*cos(a),i%2?.87:.41]),
    ring(8,(a,i)=>[.138*sin(a),.052+.022*sin(a)*side,.112*cos(a),i%2?1.23:.72]),
    ring(8,(a,i)=>[.139*sin(a),.082+.012*sin(a)*side,.112*cos(a),i%2?1.08:.79]),
  ]);
  // One strip of dyed rawhide crosses the bare back, passes over the outer
  // shoulder and returns to the waist. The port and starboard cuts mirror.
  const strap: Point[] = [], stitching:number[] = [];
  const path: Point[] = [
    [-.059,.014,-.139,.32], [.018,.171,-.14,.81], [.091,.253,-.127,.7],
    [.114,.32,-.061,.88], [.114,.32,.059,1], [.049,.233,.131,.83], [-.073,.061,.12,.38],
  ];
  for (const [x,y,z,light] of path) {
    const i=strap.length;
    for (const edge of [-1,1]) {
      strap.push([side*x+edge*.027,y-edge*side*.009,z*(1-edge*side*x),light]);
    }
    if (i) stitching.push(i-2,i,i-1,i-1,i,i+1);
  }
  return {back, wrap, strap:mesh(strap,stitching)};
}

export function operatorHead(side:number) {
  const face:Point[] = [], facets:number[] = [];
  // Forehead, eye socket, nasal apex, jaw and beard in head space.
  // The five jaw stations are also the field mesh; rows above them
  // continue the relief without separate eyes or floating nose pieces.
  const texels:number[]=[];
  for(let j=0;j<5;j++) {
    const h=[-.047,-.027,.001,.016,.043][j]!;
    for(let i=-3;i<=3;i++){
      const t=Math.abs(i);
      const w=[0,.024,.049,.059][t]!*(j===0?.84:1);
      let z=[.088,.076,.052,.009][t]!;
      if(j===1 && !i)z+=.016;
      if(j===2 && t===1)z-=.004;
      if(j===3)z+=.004;
      const n=face.length;
      face.push([Math.sign(i)*w,h+(j===0?t*.006:0),z,t===3?.73:j===0?.68:j===2?1.23:1.09]);
      texels.push((742+Math.sign(i)*w*438)/1024,(183-h*562)/1024);
      if(j && i<3)facets.push(n-7,n-6,n,n-6,n+1,n);
    }
  }
  const visage=mesh(face,facets);
  visage.setAttribute("uv",new THREE.Float32BufferAttribute(texels,2));
  const hair = shell([
    ring(8,(a,i)=>[.072*sin(a),.052*cos(a)-.014+.008*sin(3*a)*side,.092*cos(a),i%2?.52:.73]),
    ring(8,(a,i)=>[.078*sin(a),.038+.018*cos(a),.095*cos(a),i%2?1.31:.68]),
    ring(8,(a,i)=>[.062*sin(a)+.006*side,.082-.014*cos(a),.078*cos(a)-.008,i%2?1.43:.84]),
  ],[.013*side,side<0?.096:.113,-.026,1.11]);
  const beard = mesh([
    [0,side<0?-.089:-.07,.067,.49],[-.064,.02,.018,.79],[-.05,-.028,.059,.94],
    [0,-.033,.093,.78],[.05,-.028,.059,.94],[.064,.02,.018,.79],
  ],[0,2,1,0,3,2,0,4,3,0,5,4]);
  return {face:visage, hair, beard};
}

export function operatorLimbs() {
  const section = (n:number, r:number, y:number, shade:number) =>
    ring(n,a=>[r*sin(a),y,r*cos(a),shade]);
  return {
    shoulder:shell([section(5,.069,-.393,1.11),section(5,.056,.103,.97),section(5,.044,.611,.84)],
      undefined,[0,-.684,0,.95],.244),
    forearm:shell([section(5,.046,-.617,.75),section(5,.052,-.263,1.07),section(5,.031,.533,.69)],undefined,undefined,.244),
    thigh:shell([section(4,.083,-.562,.62),section(4,.08,-.035,1.11),section(4,.052,.574,.98)],undefined,undefined,.36),
    shin:shell([section(4,.053,-.573,.94),section(4,.061,-.032,1.04),section(4,.033,.515,.57)],undefined,undefined,.36),
    foot:shell([ring(6,a=>[.055*sin(a),-.0445+.006*Math.max(0,cos(a)),.012+.101*cos(a),.53]),
        ring(6,a=>[.051*sin(a),-.017-.005*cos(a),.01+.092*cos(a),1.02])],
      [0,.07,-.036,.96]),
  };
}
