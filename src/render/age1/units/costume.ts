import * as THREE from "three";
import { EMBLEM_IDS, stitchedStandards } from "../emblems";

// Washes over a region's own cloth. Flesh, leather fittings, team bands
// and engraved flint retain their original colors.
const wash: Readonly<Record<string, [number, number, number]>> = {
  civ_valen:    [.95, 1.09, 1.13],
  civ_khorvath: [1.32, .91, .77],
  civ_solari:   [1.21, 1.15, .81],
  civ_vargos:   [.93, .78, .65],
  civ_mireth:   [.74, .69, .93],
  civ_alder:    [.71, 1.14, .74],
  civ_drakkar:  [1.12, .91, .76],
  civ_bastion:  [1.12, .79, .78],
  civ_ferrum:   [.89, .93, 1.19],
  civ_zephyria: [1.12, 1.21, 1.14],
  civ_kemet:    [.62, 1.35, 1.31],
  civ_nexus:    [.76, .93, 1.17],
  civ_redmarch: [1.54, .69, .67],
  civ_dunes:    [1.1, 1.12, 1.13],
  civ_aether:   [1.11, 1.06, 1.28],
};

export const clothDyes = new Float32Array([1, 1, 1, ...EMBLEM_IDS.flatMap(id => wash[id] ?? [1, 1, 1])]);

/** Use a strip of unused atlas space. Each crest sits in its own 64-pixel
 * cell so it can be selected in the vertex shader without an extra sampler. */
export function drawPins(ctx: CanvasRenderingContext2D): void {
  const crests = stitchedStandards(document);
  if (!crests) return;
  ctx.save();
  ctx.fillStyle = "#080808";
  ctx.fillRect(0, 952, 1024, 72);
  for (let i = 0; i <= EMBLEM_IDS.length; i++) {
    const x = 64 * i;
    // A hammered lip with a warm upper bevel. The shader uses the red
    // channel to separate the raised bronze from the recessed team enamel.
    const rim = ctx.createLinearGradient(x + 18,962,x + 42,1014);
    rim.addColorStop(0,"#ffffff");
    rim.addColorStop(.51,"#c0c0c0");
    rim.addColorStop(.79,"#848484");
    rim.addColorStop(1,"#e7e7e7");
    ctx.strokeStyle = rim;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x + 32, 988, 26, 0, Math.PI * 2);
    ctx.stroke();
    if (!i) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + 32, 988, 10, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.drawImage(crests, (i - 1) % 4 * 128, Math.floor((i - 1) / 4) * 128,
        128, 128, x + 7, 963, 50, 50);
    }
  }
  ctx.restore();
}

// The tie sits on the existing sash or torque. Coordinates are local to
// Chest, so a pin follows a bow, backswing or twist without sliding.
const pins: Readonly<Record<string, [number, number, number, number]>> = {
  civilian:       [.076, .075, .248, .072],
  civilian_f:     [.073, .075, .225, .071],
  clubman:        [.076, .078, .263, .078],
  rock_slinger:   [.072, .077, .234, .072],
  trail_scout:    [.081, .108, .274, .078],
  hearth_shaman:  [0, .003, .301, .074],
  hero_a1:        [0, .049, .291, .077],
};

export function fastenPin(root: THREE.Object3D, role: string): void {
  const bone = root.getObjectByName("Chest");
  const anchor = pins[role];
  if (!bone || !anchor || bone.getObjectByName("Clasp")) return;
  const [x, y, z, radius] = anchor;
  const geo = new THREE.CircleGeometry(radius, 8);
  const position = geo.getAttribute("position");
  position.setZ(0, .021);
  geo.computeVertexNormals();
  const pin = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
  pin.rotation.set(-.21, x ? .18 : 0, 0);
  pin.position.set(x, y, z);
  pin.name = "Clasp";
  bone.add(pin);
}
