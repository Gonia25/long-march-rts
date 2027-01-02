/** Compile a character into a single instanced draw. Adjacent triangles can
 * share animation samples even when their texture coordinates differ. */
import * as THREE from "three";
import { Age1Clip, AGE1_CLIP_COUNT } from "./clips";
import { poseSampler, type Sample } from "./skin";
import { courtBindings, courtPalette } from "./court";
import { workPanel } from "./workwear";
import { appendFormation } from "./formation";
import { drawPins, fastenPin } from "./costume";
import { watchfulGuard } from "./bearing";
import {signatureDeathClip} from "./signatureDeathClip";
import {primalSignatureClips} from "./primalSignatures";
import { GripTrack } from "./grip";
import { readCuts, type Cuts } from "./distancePaint";
import { drawWeave } from "./loom";
import { drawHeirlooms } from "./heirlooms";
import { bakeTrim, trimWeights } from "./hearthTrim";
import { drawCartHide, drawRamBrow, drawAxle } from "./ramFinish";
import { dataTexture, normalByte as byte, sampleVatPosition, type BakedVat } from "./bake";

interface MotionRange {
  start: number;
  frames: number;
  /** Distance of a complete gait after fitting the rig to its game height. */
  stride?: number;
}

export interface HearthFrames {
  atlas: THREE.CanvasTexture;
  court?: THREE.DataTexture;
  grip?: GripTrack;
  sourceGrip?:Float32Array;
  alternateStrike?: number;
  alternateGuard?: number;
  confirmedDeath?: number;
  clips: readonly MotionRange[];
}

export const HEARTH_ASSETS: Readonly<Record<string, string>> = {
  clubman: "hearth_clubman.glb", civilian: "hearth_civilian.glb",
  civilian_f: "hearth_civilian_f.glb", rock_slinger: "hearth_slinger.glb",
  trail_scout: "hearth_scout.glb", hearth_shaman: "hearth_shaman.glb", hero_a1: "hearth_scorpion.glb",
};

const candidates: Record<Age1Clip, string[]> = {
  [Age1Clip.Idle]: ["idle"], [Age1Clip.Walk]: ["walk"], [Age1Clip.Run]: ["run", "walk"],
  [Age1Clip.Chop]: ["chop", "gather", "attack"], [Age1Clip.Gather]: ["gather", "chop"],
  [Age1Clip.Carry]: ["carry", "walk"], [Age1Clip.Mine]: ["mine", "chop", "gather"],
  [Age1Clip.Build]: ["build", "chop", "gather"], [Age1Clip.AttackMelee]: ["attack", "chop"],
  [Age1Clip.AttackThrow]: ["throw", "attack"], [Age1Clip.Hit]: ["hit", "idle"],
  [Age1Clip.Death]: ["death"],
  [Age1Clip.Water]: ["water", "gather"],
  [Age1Clip.Hunt]: ["hunt", "chop", "gather"],
  [Age1Clip.Heal]: ["heal", "idle"],
  [Age1Clip.CarryIdle]: ["carry_idle", "carry", "idle"],
};

export function motionRows(animations: readonly THREE.AnimationClip[]) {
  const sources = new Map(animations.map(a => [a.name.toLowerCase(), a]));
  const idle = sources.get("idle");
  if (!idle || !sources.has("walk") || !sources.has("death")) throw new Error("Missing required Hearth animation");
  const unique = new Map<THREE.AnimationClip, MotionRange>();
  let rows = 0;
  const clips = Array.from({ length: AGE1_CLIP_COUNT }, (_, i) => {
    const source = candidates[i as Age1Clip].map(k => sources.get(k)).find(Boolean) ?? idle;
    const existing = unique.get(source);
    if (existing) return existing;
    const frames = /attack|throw|death|hunt|water|heal|mine|build/i.test(source.name) ? 17
      : source === idle ? (source.duration > 3 ? 17 : 9) : 13;
    const range = { start: rows, frames };
    rows += frames;
    unique.set(source, range);
    return range;
  });
  return { unique, clips, rows };
}

