import * as THREE from "three";
import { merge, paint } from "../props/geom";
import { INITIAL_INSTANCES } from "./instanceBuffers";

export const LOADS = ["food", "water", "log", "stone", "gold", "copper"] as const;
export type Load = typeof LOADS[number] | "emptyPail" | "meat";

// The local origin is the grip, midway between the palms.
function carryGeometry(kind: Load): THREE.BufferGeometry {
  if (kind === "log") {
    const log = (r: number, length: number, y: number, z: number, bark: number) => {
      const body = paint(new THREE.CylinderGeometry(r*.92, r, length, 7).rotateZ(Math.PI / 2), bark);
      const n = body.getAttribute("normal"), c = body.getAttribute("color");
      const end = new THREE.Color(0xefbd78);
      for (let i = 0; i < n.count; i++) {
        if (Math.abs(n.getX(i)) > .95) c.setXYZ(i, end.r, end.g, end.b);
        else if (i%12 < 6) c.setXYZ(i, c.getX(i)*.67, c.getY(i)*.64, c.getZ(i)*.62);
      }
      return body.translate(0, y, z);
    };
    return merge([
      log(.069, .83, -.026, -.048, 0x825127),
      log(.066, .72, -.026, .075, 0x673b1a),
      log(.063, .91, .073, .014, 0x94613a),
      ...[-1, 1].flatMap(side => [
        paint(new THREE.CylinderGeometry(.137,.136,.028,8,1,true)
          .rotateZ(Math.PI/2).translate(side*.167,.011,.014), 0x41291a),
        paint(new THREE.CylinderGeometry(.139,.138,.011,8,1,true)
          .rotateZ(Math.PI/2).translate(side*.167,.011,.014), 0xdbac68),
      ]),
    ]);
  }
  const staves = paint(new THREE.CylinderGeometry(.218, .158, .18, 8, 1, kind === "emptyPail")
    .translate(0,-.026,0), 0x905e36);
  const c = staves.getAttribute("color");
  for (let i=0; i<48; i++) {
    if (i%12 < 6) c.setXYZ(i, c.getX(i)*.67, c.getY(i)*.64, c.getZ(i)*.62);
  }
  const parts = [
    staves,
    paint(new THREE.CylinderGeometry(.231, .224, .024, 8, 1, true).translate(0,.055,0), 0xdda05c),
    paint(new THREE.CylinderGeometry(.187, .18, .018, 8, 1, true).translate(0,-.053,0), 0x59351d),
  ];
  if (kind === "emptyPail") {
    parts.push(paint(new THREE.CircleGeometry(.158, 8).rotateX(-Math.PI/2).translate(0,-.116,0), 0x412b19));
    return merge(parts);
  }
  if (kind === "water") {
    const surface = new THREE.CircleGeometry(.211, 8).rotateX(-Math.PI/2).translate(0,.068,0);
    parts.push(paint(surface, 0x2d819f));
    parts.push(paint(new THREE.RingGeometry(.106,.146,8,1,.41,2.4)
      .rotateX(-Math.PI/2).translate(0,.071,0), 0xd3eef1));
    parts.push(paint(new THREE.RingGeometry(.142,.162,4,1,3.8,1.1)
      .rotateX(-Math.PI/2).translate(0,.072,0), 0x82c9dc));
    return merge(parts);
  }
  if (kind === "meat") {
    for (const sign of [-1,1]) {
      parts.push(paint(new THREE.IcosahedronGeometry(.098,0).scale(1.35,.86,.84)
        .translate(-.047*sign,.093,.083*sign),sign>0 ? 0x963c25 : 0xb7532c));
      parts.push(paint(new THREE.CylinderGeometry(.023,.037,.13,5)
        .rotateZ(sign*1.07).translate(-sign*.168,.137,sign*.08),0xd6ac7d));
      parts.push(paint(new THREE.TetrahedronGeometry(.05)
        .translate(-sign*.221,.16,sign*.08),0xffe6bf));
    }
    return merge(parts);
  }
  const colors = {
    food: [0xb62f1b, 0xeaa83d], stone: [0x80776d, 0xb9b0a1],
    gold: [0xb57820, 0xf6ca4b], copper: [0x8e421f, 0xdb7c43],
  }[kind];
  for (let i = 0; i < 4; i++) {
    const lump = new THREE.IcosahedronGeometry(kind === "food" ? .078 : .092, 0);
    if (kind !== "food") lump.scale(1.17,.92,.79).rotateY(2.4*i).rotateZ(.27*i);
    lump.translate(Math.cos(i * 1.57) * .112, .073 + (i % 2) * .024, Math.sin(i * 1.57) * .092);
    parts.push(paint(lump, colors[i % 2]!));
  }
  if (kind === "food") for (const sign of [-1,1]) {
    parts.push(paint(new THREE.TetrahedronGeometry(.079).scale(1.4,.39,.69)
      .rotateZ(.48*sign).translate(.037*sign,.17,0),sign>0 ? 0x86a344 : 0x4f711c));
  }
  return merge(parts);
}

// The same hand socket works at every distance. Reserve twelve triangles
// for the timber ends or a colored load in the top of a basket.
function reducedGeometry(kind: Load): THREE.BufferGeometry {
  if (kind === "log") {
    const logs = paint(new THREE.CylinderGeometry(.171,.171,.87,3).rotateZ(Math.PI / 2), 0x874624);
    const color = logs.getAttribute("color"), normal = logs.getAttribute("normal");
    const wood = new THREE.Color(0xe9aa5f);
    for (let i=0; i<normal.count; ++i) {
      if (Math.abs(normal.getX(i)) > .95) color.setXYZ(i,wood.r,wood.g,wood.b);
    }
    return logs;
  }
  const tone = {
    meat: 0xb44726, food: 0xd95321, stone: 0xaaa19b, gold: 0xf3bd35, copper: 0xce6d3b,
    water: 0x4da2c6, emptyPail: 0x452a17,
  }[kind];
  const y = kind === "water" || kind === "emptyPail" ? .069 : .145;
  const staves = paint(new THREE.CylinderGeometry(.239,.178,.187,4,1,true).translate(0,-.024,0), 0x905330);
  const cap = new THREE.CircleGeometry(.239,4).rotateX(-Math.PI/2).translate(0,.069,0);
  cap.getAttribute("position").setY(0,y);
  cap.computeVertexNormals();
  return merge([staves,paint(cap,tone)]);
}

export class LoadMesh extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  private readonly close: THREE.BufferGeometry;
  private readonly reduced: THREE.BufferGeometry;

  constructor(kind: Load) {
    super(carryGeometry(kind), new THREE.MeshLambertMaterial({vertexColors:true}), INITIAL_INSTANCES);
    this.close = this.geometry;
    this.reduced = reducedGeometry(kind);
    if (kind === "emptyPail") this.material.side = THREE.DoubleSide;
    this.name = "Age1/Load/" + kind;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.count = 0;
    this.frustumCulled = false;
    this.castShadow = true;
    this.visible = false;
  }

  show(reduced: boolean): void {
    this.geometry = reduced ? this.reduced : this.close;
    this.castShadow = !reduced;
    this.visible = true;
    this.instanceMatrix.clearUpdateRanges();
    this.instanceMatrix.addUpdateRange(0, this.count * 16);
    this.instanceMatrix.needsUpdate = true;
  }

  release(): void {
    this.removeFromParent();
    this.dispose();
    this.close.dispose();
    this.reduced.dispose();
    this.material.dispose();
  }
}
