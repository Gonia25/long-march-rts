/**
 * Compact Age 1 rigid-bone rigs and clip poses. Bind-pose vertices live in
 * model space; baking applies boneWorldAnim * inverse(boneWorldBind).
 */

import { Age1Clip, AGE1_FRAMES_PER_CLIP } from "./clips";

export const enum Age1Bone {
  Root = 0,
  Pelvis = 1,
  Spine = 2,
  Head = 3,
  ArmL = 4,
  ArmR = 5,
  LegL = 6,
  LegR = 7,
  Weapon = 8,
  Carry = 9,
}

export const AGE1_BONE_COUNT = 10;

export type RigKind = "humanoid" | "cart" | "quadruped";

export interface BoneBind {
  parent: number;
  x: number;
  y: number;
  z: number;
}

export interface LocalPose {
  rx: number;
  ry: number;
  rz: number;
  tx: number;
  ty: number;
  tz: number;
}

const HUMANOID_BIND: readonly BoneBind[] = [
  { parent: -1, x: 0, y: 0, z: 0 },
  { parent: 0, x: 0, y: 0.42, z: 0 },
  { parent: 1, x: 0, y: 0.22, z: 0 },
  { parent: 2, x: 0, y: 0.28, z: 0 },
  { parent: 2, x: -0.2, y: 0.18, z: 0 },
  { parent: 2, x: 0.2, y: 0.18, z: 0 },
  { parent: 1, x: -0.09, y: -0.02, z: 0 },
  { parent: 1, x: 0.09, y: -0.02, z: 0 },
  { parent: 5, x: 0.04, y: -0.28, z: 0.06 },
  { parent: 2, x: 0, y: 0.02, z: 0.16 },
];

const CART_BIND: readonly BoneBind[] = [
  { parent: -1, x: 0, y: 0, z: 0 },
  { parent: 0, x: 0, y: 0.38, z: 0 },
  { parent: 1, x: 0, y: 0.2, z: 0 },
  { parent: 2, x: 0.55, y: 0.1, z: 0 },
  { parent: 0, x: -0.42, y: 0.22, z: 0.42 },
  { parent: 0, x: 0.42, y: 0.22, z: 0.42 },
  { parent: 0, x: -0.42, y: 0.22, z: -0.42 },
  { parent: 0, x: 0.42, y: 0.22, z: -0.42 },
  { parent: 2, x: 0.7, y: 0.15, z: 0 },
  { parent: 1, x: 0, y: 0.1, z: 0 },
];

const QUAD_BIND: readonly BoneBind[] = [
  { parent: -1, x: 0, y: 0, z: 0 },
  { parent: 0, x: 0, y: 0.42, z: 0 },
  { parent: 1, x: 0.12, y: 0.08, z: 0 },
  { parent: 2, x: 0.28, y: 0.1, z: 0 },
  { parent: 1, x: 0.16, y: -0.04, z: 0.12 },
  { parent: 1, x: 0.16, y: -0.04, z: -0.12 },
  { parent: 1, x: -0.18, y: -0.04, z: 0.12 },
  { parent: 1, x: -0.18, y: -0.04, z: -0.12 },
  { parent: 3, x: 0.12, y: 0, z: 0 },
  { parent: 1, x: -0.28, y: 0.08, z: 0 },
];

export function bindForRig(kind: RigKind): readonly BoneBind[] {
  if (kind === "cart") return CART_BIND;
  if (kind === "quadruped") return QUAD_BIND;
  return HUMANOID_BIND;
}

function restPose(): LocalPose[] {
  const poses: LocalPose[] = [];
  for (let i = 0; i < AGE1_BONE_COUNT; i++) {
    poses.push({ rx: 0, ry: 0, rz: 0, tx: 0, ty: 0, tz: 0 });
  }
  return poses;
}

function setRot(poses: LocalPose[], bone: number, rx: number, ry: number, rz: number): void {
  const pose = poses[bone];
  if (pose === undefined) return;
  pose.rx = rx;
  pose.ry = ry;
  pose.rz = rz;
}

function setPos(poses: LocalPose[], bone: number, tx: number, ty: number, tz: number): void {
  const pose = poses[bone];
  if (pose === undefined) return;
  pose.tx = tx;
  pose.ty = ty;
  pose.tz = tz;
}

