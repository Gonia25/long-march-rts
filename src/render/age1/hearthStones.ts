/** The hall's central hearth. Five-sided river cobbles sit partly in the
 * doorstep. Their tilted crowns catch light from above and from the coals.
 * Build a single indexed ring with no undersides or hidden interior caps. */
import * as THREE from "three";

export function firePitGeometry():THREE.BufferGeometry {
  const {cos,sin,PI}=Math;
  const points:number[]=[], colours:number[]=[], faces:number[]=[];
  const tint=new THREE.Color();
  function point(x:number,y:number,z:number,colour:number,light=1) {
    tint.setHex(colour);
    points.push(x,y,z);
    colours.push(tint.r*light,tint.g*light,tint.b*light);
    return points.length/3-1;
  }
  function join(a:number,b:number,n:number) {
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      faces.push(a+i,a+j,b+i, b+i,a+j,b+j);
    }
  }
  const tones=[0x85786a,0x746762,0xb4a081,0x787878,0x635648];
  for(let i=0;i<11;i++) {
    const a=2*PI*i/11, x=sin(a), z=cos(a);
    const colour=tones[i%tones.length]!;
    const r=.446+.036*cos(5.24*i);
    const height=.169+.05*sin(3.79*i);
    const base=points.length/3;
    for(let row=0;row<3;row++){
      for(let k=0;k<5;k++){
        const b=k*2*PI/5+.215*i+.17*row;
        const w=(1+.091*sin(i*2.27+k))*(row===2?.697:row===1?1.04:.93);
        const radial=r+.148*cos(b)*w, side=.153*sin(b)*w;
        const y=row===0 ? -.175 : height*(row===1?.55:1)+.037*sin(b+i);
        point(x*radial+z*side,y,z*radial-x*side,colour,row===0?.162:row===1?.575:1.35+.26*cos(7*i+k*3));
      }
    }
    join(base,base+5,5);
    join(base+5,base+10,5);
    for(let k=1;k<4;k++)faces.push(base+10,base+10+k,base+11+k);
  }
  const heart=point(0,.083,0,0xff5b09);
  for(let i=0;i<12;i++) {
    const a=i*2*PI/12;
    point(.451*sin(a),.019,.451*cos(a),i%2 ? 0x220d06:0x5f2510);
    faces.push(heart,heart+i+1,heart+(i+1)%12+1);
  }
  for(let i=0;i<6;i++){
    const a=2*PI*i/6+.214*sin(3.3*i), x=sin(a), z=cos(a);
    const base=points.length/3;
    // The upper ends cross just above the coals. Leave the blackened
    // ends intact, drawing hot seams down the inner faces.
    for(let k=0;k<2;k++)for(let j=0;j<5;j++){
      const t=2*PI*j/5+.31*i;
      const u=.062*sin(t), r=(k?-.091:.388)+.036*cos(t);
      const y=(k?.297+.041*sin(i*4):.087)+.051*cos(t);
      point(x*r+z*u,y,z*r-x*u,j===2||j===3?0xed4e09:k?0x5a1a05:0x2f2017);
    }
    join(base,base+5,5);
    for(let k=1;k<4;k++)faces.push(base,base+k+1,base+k);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}
