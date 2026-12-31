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
    ring(8,a=>[.106*sin(a),.036,.082*cos(a),.62]),
    ring(8,a=>[.196*sin(a),.229+.034*sin(a)**2,.133*cos(a)-.011,1.04+.071*cos(2*a)]),
    ring(8,a=>[.083*sin(a),.352-.023*sin(a)**2,.071*cos(a)+.011,.84]),
  ]);
  // The split wrap widens over the flexed thighs. Keep the rear hem short
  // enough to settle on the ground as the operator falls backwards.
  const wrap = shell([
    ring(8,(a,i)=>[.181*sin(a),-.054-.072*sin(a)**2+.018*sin(3*a),.155*cos(a),i%2?.72:.43]),
    ring(8,(a,i)=>[.139*sin(a),.082+.012*sin(a)*side,.112*cos(a),i%2?1.08:.79]),
  ]);
  // One strip of dyed rawhide crosses the bare back, passes over the outer
  // shoulder and returns to the waist. The port and starboard cuts mirror.
  const strap: Point[] = [], stitching:number[] = [];
  const path: Point[] = [
    [-.059,.014,-.125,.32], [.018,.171,-.141,.76], [.091,.253,-.134,.63],
    [.126,.322,-.055,.84], [.118,.317,.048,1], [.049,.233,.128,.79], [-.073,.061,.105,.38],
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
  for (const brow of [false,true]) {
    for (let i=-2;i<=2;i++) {
      const a=i*1.054;
      face.push([(brow?.091:.076)*sin(a),brow?.046:-.052+.018*Math.abs(sin(a)),
        .021+(brow?.089:.082)*cos(a),brow?.89:.78]);
    }
  }
  for (let i=0;i<4;i++) facets.push(i,i+1,i+5,i+1,i+6,i+5);
  face.push([-.028,-.014,.091,.72],[.028,-.014,.091,.72],[0,-.009,.138,1.13],[0,.032,.104,1]);
  facets.push(10,11,12,10,12,13,12,11,13);

  const hair = shell([
    ring(8,(a,i)=>[.105*sin(a),.069*cos(a)-.023+.016*sin(3*a)*side,.117*cos(a),i%2?.53:.66]),
    ring(8,(a,i)=>[.093*sin(a)+.007*side,.082-.016*cos(a),.104*cos(a)-.012,i%2?1.32:.96]),
  ],[.016*side,.139,-.026,1.2]);
  const beard = mesh([
    [0,side<0?-.117:-.097,.072,.43],[-.086,.017,.018,.79],[-.070,-.018,.083,.88],
    [0,-.021,.123,.72],[.070,-.018,.083,.88],[.086,.017,.018,.79],
  ],[0,2,1,0,3,2,0,4,3,0,5,4]);
  return {face:mesh(face,facets), hair, beard};
}

export function operatorLimbs() {
  const section = (n:number, r:number, y:number, shade:number) =>
    ring(n,a=>[r*sin(a),y,r*cos(a),shade]);
  return {
    shoulder:shell([section(5,.086,-.341,1.09),section(5,.053,.579,.85)],
      undefined,[0,-.802,0,.91],.244),
    forearm:shell([section(5,.064,-.601,.97),section(5,.041,.52,.69)],undefined,undefined,.244),
    thigh:shell([section(4,.106,-.561,.6),section(4,.072,.554,1.09)],undefined,undefined,.36),
    shin:shell([section(4,.071,-.553,.91),section(4,.047,.51,.63)],undefined,undefined,.36),
    foot:shell([ring(6,a=>[.069*sin(a),-.0445+.009*Math.max(0,cos(a)),.012+.102*cos(a),.68])],
      [0,.081,-.036,1.11]),
  };
}