function wave(frame: number, frames: number, phase = 0): number {
  return Math.sin(((frame / frames) * Math.PI * 2) + phase);
}

export function evaluateClipPose(kind: RigKind, clip: Age1Clip, frame: number): LocalPose[] {
  const poses = restPose();
  const period = kind === "quadruped" ? AGE1_FRAMES_PER_CLIP - 1 : AGE1_FRAMES_PER_CLIP;
  const t = frame / period;
  const s = wave(frame, period);
  const c = wave(frame, period, Math.PI * 0.5);

  if (kind === "cart") {
    const spin = clip === Age1Clip.Walk || clip === Age1Clip.Run || clip === Age1Clip.Carry ? t * Math.PI * 2 : 0;
    setRot(poses, Age1Bone.ArmL, spin, 0, 0);
    setRot(poses, Age1Bone.ArmR, spin, 0, 0);
    setRot(poses, Age1Bone.LegL, spin, 0, 0);
    setRot(poses, Age1Bone.LegR, spin, 0, 0);
    if (clip === Age1Clip.AttackMelee) setRot(poses, Age1Bone.Spine, 0, 0, s * 0.12);
    if (clip === Age1Clip.Death) {
      setRot(poses, Age1Bone.Root, 0, 0, 1.1);
      setPos(poses, Age1Bone.Root, 0, -0.1, 0);
    }
    if (clip === Age1Clip.Hit) setPos(poses, Age1Bone.Root, -0.06, 0, 0);
    return poses;
  }

  if (kind === "quadruped") {
    // The local forward direction is +X. Swing legs in the sagittal
    // plane and lower the muzzle from the withers as well as the poll.
    if (clip === Age1Clip.Idle) {
      setRot(poses, Age1Bone.Head, .035 * s, .16 * s, .07 * c);
      setRot(poses, Age1Bone.Carry, 0, .24 * s, 0);
      // The small auxiliary head joint swivels the ears at the poll.
      const flick = Math.max(0, s) ** 4;
      setRot(poses, Age1Bone.Weapon, .19 * flick, -.263 * flick, 0);
      setPos(poses, Age1Bone.Pelvis, 0, .008 * c, 0);
    } else if (clip === Age1Clip.Walk || clip === Age1Clip.Run || clip === Age1Clip.Carry) {
      const running = clip === Age1Clip.Run;
      const stride = running ? .93 : .56;
      const contact = running ? .4 : .5;
      // Solve each hoof angle for a fixed point on the ground during
      // support. A smooth return arc brings the leg forward for touchdown.
      const bob = Math.abs(s) * .014;
      for (const [bone, sign, x] of [
        [Age1Bone.ArmL,1,.057], [Age1Bone.ArmR,-1,.057],
        [Age1Bone.LegL,-1,-.049], [Age1Bone.LegR,1,-.049],
      ] as const) {
        const q = (t + (sign > 0 ? .75 : .25)) % 1;
        const swing = Math.max(0, (q-contact)/(1-contact));
        const forward = stride * (contact*.5 - q + swing*swing*(3-2*swing));
        const angle = Math.asin((x+forward)/Math.hypot(.334,x)) - Math.atan2(x,.334);
        const arc = .334 * (1 - Math.cos(angle)) + x * Math.sin(angle);
        const lift = Math.sin(Math.PI*swing) ** 2 * (running ? .105 : .066);
        setRot(poses, bone, 0, 0, angle);
        setPos(poses, bone, 0, lift - arc - bob, 0);
      }
      setPos(poses, Age1Bone.Pelvis, 0, bob, 0);
      setRot(poses, Age1Bone.Head, 0, 0, .05 * c);
      setRot(poses, Age1Bone.Weapon, .118 * c, .164 * s, 0);
      setRot(poses, Age1Bone.Carry, 0, .21*s, -.24*Math.abs(s));
    } else if (clip === Age1Clip.Gather || clip === Age1Clip.Chop) {
      const down = .94 - .73 * Math.max(0, c) ** 3;
      setRot(poses, Age1Bone.Spine, 0, .09 * s, -.66 * down);
      setRot(poses, Age1Bone.Head, .05 * s, .15 * s, -.62 * down + .055 * c);
      setRot(poses, Age1Bone.Weapon, -.131*s, .178*Math.sin(t*Math.PI*4), 0);
      setRot(poses, Age1Bone.Carry, 0, .28 * Math.sin(t * Math.PI * 4), 0);
    } else if (clip === Age1Clip.AttackMelee) {
      setRot(poses, Age1Bone.Head, 0, 0, -.3 + s * .5);
      setRot(poses, Age1Bone.Spine, 0, 0, s * .2);
    } else if (clip === Age1Clip.Hit) {
      setRot(poses, Age1Bone.Spine, -.25, 0, .1);
    } else if (clip === Age1Clip.Death) {
      const fall = Math.min(1, t * 1.42);
      const roll = fall * 1.48;
      setRot(poses, Age1Bone.Root, roll, 0, 0);
      setPos(poses, Age1Bone.Root, 0, .235 * fall - .128 * Math.sin(Math.PI * fall), -.46 * Math.sin(roll));
      setRot(poses, Age1Bone.Head, 0, -.23 * fall, -.36 * fall);
      setRot(poses, Age1Bone.ArmL, 0, 0, .56 * fall);
      setRot(poses, Age1Bone.LegL, 0, 0, -.28 * fall);
    }
    return poses;
  }

  if (clip === Age1Clip.Idle) {
    setRot(poses, Age1Bone.Spine, s * 0.04, 0, 0);
    setRot(poses, Age1Bone.Head, 0, s * 0.08, 0);
    setRot(poses, Age1Bone.ArmL, 0.08, 0, 0.12 + s * 0.04);
    setRot(poses, Age1Bone.ArmR, 0.08, 0, -0.12 - s * 0.04);
  } else if (clip === Age1Clip.Walk || clip === Age1Clip.Carry) {
    setRot(poses, Age1Bone.LegL, s * 0.55, 0, 0);
    setRot(poses, Age1Bone.LegR, -s * 0.55, 0, 0);
    setRot(poses, Age1Bone.ArmL, -s * 0.4, 0, 0.1);
    setRot(poses, Age1Bone.ArmR, s * 0.4, 0, -0.1);
    setPos(poses, Age1Bone.Pelvis, 0, Math.abs(s) * 0.035, 0);
    if (clip === Age1Clip.Carry) {
      setRot(poses, Age1Bone.ArmL, -0.9, 0, 0.35);
      setRot(poses, Age1Bone.ArmR, -0.9, 0, -0.35);
      setRot(poses, Age1Bone.Spine, 0.12, 0, 0);
    }
  } else if (clip === Age1Clip.Run) {
    setRot(poses, Age1Bone.LegL, s * 0.85, 0, 0);
    setRot(poses, Age1Bone.LegR, -s * 0.85, 0, 0);
    setRot(poses, Age1Bone.ArmL, -s * 0.7, 0, 0.15);
    setRot(poses, Age1Bone.ArmR, s * 0.7, 0, -0.15);
    setRot(poses, Age1Bone.Spine, 0.18, 0, 0);
    setPos(poses, Age1Bone.Pelvis, 0, Math.abs(s) * 0.05, 0);
  } else if (clip === Age1Clip.Chop) {
    const swing = c;
    setRot(poses, Age1Bone.ArmR, -1.1 + swing * 1.3, 0.2, -0.2);
    setRot(poses, Age1Bone.ArmL, -0.4, 0, 0.3);
    setRot(poses, Age1Bone.Spine, 0.15, swing * 0.2, 0);
    setRot(poses, Age1Bone.Weapon, swing * 0.4, 0, 0);
  } else if (clip === Age1Clip.Gather) {
    setRot(poses, Age1Bone.Spine, 0.45, 0, 0);
    setRot(poses, Age1Bone.ArmL, -0.8 + s * 0.25, 0, 0.2);
    setRot(poses, Age1Bone.ArmR, -0.8 - s * 0.25, 0, -0.2);
    setRot(poses, Age1Bone.Head, 0.25, 0, 0);
  } else if (clip === Age1Clip.Mine) {
    setRot(poses, Age1Bone.ArmR, -0.6 + c * 0.9, 0, -0.15);
    setRot(poses, Age1Bone.ArmL, -0.5, 0, 0.25);
    setRot(poses, Age1Bone.Spine, 0.2, c * 0.15, 0);
  } else if (clip === Age1Clip.Build) {
    setRot(poses, Age1Bone.ArmR, -0.9 + Math.abs(c) * 0.8, 0, -0.1);
    setRot(poses, Age1Bone.ArmL, -0.5, 0, 0.4);
    setRot(poses, Age1Bone.Spine, 0.1, 0, 0);
  } else if (clip === Age1Clip.AttackMelee) {
    setRot(poses, Age1Bone.ArmR, -1.4 + c * 1.6, 0.3, -0.15);
    setRot(poses, Age1Bone.Spine, 0.1, c * 0.35, 0);
    setRot(poses, Age1Bone.Weapon, c * 0.5, 0, 0);
  } else if (clip === Age1Clip.AttackThrow) {
    setRot(poses, Age1Bone.ArmR, -0.2 - Math.max(0, c) * 1.5, 0.4, -0.4);
    setRot(poses, Age1Bone.Spine, 0, -0.25 + c * 0.4, 0);
    setRot(poses, Age1Bone.ArmL, -0.4, 0, 0.5);
  } else if (clip === Age1Clip.Hit) {
    setRot(poses, Age1Bone.Spine, -0.25, 0, 0.12);
    setPos(poses, Age1Bone.Root, -0.05, 0, 0);
  } else if (clip === Age1Clip.Death) {
    const fall = Math.min(1, frame / (AGE1_FRAMES_PER_CLIP - 1));
    setRot(poses, Age1Bone.Root, 0, 0, fall * 1.45);
    setPos(poses, Age1Bone.Root, fall * 0.15, -fall * 0.08, 0);
    setRot(poses, Age1Bone.ArmL, fall * 0.4, 0, 0.6);
    setRot(poses, Age1Bone.ArmR, fall * 0.4, 0, -0.6);
  }
  return poses;
}

