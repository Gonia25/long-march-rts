import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import type { Age1Part } from "./geometry";

/** The short domestic screens and the one-tile wall use the same craft.
 * Shaved points and bark share a crooked shoulder. The rails sit on both
 * faces and the bindings pass over them, leaving both ends readable. */
export function stockade(close: boolean, fortified: boolean): Age1Part[] {
  const parts: Age1Part[] = [];
  const count = fortified ? (close ? 7 : 6) : 10;
  const span = fortified ? 1 : 2.18;
  const step = span/count, r = step*.537;
  const segments = close ? 6 : 4;
  const top = fortified ? .804 : .69;
  const up = new THREE.Vector3(0,1,0);
  function rail(a:THREE.Vector3, b:THREE.Vector3, radius:number) {
    const d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(radius*.96,radius,d.length(),close ? 5 : fortified ? 3 : 4,1,true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,d.normalize()));
    g.translate((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5);
    parts.push({geometry:g,tile:T.Timber,color:0xb6997c});
  }

  // Wrap a plaited strap out over the rail and tuck both ends behind it.
  function binding(x:number, y:number, z:number, side:number, sign:number) {
    const g = new THREE.BufferGeometry();
    const points:number[] = [];
    for(const row of [1,0,-1]) {
      const across = x+row*sign*r*.72;
      const depth = row ? z+side*.018 : side*(r+.081+.005*sign);
      for(const edge of [-1,1]) {
        points.push(across+edge*.019,y+row*.141-edge*.011*sign,depth);
      }
    }
    const faces = [0,2,1,1,2,3,2,4,3,3,4,5];
    g.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute([0,1,1,1,0,.5,1,.5,0,0,1,0],2));
    g.setIndex(side>0 ? faces : faces.reverse());
    g.computeVertexNormals();
    parts.push({geometry:g,tile:T.Rope,color:0xe4c187});
  }
  for (let i=0; i<count; i++) {
    const x = (i+.5)*step-span*.5, z = .027*Math.sin(i*2.74);
    const h = top+.208+.094*Math.cos(i*4.7)+.048*Math.sin(i*2.67);
    const length = .194+.067*Math.sin(i*1.71);
    const lean = .037*Math.sin(i*3.79);
    const stalk = new THREE.CylinderGeometry(r*.94,r*1.05,h+.05,segments,1,true).translate(0,(h-.05)*.5,0);
    const cut = new THREE.ConeGeometry(r*.94,length,segments,1,true).translate(0,h+length*.5,0);
    for (const g of [stalk,cut]) {
      const p = g.getAttribute("position");
      for (let j=0; j<p.count; j++) {
        const dx = p.getX(j), y = p.getY(j);
        // Draw the cut deep on one side, then taper to a slightly off-centre tip.
        const notch = Math.abs(y-h)<.001 ? dx*.53 : 0;
        p.setXYZ(j,x+dx+lean*y+(y>h+.02 ? .028 : 0),y+notch,z+p.getZ(j));
      }
      g.computeVertexNormals();
    }
    parts.push({geometry:stalk,tile:T.Timber,color:[0xb99c80,0xd2b690,0x987e62,0xd5b698][i%4]!});
    parts.push({geometry:cut,tile:T.Logs,color:i%3 ? 0xeac78c : 0xd29b68});
  }
  for (const side of [-1,1]) {
    const z = side*(r+.01);
    for(const y of [top,.235]) {
      rail(new THREE.Vector3(-span*.5,y,z),new THREE.Vector3(span*.5,y-.039,z),.048);
    }
    if(fortified && !close) continue;
    for (let i=1; i<count; i+=3) {
      const y = top-.039*(i+.5)/count;
      const x = (i+.5)*step-span*.5+.037*Math.sin(i*3.79)*y;
      for(const sign of [-1,1]) binding(x,y,.027*Math.sin(i*2.74),side,sign);
      if (fortified) {
        rail(new THREE.Vector3(x-.035,0,z*3.38),new THREE.Vector3(x,y,z),.055);
      }
    }
  }
  return parts;
}
