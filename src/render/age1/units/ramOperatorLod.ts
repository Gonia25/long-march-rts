import * as THREE from "three";

const ring = (start: number, ...steps: number[]) => steps.map(i => start+i);

// Join rings of equal width, or taper to one point at either end.
function join(out: number[], ...rows: number[][]) {
  for (let k=1; k<rows.length; k++) {
    const a=rows[k-1]!, b=rows[k]!, n=Math.max(a.length,b.length);
    for (let i=0; i<n; i++) {
      const j=(i+1)%n;
      if (a.length>1) out.push(a[i]!,a[j]!,b[i] ?? b[0]!);
      if (b.length>1) out.push(b[i]!,a[j] ?? a[0]!,b[j]!);
    }
  }
}

/** The generic simplifier only sees the idle pose. Follow the rings in
 * ramOperator so that a raised boot, moving elbow or braced shoulder never
 * gets folded into the chassis. All tiers still use the original VAT. */
export function fitCrew(root: THREE.Group, kit: {
  combat: THREE.BufferGeometry;
  strategic: THREE.BufferGeometry;
  formations?: THREE.BufferGeometry[];
}) {
  if (!kit.formations) return; // Simplification unavailable. Keep the close mesh.

  // compileHearth concatenates visible parts in traversal order, without
  // welding vertices. Each operator group follows the complete chassis.
  const offsets = new Map<string,number>();
  const hands = new Map<number,THREE.BufferAttribute>();
  let count=0, first=Infinity, end=0;
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh && obj.visible)) return;
    const start=count;
    count+=obj.geometry.getAttribute("position").count;
    if (obj.name.startsWith("Port") || obj.name.startsWith("Starboard")) {
      offsets.set(obj.name,start);
      if (obj.geometry instanceof THREE.OctahedronGeometry && obj.geometry.index) {
        hands.set(start,obj.geometry.index);
      }
      first=Math.min(first,start);
      end=count;
    }
  });
  if (!offsets.size || count !== kit.combat.getAttribute("position").count) return;

  const combat:number[]=[], far:number[]=[], crowd:number[]=[];
  const six=[0,2,3,4,5,6], tri=[0,2,3];
  for (const side of ["Port","Starboard"]) {
    const part = (name:string) => offsets.get(side+name)!;
    const back=part("Back"), wrap=part("Wrap"), sash=part("Strap");
    const face=part("Face"), hair=part("Hair"), chin=part("Beard");
    function strap(out:number[], ...steps:number[]) {
      for (let i=1; i<steps.length; i++) {
        const a=sash+2*steps[i-1]!, b=sash+2*steps[i]!;
        out.push(a,b,a+1,a+1,b,b+1);
      }
    }

    // Six-sided torso and crown. Preserve the beard and the grip on the bar.
    join(combat,ring(back,...six),ring(back+16,...six),ring(back+32,...six));
    join(combat,ring(wrap,1,3,5,7),ring(wrap+16,1,3,5,7));
    join(combat,ring(hair,...six),ring(hair+16,...six),[hair+24]);
    for (const i of [face,face+3]) combat.push(i,i+3,i+28,i+3,i+31,i+28);
    for (let i=1; i<=4; i++) combat.push(chin,chin+i+1,chin+i);
    strap(combat,0,2,3,4,6);

    // At field scale the shoulder line and dark head carry the silhouette.
    const neck=back+32, left=back+22, right=back+18, spine=back+20;
    join(far,[wrap+2,back+4,wrap+6],[right,spine,left],[neck]);
    join(far,[back+16],[face+31,hair+18,hair+4,hair+22],[hair+24]);
    strap(far,0,2);
    join(crowd,ring(wrap,0,3,5),[back+16,right,left],[neck]);
    join(crowd,[back+16],[hair+24,hair+3,hair+5]);
    crowd.push(hair+24,hair+3,hair+5);

    // Left and right chains follow rigCrew's joint order. Keep the complete
    // grip at combat distance so it encloses the bar throughout the stroke.
    const joint = (i:number) => part("Joint"+i);
    for (const i of [2,8]) {
      const upper=joint(i), arm=joint(i+1), thigh=joint(i+2), shin=joint(i+3);
      const boot=joint(i+4), hand=joint(i+5);
      join(combat,[upper+15],ring(upper,...tri),ring(upper+10,...tri));
      join(combat,ring(arm,...tri),ring(arm+10,...tri));
      join(combat,ring(thigh,0,1,3),ring(thigh+8,0,1,3));
      join(combat,ring(shin,0,1,3),ring(shin+8,0,1,3));
      join(combat,ring(boot,0,1,3,5),[boot+12]);
      const palm=hands.get(hand);
      if (!palm) return;
      for (let k=0; k<palm.count; k++) combat.push(hand+palm.getX(k));
      join(far,[i===2 ? left : right],ring(arm,...tri),[arm+10]);
      join(far,ring(thigh,0,1,3),ring(shin,0,1,3),ring(shin+8,0,1,3));
      far.push(shin+9,shin+11,boot);
      join(crowd,ring(thigh,0,1,3),[boot]);
    }
  }

  // Preserve every chassis triangle and never exceed the reduced index count.
  for (const [g,crew] of [[kit.combat,combat],[kit.strategic,far],[kit.formations[0],crowd]] as const) {
    if (!g?.index || !crew.every(i=>i>=first && i<end)) continue;
    const source=g.index.array, indices:number[]=[];
    for (let i=0; i<source.length; i+=3) {
      if (source[i]!<first || source[i]!>=end) indices.push(source[i]!,source[i+1]!,source[i+2]!);
    }
    if (indices.length+crew.length<=source.length) g.setIndex(indices.concat(crew));
  }
}