function mat4Multiply(a: Float32Array, ao: number, b: Float32Array, bo: number, out: Float32Array, oo: number): void {
  for (let col = 0; col < 4; col++) {
    const b0 = b[bo + col * 4] ?? 0;
    const b1 = b[bo + col * 4 + 1] ?? 0;
    const b2 = b[bo + col * 4 + 2] ?? 0;
    const b3 = b[bo + col * 4 + 3] ?? 0;
    out[oo + col * 4] = (a[ao] ?? 0) * b0 + (a[ao + 4] ?? 0) * b1 + (a[ao + 8] ?? 0) * b2 + (a[ao + 12] ?? 0) * b3;
    out[oo + col * 4 + 1] = (a[ao + 1] ?? 0) * b0 + (a[ao + 5] ?? 0) * b1 + (a[ao + 9] ?? 0) * b2 + (a[ao + 13] ?? 0) * b3;
    out[oo + col * 4 + 2] = (a[ao + 2] ?? 0) * b0 + (a[ao + 6] ?? 0) * b1 + (a[ao + 10] ?? 0) * b2 + (a[ao + 14] ?? 0) * b3;
    out[oo + col * 4 + 3] = (a[ao + 3] ?? 0) * b0 + (a[ao + 7] ?? 0) * b1 + (a[ao + 11] ?? 0) * b2 + (a[ao + 15] ?? 0) * b3;
  }
}