type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Rect = { x: number; y: number; span: number };
const SIZE = 1024;
function makeAtlas(parts: Surface[], role?:string) {
  const canvas = document.createElement("canvas");
  const fitted = parts.some(p=>p.name==="Fitted");
  const royal = role==="hero_a1" && parts.some(p=>p.material.name==="RoyalLoom");
  canvas.width = canvas.height = fitted && !royal ? SIZE/2 : SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D atlas context unavailable");
  // Pack straight into the display sheet. The glyph and textile strip
  // is drawn once for the whole cast. No full-size temporary per role.
  if (fitted && !royal) {
    ctx.scale(.5,.5);
    ctx.imageSmoothingQuality="high";
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const maps = new Map<THREE.Texture, Rect>();
  const images = [...new Set(parts.map(p => p.material.map).filter((t): t is THREE.Texture => !!t))]
    .sort((a, b) => (b.image as ImageBitmap).width - (a.image as ImageBitmap).width);
  if (images.length > 8) throw new Error("Hearth atlas capacity exceeded");
  const side = Math.min(244, Math.floor(892 / Math.max(1, images.length - 1)) - 4);
  images.forEach((tex, i) => {
    const x = royal ? 0 : i === 0 ? 2 : 776;
    const y = royal ? 0 : i === 0 ? 2 : 2 + (i - 1) * (side + 4);
    const span = royal ? SIZE : i === 0 ? (images.length === 1 && !fitted ? 940 : 768) : side;
    ctx.drawImage(tex.image as CanvasImageSource, x, y, span, span);
    maps.set(tex, {x, y, span});
  });
  if (parts.some(p => p.name === "RamMantle")) {
    drawCartHide(ctx,2,2,940);
    drawRamBrow(ctx,2,2,940);
    drawAxle(ctx,2,2,940);
  }
  if(fitted && !royal) {
    drawWeave(ctx);
    if(role && images.length<=2)drawHeirlooms(ctx,role);
  } else drawPins(ctx);
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.flipY = false;
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 2;
  const white = royal ? { x: 1017, y: 929, span: 0 } : { x: 1005, y: 929, span: 0 };
  return { atlas, maps, white };
}

function sampleKey(g: THREE.BufferGeometry, i: number): string {
  let key = "";
  for (const kind of ["position", "normal", "skinIndex", "skinWeight"]) {
    const a = g.getAttribute(kind);
    if (!a) continue;
    for (let k = 0; k < a.itemSize; k++) key += a.getComponent(i, k) + ",";
  }
  return key;
}

function assemble(parts: Surface[], maps: Map<THREE.Texture, Rect>, white: Rect, root: THREE.Object3D, role?: string) {
  const positions: number[] = [], normals: number[] = [], paint: number[] = [];
  const uvs: number[] = [], teams: number[] = [], indices: number[] = [], ids: number[] = [];
  const samples: Sample[] = [];
  const surfaces: number[] = [];
  const panels: number[]|undefined = role?.startsWith("civilian") ? [] : undefined;
  const variants = new Map<number,number>();
  for (const part of parts) {
    const g = part.geometry, mat = part.material;
    const p = g.getAttribute("position"), n = g.getAttribute("normal");
    const uv = g.getAttribute("uv"), colors = g.getAttribute("color");
    const surface = g.getAttribute("_surface");
    const pigment = g.getAttribute("_dye");
    const profile = g.getAttribute("_profile");
    // Only the points that actually move need a second column in the bake.
    // These rigid profiles share the same world transform on the head bone.
    const alternate = profile ? new THREE.BufferGeometry().setIndex(g.index).setAttribute("position",profile) : undefined;
    alternate?.computeVertexNormals();
    const sculpted = part.name === "Fitted" || part.name === "Portrait";
    const tool = part.name === "Tool", weapon = part.name === "Weapon" && mat.name!=="RoyalLoom";
    const club = part.name === "WarClub_Hardwood", flint = part.name === "WarClub_Flint" || mat.name === "ram_flint";
    const dyed = mat.name==="ram_braid" || part.name.endsWith("_TeamDye") || (!mat.map && /^team[_ -]?colou?r/i.test(mat.name));
    const rect = mat.map ? maps.get(mat.map)! : white;
    const start = ids.length;
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = sculpted ? undefined : sampleKey(g, i);
      let id = key === undefined ? undefined : seen.get(key);
      if (id === undefined) {
        id = samples.length;
        samples.push({part, index: i});
        if (key !== undefined) seen.set(key,id);
      }
      if (alternate && profile && (p.getX(i)!==profile.getX(i) || p.getY(i)!==profile.getY(i) || p.getZ(i)!==profile.getZ(i))) {
        variants.set(id,samples.length);
        samples.push({part:{geometry:alternate,matrixWorld:part.matrixWorld},index:i});
      }
      ids.push(id);
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n?.getX(i) ?? 0, n?.getY(i) ?? 1, n?.getZ(i) ?? 0);
      const u = THREE.MathUtils.clamp(uv?.getX(i) ?? 0, 0, 1);
      const v = THREE.MathUtils.clamp(uv?.getY(i) ?? 0, 0, 1);
      const y = p.getY(i);
      const r = mat.color.r * (colors?.getX(i) ?? 1);
      const green = mat.color.g * (colors?.getY(i) ?? 1);
      const b = mat.color.b * (colors?.getZ(i) ?? 1);
      const clasp = part.name === "Clasp", crest = part.name === "RamMantle" && n && n.getY(i) > .95;
      if (clasp || crest) uvs.push((2 + 60 * u) / SIZE, (958 + 60 * (1 - v)) / SIZE);
      else if ((mat.name==="ram_skin" && uv) || part.name === "Fitted" || (part.name === "Portrait" && uv && role !== "hero_a1") || part.name === "ClubMark" || part.name === "CreelContents") uvs.push(u,v);
      else uvs.push((rect.x + rect.span * u) / SIZE, (rect.y + rect.span * v) / SIZE);
      let tint = clasp || crest ? 2 : dyed ? 1 : pigment?.getX(i) ?? 0;
      let light = 1;
      const skin = surface?.getY(i) ?? 0;
      if (flint || (tool && green>r*.84 && y>.24) || (weapon && y>1.02)) {
        tint = -2; // Polished tool edge, ineligible for team dye.
        light = flint && mat.name !== "ram_flint" ? .85 : 1.21;
      } else if (club || weapon || tool || part.name === "Creel") {
        light = 1.21;
      }
      paint.push(r*light, green*light, b*light);
      if (mat.name === "ram_skin") surfaces.push(.94,1,0,0);
      else if (mat.name === "ram_canopy") surfaces.push(.956,0,0,0);
      else if (mat.name === "ram_hair") surfaces.push(.92,0,.5,0);
      else if (mat.name === "ram_hide") surfaces.push(.88,0,0,.64);
      else surfaces.push(surface?.getX(i) ?? 1, skin, surface?.getZ(i) ?? 0, surface?.getW(i) ?? 0);
      teams.push(tint);
      panels?.push(workPanel(part,i,y,skin,surface?.getZ(i)??0,r,tint));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) indices.push(start + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) indices.push(start + i);
  }
  const formation = role ? appendFormation(root, role, { samples, positions, normals, paint, teams, ids, uvs }, white.x / SIZE, white.y / SIZE, panels) : undefined;
  while (surfaces.length < ids.length * 4) surfaces.push(.89, 0, 0, .35);
  const geo = new THREE.BufferGeometry();
  if(panels) geo.setAttribute("workPanel",new THREE.Uint8BufferAttribute(panels,1));
  geo.setAttribute("surface", new THREE.Uint8BufferAttribute(surfaces.map(v => Math.round(v * 255)), 4, true));
  geo.setIndex(indices);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Uint16BufferAttribute(uvs.map(v=>Math.round(v*65535)), 2, true));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
  geo.setAttribute("teamMask", new THREE.Float32BufferAttribute(teams, 1));
  // Two 16-bit addresses occupy the original float's four bytes. Both
  // versions have the same paint, triangles, animation times and draw.
  const lookup = new Uint16Array(ids.length*2);
  for (let i=0; i<ids.length; ++i) {
    const id=ids[i]!;
    lookup[2*i]=id;
    lookup[2*i+1]=variants.get(id) ?? id;
  }
  geo.setAttribute("vertexIndex", new THREE.Uint16BufferAttribute(lookup, 2));
  const royal = role==="hero_a1" && parts.some(p=>p.material.name==="RoyalLoom");
  if(royal)return {geo,samples:courtBindings(geo,ids,samples),formation,trimmings:[]};
  return {geo,samples,formation,trimmings:trimWeights(samples,variants,role)};
}

