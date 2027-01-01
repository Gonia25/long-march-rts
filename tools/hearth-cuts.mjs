/**
 * Build the three animated distance index lists while authoring the GLBs.
 * Keep the elbow, planted foot, wrist, knee, waist and shoulder loops in
 * the same order at all distances. Reduce rigid things (hair, equipment)
 * separately so a hand cannot collapse into a grip in another pose.
 */
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

const cuts = {
  inlay:  [[3,0,2,3], [3,0,3], [2,0,3]],
  panel:  [[4,0,1,2,3], [3,0,2,3], null],
  torso:  [[10,0,2,4,5,7,9], [8,0,3,5,7,9], [6,0,4,6,9]],
  // The fur collar already covers the two shoulder rings of the torso.
  // Keep the entire chest up to the shoulder and the moving neck above it.
  mantled: [[10,0,2,4,7,9], [8,0,3,5,9], [6,0,4,9]],
  hem:    [[12,1,2,3,5], [10,2,3,5], [8,2,3,5]],
  belt:   [[8,1,3], [8,1,3], [6,1,3]],
  mantle: [[16,0,1,2,3], [12,0,2,3], [8,0,2,3]],
  pouch:  [[5,0,2,4,5], [4,0,2,5], null],
  strap:  [[3,0,2,4,5,6,7,9,11,12], [3,0,3,5,6,7,9,12], [2,0,3,5,6,7,9,12]],
};

function garment(sections,level) {
  const elements=[];
  const covered=sections.some(([part])=>part==="mantle");
  for(const [name,start,width] of sections) {
    if(name==="trim")continue; // Small protruding piping resolves only at close range.
    if(name==="charm") {
      // The stone or bead is set into the garment. Keep the four facets
      // facing the camera at field distance, without a second hidden rim.
      if(level===0)elements.push(start,start+4,start+3,start,start+3,start+5,
        start+6,start+3,start+4,start+6,start+5,start+3);
      continue;
    }
    const selection=cuts[name==="torso" && covered?"mantled":name][level];
    if(!selection) continue;
    const [n,...rows]=selection;
    const open=name==="strap" || name==="panel" || name==="inlay";
    const point=(row,i)=>start+width*row+Math.round(i*(open?(width-1)/(n-1):width/n));
    for(let j=1;j<rows.length;j++) {
      for(let i=0;i<(open?n-1:n);i++) {
        const next=(i+1)%n;
        const a=point(rows[j-1],i), b=point(rows[j-1],next);
        const c=point(rows[j],i), d=point(rows[j],next);
        elements.push(a,b,c,c,b,d);
      }
    }
  }
  return elements;
}

function rigid(prim,head,level) {
  const pos=prim.getAttribute("POSITION");
  const indices=prim.getIndices()?.getArray() ?? Uint32Array.from({length:pos.getCount()},(_,i)=>i);
  // Allocate the same silhouette budget as the previous distance heads,
  // plus the rings rescued from inside sleeves. Extra locks, brow and
  // ear details are part of the close projection, never a global levy.
  const keep=head ? [.432,.296,.183][level] : [.66,.42,.25][level];
  // Reserve the lip and nose break for close range. The lower
  // cuts trade those two 12-sided courses back to the silhouette.
  const target=Math.max(8,Math.round(keep*(indices.length/3-(head?48:0))));
  if(indices.length<=target*3) return indices;
  const locked=new Uint8Array(pos.getCount());
  const cost=new Float32Array(pos.getCount()*3);
  const color=prim.getAttribute("COLOR_0");
  for(let i=0;i<pos.getCount();i++) {
    if(color) cost.set(color.getElement(i,[]),3*i);
    const [x,y,z]=pos.getElement(i,[]);
    if (head && (!level && z>.145 || y>.291 && Math.abs(x)>.16)) locked[i]=1;
  }
  // Each rigid piece keeps its own extrema, including the points of
  // antlers and the shaft and ferrule on the long scout spear.
  for(let d=0;d<6;d++) {
    const axis=d>>1, sign=d&1?1:-1;
    let best=-Infinity, index=0;
    for(let i=0;i<pos.getCount();i++) {
      const v=sign*pos.getArray()[i*3+axis];
      if(v>best) { best=v; index=i; }
    }
    locked[index]=1;
  }
  return MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(indices),pos.getArray(),3,
    cost,3,[.043,.063,.05],locked,target*3,.34,["Permissive","RegularizeLight"])[0];
}

export async function bakeCuts(root,sections,limbCuts) {
  await MeshoptSimplifier.ready;
  const totals=[0,0,0];
  for(const node of root.listNodes()) {
    if (!node.getMesh()) continue;
    const primitives=node.getMesh().listPrimitives();
    if(primitives.length!==1)throw Error("Expected one primitive per kit part");
    const prim=primitives[0],count=prim.getAttribute("POSITION").getCount();
    const lists=[0,1,2].map(level=>{
      const ids=node.getName()==="Fitted" ? garment(sections,level).concat(limbCuts[level]) : rigid(prim,node.getName()==="Portrait",level);
      if(!ids.length || ids.length%3 || ids.some(i=>i>=count || !Number.isInteger(i))) throw Error("Invalid distance kit "+node.getName());
      totals[level]+=ids.length/3;
      // Little-endian unsigned shorts, local to this mesh. Node extras
      // survive GLTFLoader without requiring another decoder or request.
      const bytes=Buffer.alloc(ids.length*2);
      ids.forEach((id,i)=>bytes.writeUInt16LE(id,i*2));
      return bytes.toString("base64");
    });
    node.setExtras({...node.getExtras(), distanceIndices:lists});
  }
  return totals;
}