function mat4FromTrs(pose: LocalPose, bind: BoneBind, out: Float32Array, offset: number): void {
  const cx = Math.cos(pose.rx);
  const sx = Math.sin(pose.rx);
  const cy = Math.cos(pose.ry);
  const sy = Math.sin(pose.ry);
  const cz = Math.cos(pose.rz);
  const sz = Math.sin(pose.rz);
  const r00 = cy * cz;
  const r01 = sx * sy * cz - cx * sz;
  const r02 = cx * sy * cz + sx * sz;
  const r10 = cy * sz;
  const r11 = sx * sy * sz + cx * cz;
  const r12 = cx * sy * sz - sx * cz;
  const r20 = -sy;
  const r21 = sx * cy;
  const r22 = cx * cy;
  out[offset] = r00;
  out[offset + 1] = r10;
  out[offset + 2] = r20;
  out[offset + 3] = 0;
  out[offset + 4] = r01;
  out[offset + 5] = r11;
  out[offset + 6] = r21;
  out[offset + 7] = 0;
  out[offset + 8] = r02;
  out[offset + 9] = r12;
  out[offset + 10] = r22;
  out[offset + 11] = 0;
  out[offset + 12] = bind.x + pose.tx;
  out[offset + 13] = bind.y + pose.ty;
  out[offset + 14] = bind.z + pose.tz;
  out[offset + 15] = 1;
}

