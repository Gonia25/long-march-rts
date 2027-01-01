import * as THREE from "three";
import { crowdPanel } from "./workwear";
import type { Sample } from "./skin";

interface Stream {
  samples: Sample[];
  positions: number[];
  normals: number[];
  paint: number[];
  teams: number[];
  ids: number[];
  uvs: number[];
}

/**
 * Thin tools and faces disappear if the entire character is reduced to
 * ~100 triangles. Instead, skin a second outline to the same joints during
 * the *same* bake. Three crowd resolutions share its vertices. The GPU only
 * switches an index buffer when the number of people on screen changes.
 */
export function appendFormation(root: THREE.Object3D, role: string, stream: Stream, whiteU: number, whiteV: number, panels?: number[]) {
  const { samples, positions, normals, paint, teams, ids, uvs } = stream;
  const start = ids.length;
  const proxy = new THREE.BufferGeometry();
  const color = new THREE.Color();
  // Rings are oriented along a joint's local +Y. A single vertex makes
  // a tapered end, e.g. the toe or point of a spear.
  function ring(name: string, y: number, w: number, d: number, hex: number, team = 0, x = 0, z = 0, sides = 4) {
    const bone = root.getObjectByName(name)!;
    const part = { geometry: proxy, matrixWorld: bone.matrixWorld };
    const vertices: number[] = [];
    color.setHex(hex);
    const count = w ? sides : 1;
    for (let i = 0; i < count; i++) {
      const t = (i + .5) * 2 * Math.PI / count, sx = Math.sin(t), sz = Math.cos(t);
      vertices.push(ids.length);
      samples.push({part, index: ids.length - start});
      ids.push(samples.length - 1);
      positions.push(x + w * sx, y, z + d * sz);
      normals.push(sx, w ? .12 : Math.sign(y), w ? sz : 0);
      paint.push(color.r, color.g, color.b);
      teams.push(team * (team < 0 ? (sx < 0 ? -1 : -.04) : (sx > 0 ? 1 : .15)));
      uvs.push(whiteU, whiteV);
      panels?.push(crowdPanel(name,y));
    }
    return vertices;
  }
  const sets = [[], [], []] as number[][];
  function strip(tier: number, sides: 3 | 4 | 8, ...rings: number[][]) {
    const out = sets[tier]!;
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1]!, b = rings[j]!;
      for (let i = 0; i < sides; i++) {
        const stride = Math.max(a.length,b.length) / sides;
        const k = i * stride, l = ((i + 1) % sides) * stride;
        if (a.length > 1) out.push(a[k]!, a[l]!, b[k] ?? b[0]!);
        if (b.length > 1) out.push(b[l]!, b[k]!, a[l] ?? a[0]!);
      }
    }
  }

  const worker = role.startsWith("civilian"), woman = role === "civilian_f";
  const club = role === "clubman", sling = role === "rock_slinger", scout = role === "trail_scout";
  const priest = role === "hearth_shaman", king = role === "hero_a1";
  const leather = 0x68472d, skin = king ? 0x965433 : woman ? 0xbc7951 : club ? 0x9b593c : scout ? 0x98583e : 0xac6d48;
  const cloth = priest ? 0x87705c : woman ? 0x956f53 : king ? 0xe0be92 : 0x885737;
  const hair = king ? 0xf3dfac : priest ? 0xdec7a5 : sling ? 0x362a28 : scout ? 0x533725 : 0x2f1c14;
  // Fit the same art directions to the existing crowd vertices. The
  // raised forearm and contacting toe keep their original joint travel.
  const muscle=king?1:club?.98:woman?.77:sling||priest?.787:.849;
  const thigh=king?1:club?.937:woman?.82:.849;
  for (const side of ["L", "R"]) {
    for (const arm of [false, true]) {
      const u = (arm ? "UpperArm" : "Thigh") + side, l = (arm ? "Forearm" : "Shin") + side;
      const end = (arm ? "Hand" : "Foot") + side;
      const joint = ring(u, -.06, 0, 0, arm ? skin : cloth);
      const top = ring(u, 0, arm ? .117*muscle : .131*thigh, arm ? .117*muscle : .146*thigh, arm ? skin : cloth);
      const bend = ring(l, 0, arm ? .086*muscle : .105*thigh, arm ? .089*muscle : .119*thigh, arm ? skin : 0x96633f);
      const ankle = ring(l, arm ? .26 : .427, arm ? .068*muscle : .101*(king?1:.714), arm ? .069*muscle : .11*(king?1:.69), leather);
      const tip = ring(end, arm ? .135 : .21, 0, 0, arm ? skin : 0x37241a);
      const toe = ring(end, arm ? .084 : .113, arm ? .061*muscle : .084*thigh, arm ? .05*muscle : .08*thigh, arm ? skin : 0x48311f);
      strip(0, 4, top, bend, ankle, toe, tip);
      strip(1, 4, top, bend, ankle, tip);
      strip(2, 4, joint, bend, tip);
    }
  }
  const hem = priest ? -.64 : woman ? -.47 : king ? -.36 : -.24;
  const bottom = ring("Hips", hem, 0, 0, leather);
  const skirt = ring("Hips", hem, .306, .24, cloth, .52, 0, 0, 8);
  const waist = ring("Hips", .114, .21, .175, leather, -.51, 0, 0, 8);
  const coat = scout ? 0xad926b : priest ? 0xe5cc9c : sling ? 0x786557 : king ? 0xaf7050 : worker ? cloth : skin;
  const shoulders = ring("Chest", .145, king?.321:club?.282:woman?.243:.262, worker ? .284 : king?.214:.177, coat, worker ? .91 : king ? .51 : .69, 0, worker ? -.053 : 0, 8);
  const neck = ring("Chest", .247, 0, 0, skin);
  const jaw = ring("Head", -.095, 0, 0, leather, 0, 0, .068);
  const face = ring("Head", .059, king?.103:club?.11:.098, king?.121:.113, skin, 0, 0, .027, 8);
  const crown = ring("Head", .192, king?.104:woman?.096:.114, king?.119:.128, hair, 0, 0, 0, 8);
  const apex = ring("Head", king ? .394 : woman || priest ? .341 : .239, 0, 0, hair);
  for (const tier of [0, 1, 2]) {
    const sides = tier ? 4 : 8;
    if (tier) strip(tier, sides, bottom, skirt, shoulders, neck);
    else strip(tier, sides, bottom, skirt, waist, shoulders, neck);
    if (tier === 2) strip(tier, sides, jaw, crown, apex);
    else strip(tier, sides, jaw, face, crown, apex);
  }
  if(king) {
    // The high-population proxy still needs the long crimson silhouette.
    const a=ring("Chest",.15,0,0,0x8b382d,0,-.29,0)[0]!;
    const b=ring("Chest",.19,0,0,0x813023,0,.17,-.06)[0]!;
    const c=ring("Hips",-.49,0,0,0x7a231a,0,-.55,-.52)[0]!;
    const d=ring("Hips",-.545,0,0,0x772219,0,.15,-.48)[0]!;
    for(const set of sets)set.push(a,b,c,c,b,d,a,c,b,c,d,b);
  }
  const tool = club ? "WarClub" : "ToolPivot";
  const h = scout ? 1.24 : priest ? .97 : worker ? .49 : club ? .79 : sling ? .63 : .74;
  const grip = ring(tool, scout ? -.81 : priest ? -.98 : -.19, .035, .035, leather, 0, 0, 0, 3);
  const shaft = ring(tool, h - .24, .038, .038, 0x946339, 0, 0, 0, 3);
  const head = ring(tool, h - .109, worker || king ? .15 : .096, .095, king || priest ? 0xdcae4d : worker || scout ? 0x98948a : leather, 0, worker ? .068 : 0, 0, 3);
  const tip = ring(tool, h, 0, 0, scout ? 0xbcbeb5 : 0x947453);
  strip(0, 3, grip, shaft, head, tip);
  strip(1, 3, grip, shaft, head, tip);
  strip(2, 3, grip, head, tip);

  proxy.setAttribute("position", new THREE.Float32BufferAttribute(positions.slice(start * 3), 3));
  proxy.setAttribute("normal", new THREE.Float32BufferAttribute(normals.slice(start * 3), 3));
  return sets;
}