// A second, oblique strike for each authored combat rig. Turn the ribcage
// before the weapon, with the head holding the target. The scout's hands
// stay together on the shaft because the twist is above both arm chains.
// Rest, contact and the sling release interpolate from unmodified keys.
export function secondStrike(source: THREE.AnimationClip, role: string): THREE.AnimationClip {
  const copy = source.clone();
  const club = role === "clubman", spear = role === "trail_scout", sling = role === "rock_slinger";
  const contact = sling ? 9 / 16 : .5;
  const rotation = new THREE.Quaternion(), extra = new THREE.Quaternion();
  const euler = new THREE.Euler();
  for (const track of copy.tracks) {
    const bone = track.name.split(".")[0];
    if (!track.name.endsWith(".quaternion")) continue;
    for (let i = 0; i < track.times.length; ++i) {
      const phase = i / (track.times.length - 1);
      if (!i || i === track.times.length - 1 || Math.abs(phase - contact) < .04) continue;
      const lift = phase < contact;
      const u = lift ? phase / contact : (phase - contact) / (1 - contact);
      const arc = Math.sin(Math.PI * u);
      const turn = (lift ? -1 : .73) * arc * (spear ? .18 : sling ? .28 : .40);
      if (bone === "Chest") euler.set((spear ? -.16 : .09) * arc, turn, turn * .49);
      else if (bone === "Head") euler.set(0, -.74 * turn, -.42 * turn);
      else if (bone === "UpperArmR" && !spear) euler.set(.12 * arc, turn * .55, (club ? .33 : .18) * arc);
      else if (bone === "UpperArmL" && !spear) euler.set(-.19 * arc, .085 * arc, -.13 * arc);
      else continue;
      rotation.fromArray(track.values, 4 * i).premultiply(extra.setFromEuler(euler)).toArray(track.values, 4 * i);
    }
  }
  return copy;
}