function invertRigid(m: Float32Array, offset: number, out: Float32Array, oo: number): void {
  const r00 = m[offset] ?? 1;
  const r10 = m[offset + 1] ?? 0;
  const r20 = m[offset + 2] ?? 0;
  const r01 = m[offset + 4] ?? 0;
  const r11 = m[offset + 5] ?? 1;
  const r21 = m[offset + 6] ?? 0;
  const r02 = m[offset + 8] ?? 0;
  const r12 = m[offset + 9] ?? 0;
  const r22 = m[offset + 10] ?? 1;
  const tx = m[offset + 12] ?? 0;
  const ty = m[offset + 13] ?? 0;
  const tz = m[offset + 14] ?? 0;
  out[oo] = r00;
  out[oo + 1] = r01;
  out[oo + 2] = r02;
  out[oo + 3] = 0;
  out[oo + 4] = r10;
  out[oo + 5] = r11;
  out[oo + 6] = r12;
  out[oo + 7] = 0;
  out[oo + 8] = r20;
  out[oo + 9] = r21;
  out[oo + 10] = r22;
  out[oo + 11] = 0;
  out[oo + 12] = -(r00 * tx + r10 * ty + r20 * tz);
  out[oo + 13] = -(r01 * tx + r11 * ty + r21 * tz);
  out[oo + 14] = -(r02 * tx + r12 * ty + r22 * tz);
  out[oo + 15] = 1;
}

export function computeBindWorld(kind: RigKind): Float32Array {
  const bind = bindForRig(kind);
  const world = new Float32Array(AGE1_BONE_COUNT * 16);
  const local = new Float32Array(16);
  const rest = restPose();
  for (let i = 0; i < AGE1_BONE_COUNT; i++) {
    const bone = bind[i];
    const pose = rest[i];
    if (bone === undefined || pose === undefined) continue;
    mat4FromTrs(pose, bone, local, 0);
    if (bone.parent < 0) {
      world.set(local, i * 16);
    } else {
      mat4Multiply(world, bone.parent * 16, local, 0, world, i * 16);
    }
  }
  return world;
}

export function computeSkinMatrices(kind: RigKind, clip: Age1Clip, frame: number, bindWorld: Float32Array): Float32Array {
  const bind = bindForRig(kind);
  const poses = evaluateClipPose(kind, clip, frame);
  const world = new Float32Array(AGE1_BONE_COUNT * 16);
  const local = new Float32Array(16);
  const inv = new Float32Array(16);
  const skin = new Float32Array(AGE1_BONE_COUNT * 16);
  for (let i = 0; i < AGE1_BONE_COUNT; i++) {
    const bone = bind[i];
    const pose = poses[i];
    if (bone === undefined || pose === undefined) continue;
    mat4FromTrs(pose, bone, local, 0);
    if (bone.parent < 0) world.set(local, i * 16);
    else mat4Multiply(world, bone.parent * 16, local, 0, world, i * 16);
    invertRigid(bindWorld, i * 16, inv, 0);
    mat4Multiply(world, i * 16, inv, 0, skin, i * 16);
  }
  return skin;
}

export function transformPoint(m: Float32Array, offset: number, x: number, y: number, z: number): [number, number, number] {
  return [
    (m[offset] ?? 0) * x + (m[offset + 4] ?? 0) * y + (m[offset + 8] ?? 0) * z + (m[offset + 12] ?? 0),
    (m[offset + 1] ?? 0) * x + (m[offset + 5] ?? 0) * y + (m[offset + 9] ?? 0) * z + (m[offset + 13] ?? 0),
    (m[offset + 2] ?? 0) * x + (m[offset + 6] ?? 0) * y + (m[offset + 10] ?? 0) * z + (m[offset + 14] ?? 0),
  ];
}

export function transformDir(m: Float32Array, offset: number, x: number, y: number, z: number): [number, number, number] {
  const nx = (m[offset] ?? 0) * x + (m[offset + 4] ?? 0) * y + (m[offset + 8] ?? 0) * z;
  const ny = (m[offset + 1] ?? 0) * x + (m[offset + 5] ?? 0) * y + (m[offset + 9] ?? 0) * z;
  const nz = (m[offset + 2] ?? 0) * x + (m[offset + 6] ?? 0) * y + (m[offset + 10] ?? 0) * z;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}
