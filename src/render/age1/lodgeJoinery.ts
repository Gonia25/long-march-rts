import * as THREE from "three";

export type Point = [x:number, y:number, z:number];
type Station = [...Point, radius:number];

export function sheet(xyz:number[], uv:number[], triangles:number[], normals?:number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(triangles);
  if (normals) g.setAttribute("normal", new THREE.Float32BufferAttribute(normals,3));
  else g.computeVertexNormals();
  return g;
}

/**
 * Sweep an unbroken piece of timber or bone in the plane of the entry.
 * The rings share normals across the bend. Keeping the UV seam at the
 * back lets the grain follow even the hooked ends of the antlers.
 */
export function bentPole(path:Station[], sides:number): THREE.BufferGeometry {
  const xyz:number[]=[], uv:number[]=[], indices:number[]=[], normals:number[]=[];
  for (const [row,[x,y,z,r]] of path.entries()) {
    const a=path[row-1] ?? path[row]!, b=path[row+1] ?? path[row]!;
    const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy);
    for (let i=0;i<=sides;i++) {
      const angle=(i/sides-.5)*2*Math.PI;
      const s=Math.sin(angle)/len, nx=dy*s, ny=-dx*s, nz=Math.cos(angle);
      const k=xyz.length/3, next=k+sides+1;
      xyz.push(x+r*nx,y+r*ny,z+r*nz);
      normals.push(nx,ny,nz);
      uv.push(i/sides,row/(path.length-1));
      if (row<path.length-1 && i<sides) indices.push(k,k+1,next, k+1,next+1,next);
    }
  }
  return sheet(xyz,uv,indices,normals);
}

/**
 * Half-sections of the mask, muzzle to forehead. Columns run from the
 * centre ridge, across the openings and cheekbone, to the back. Lean the
 * face up so the hollows are visible from the normal playing angle.
 */
const skull:readonly Point[][] = [
  [[0,1.69,2.699],[.014,1.694,2.696],[.039,1.712,2.672],[.046,1.721,2.618],[0,1.75,2.56]],
  [[0,1.762,2.734],[.012,1.763,2.725],[.056,1.79,2.699],[.087,1.798,2.611],[0,1.802,2.532]],
  [[0,1.897,2.73],[.028,1.883,2.72],[.071,1.91,2.683],[.111,1.926,2.584],[0,1.939,2.434]],
  [[0,1.994,2.692],[.057,1.976,2.683],[.147,1.998,2.61],[.184,2.009,2.537],[0,2.013,2.366]],
  [[0,2.149,2.639],[.064,2.111,2.627],[.185,2.153,2.573],[.214,2.108,2.485],[0,2.112,2.356]],
  [[0,2.217,2.524],[.089,2.207,2.521],[.147,2.186,2.484],[.162,2.158,2.428],[0,2.161,2.4]],
];

export function skullMask(close:boolean):[bone:THREE.BufferGeometry, recesses:THREE.BufferGeometry] {
  const bone:number[]=[],uv:number[]=[],faces:number[]=[];
  const holes:number[]=[],dark:number[]=[],cuts:number[]=[];
  for(const side of [-1,1]){
    const start=bone.length/3;
    for(const row of skull)for(const [x,y,z] of row){
      bone.push(x*side,y,z);
      uv.push(.5+x*side*2,(y-1.68)*1.86);
    }
    const width=skull[0]!.length;
    for(let i=0;i<skull.length-1;i++)for(let j=0;j<width-1;j++){
      const a=start+i*width+j;
      const b=a+1, c=a+width+1, d=a+width;
      const rim=side>0?[a,b,c,d]:[a,d,c,b];
      if(close && j===1 && i===3){
        // Bevel the four corners to round the socket and narrow the
        // temples. The dark patch shares the same cut edge as the bone.
        const first=holes.length/3;
        const trim=(p:number,q:number)=>{
          const v=bone.length/3;
          for(let m=0;m<3;m++){
            const x=bone[p*3+m]!*.706+bone[q*3+m]!*.294;
            bone.push(x);
            holes.push(x);
          }
          uv.push(uv[p*2]!,uv[p*2+1]!);
          dark.push(.5,.5);
          return v;
        };
        for(let j=0;j<4;j++){
          const p=rim[j]!;
          const left=trim(p,rim[(j+3)%4]!),right=trim(p,rim[(j+1)%4]!);
          faces.push(left,p,right);
        }
        for(let k=1;k<7;k++)cuts.push(first,first+k,first+k+1);
      }else if(j===1 && (i===3 || i===1)){
        const k=holes.length/3;
        for(const p of rim)holes.push(bone[p*3]!,bone[p*3+1]!,bone[p*3+2]!);
        dark.push(.2,.2,.8,.2,.8,.8,.2,.8);
        cuts.push(k,k+1,k+2,k,k+2,k+3);
      }else faces.push(rim[0]!,rim[1]!,rim[2]!,rim[0]!,rim[2]!,rim[3]!);
    }
    // Each cap spans only its own half to retain the nasal crest.
    for(const end of [0,1]) {
      const a=start+end*(skull.length-1)*width;
      for(let j=1;j<width-1;j++){
        if(end===(side>0?0:1))faces.push(a,a+j+1,a+j);
        else faces.push(a,a+j,a+j+1);
      }
    }
  }
  return [sheet(bone,uv,faces),sheet(holes,dark,cuts)];
}