const half = THREE.DataUtils.toHalfFloat;
export function compileHearth(root: THREE.Object3D, animations: THREE.AnimationClip[], targetHeight: number, role?: string, deathRole=role) {
  if (role) fastenPin(root, role);
  animations=primalSignatureClips(animations,role);
  const parts: Surface[] = [];
  root.traverse(obj => { if (obj instanceof THREE.Mesh && obj.visible) parts.push(obj as Surface); });
  if (!parts.length) throw new Error("Empty Hearth character");
  const { unique, clips, rows: baseRows } = motionRows(animations);
  let rows = baseRows;
  if (role === "clubman" || role === "hero_a1" || role === "trail_scout" || role === "rock_slinger") {
    const swing = animations.find(a => a.name === (role === "rock_slinger" ? "throw" : "attack"));
    if (swing) {
      const frames = unique.get(swing)!.frames;
      unique.set(secondStrike(swing, role), { start: rows, frames });
      rows += frames;
    }
  }
  const hasSecondStrike = rows > baseRows;
  const idle = animations.find(clip => clip.name === "idle");
  let alternateGuard: number | undefined;
  if (idle && (role === "clubman" || role === "trail_scout" || role === "rock_slinger")) {
    alternateGuard = rows;
    const frames = unique.get(idle)!.frames;
    unique.set(watchfulGuard(idle,role),{start:rows,frames});
    rows += frames;
  }
  let confirmedDeath:number|undefined;
  const originalDeath=animations.find(a=>a.name==="death");
  const signature=originalDeath&&deathRole?signatureDeathClip(originalDeath,deathRole):undefined;
  if(signature&&originalDeath){confirmedDeath=rows;const frames=unique.get(originalDeath)!.frames;unique.set(signature,{start:rows,frames});rows+=frames;}
  const { atlas, maps, white } = makeAtlas(parts,role);
  const { geo, samples, formation, trimmings } = assemble(parts, maps, white, root, role);
  const layers = Math.ceil(samples.length / 4096);
  const width = Math.ceil(samples.length / layers), height = rows * layers;
  const pos = new Uint16Array(width * height * 4);
  // The fitted cast has an unused fourth half in each XYZ sample.
  // Store the third normal channel here so the matching texture needs
  // just two bytes per texel. A linear encoding preserves the hardware
  // interpolation of all six components without reconstructing a sign.
  const packed = !!role && role!=="hero_a1";
  const normals = new Uint8Array(packed ? pos.length/2 : pos.length);
  const heights = new Float32Array(samples.length);
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  const sampler = poseSampler(samples);
  const left = root.getObjectByName("HandL"), right = root.getObjectByName("HandR");
  const tool = root.getObjectByName("ToolPivot");
  // This authored club rig names its actual hand-attached socket WarClub.
  const sourceSocket=role==="clubman"?root.getObjectByName("WarClub"):undefined;
  const sourceGrip=sourceSocket?new Float32Array(rows*3):undefined;
  const gripPoint=new THREE.Vector3();
  const king = geo.hasAttribute("regalia") ? root.getObjectByName("Fitted") : undefined;
  const court = king instanceof THREE.SkinnedMesh && tool
    ? courtPalette(king,root.getObjectByName("Head")!,tool,rows) : undefined;
  const grip = left && right && tool && animations.some(clip => clip.name === "carry")
    ? new GripTrack(rows) : undefined;
  // All seven fitted bodies use the same metre-scale bind skeleton.
  // An antler, braid or crown must not shrink the character's stride.
  root.updateMatrixWorld(true);
  const bounds = role ? undefined : new THREE.Box3().setFromObject(root, true);
  const scale = targetHeight / (bounds ? Math.max(.01, bounds.max.y - bounds.min.y) : 1.82);
  const mixer = new THREE.AnimationMixer(root);
  for (const [source, range] of unique) {
    const stride = source.userData.stride;
    if (typeof stride === "number" && stride > 0) range.stride = stride * scale;
    mixer.stopAllAction();
    const action = mixer.clipAction(source);
    action.clampWhenFinished = true;
    action.reset().setLoop(THREE.LoopOnce, 1).play();
    const first = Math.max(0, Math.min(...source.tracks.map(track => track.times[0] ?? 0)));
    for (let frame = 0; frame < range.frames; frame++) {
      mixer.setTime(first + (source.duration - first) * frame / (range.frames - 1));
      root.updateMatrixWorld(true);
      const base = (range.start + frame) * width * layers * 4;
      sampler.update();
      let minY = Infinity;
      for (let v = 0; v < samples.length; v++) {
        const onRig = sampler.read(v, point, normal);
        point.multiplyScalar(scale);
        if (onRig) minY = Math.min(minY, point.y);
        const k = base + v * 4;
        heights[v] = point.y;
        pos[k] = half(point.x); pos[k + 2] = half(point.z);
        if(packed) {
          normals[k/2]=byte(normal.x); normals[k/2+1]=byte(normal.y);
          pos[k+3]=half(THREE.MathUtils.clamp(.5+.5*normal.z,0,1));
        } else {
          pos[k+3]=0x3c00;
          normals[k] = byte(normal.x); normals[k + 1] = byte(normal.y); normals[k + 2] = byte(normal.z); normals[k + 3] = 255;
        }
      }
      bakeTrim(trimmings,source===signature?"death":source.name,frame/(range.frames-1),scale,pos,heights,base);
      // A runner can have both feet off the ground in the flight phase.
      if (range.stride && source.name === "run" && minY > 0) minY = Math.max(0, minY - .093);
      grip?.bake(range.start + frame, left!, right!, tool!, scale, Number.isFinite(minY) ? minY : 0);
      // Plant the lower foot throughout the stride. Rigid tool tips must not
      // raise the actor during a strike. The grounded death clip is authored.
      const ground = Number.isFinite(minY) ? source===signature ? minY*THREE.MathUtils.smoothstep(frame/(range.frames-1),.16,.65) : !/death/i.test(source.name) ? minY : 0 : 0;
      if(sourceGrip&&sourceSocket){gripPoint.setFromMatrixPosition(sourceSocket.matrixWorld).multiplyScalar(scale);gripPoint.y-=ground;gripPoint.toArray(sourceGrip,(range.start+frame)*3);}
      court?.bake(range.start+frame,scale,ground);
      for (let v = 0; v < samples.length; v++) pos[base + v * 4 + 1] = half(heights[v]! - ground);
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
  const vat: BakedVat = {
    texture: dataTexture(pos, width, height, THREE.HalfFloatType),
    normalTexture: dataTexture(normals, width, height, THREE.UnsignedByteType, packed ? THREE.RGFormat : THREE.RGBAFormat),
    width, height, vertexCount: samples.length, hearth: { atlas, clips },
  };
  if (court) vat.hearth!.court=court.texture;
  if (hasSecondStrike) vat.hearth!.alternateStrike = baseRows;
  if (alternateGuard!==undefined) vat.hearth!.alternateGuard=alternateGuard;
  if (confirmedDeath!==undefined) vat.hearth!.confirmedDeath=confirmedDeath;
  if (grip) vat.hearth!.grip = grip;
  if(sourceGrip)vat.hearth!.sourceGrip=sourceGrip;
  return { geo, vat, formation, cuts:role ? readCuts(parts) : undefined };
}

/** Indexed folds share continuous UVs across all viewing distances.
 * Keep the same paint, animation and lookup arrays. Only the triangle
 * list changes. No GPU readback or second atlas is needed. */
export async function makeDistanceMeshes(geo: THREE.BufferGeometry, vat: BakedVat, formation?: number[][], cuts?: Cuts) {
  function tier(indices: number[] | THREE.BufferAttribute) {
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name,attr);
    return g.setIndex(indices);
  }
  if (cuts && formation) {
    return {
      field: new THREE.Uint16BufferAttribute(cuts[0],1),
      combat:tier(cuts[1]), strategic:tier(cuts[2]), formations:formation.map(tier),
    };
  }
  // The procedural ram has no GLB. Reduce its assembled pose, retaining
  // its crest. This is also a fallback for a rig without authored lists.
  const { MeshoptSimplifier } = await import("meshoptimizer/simplifier");
  await MeshoptSimplifier.ready;
  const lookup = geo.getAttribute("vertexIndex"), uv = geo.getAttribute("uv");
  const paint = geo.getAttribute("color"), mask = geo.getAttribute("teamMask");
  const locked = new Uint8Array(lookup.count);
  const attributes = new Float32Array(lookup.count*6);
  const elements = new Uint32Array(geo.index!.array);
  const points = new Float32Array(lookup.count * 3);
  for (let i = 0; i < lookup.count; i++) {
    // The local coordinates of a staff are relative to its handle, and a
    // wheel's coordinates to its axle. Reduce the assembled, posed outline
    // instead of collapsing their points into the center of the rig.
    if (mask.getX(i)>1.5) locked[i]=1;
    attributes.set([paint.getX(i),paint.getY(i),paint.getZ(i),mask.getX(i),uv.getX(i),uv.getY(i)],i*6);
    points.set(sampleVatPosition(vat, Age1Clip.Idle, 0, lookup.getX(i)), i*3);
  }
  function reduce(triangles: number) {
    const [indices] = MeshoptSimplifier.simplifyWithAttributes(
      elements, points, 3, attributes, 6, [.052,.065,.082,.106,.18,.18], locked,
      triangles*3, triangles >= 420 ? .115 : .34, ["Permissive","RegularizeLight"],
    );
    if (indices.length < 60) throw new Error("Empty strategic geometry");
    return new THREE.BufferAttribute(new Uint16Array(indices),1);
  }
  return {
    strategic:tier(reduce(formation ? 364 : 420)),
    combat:tier(reduce(formation ? 590 : 820)),
    ...(formation ? {field: reduce(798)} : {}),
    formations:formation?.map(tier) ?? [tier(reduce(192)), tier(reduce(104)), tier(reduce(58))],
  };
}
