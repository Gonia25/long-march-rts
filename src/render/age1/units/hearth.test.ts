import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { NodeIO } from "@gltf-transform/core";
import * as THREE from "three";
import { sampleVatPosition } from "./bake";
import { Age1Clip } from "./clips";
import { compileHearth, HEARTH_ASSETS, motionRows } from "./hearth";

describe("Hearth character contract", () => {
  it("maps animation names explicitly, regardless of glTF ordering, and shares duplicate rows", () => {
    const animations = ["attack", "death", "Idle", "walk"].map(name => new THREE.AnimationClip(name, 1, []));
    const { unique, clips, rows } = motionRows(animations);
    expect(unique.size).toBe(4);
    expect(clips[Age1Clip.Idle]).toBe(unique.get(animations[2]!));
    expect(clips[Age1Clip.AttackMelee]).toBe(unique.get(animations[0]!));
    expect(clips[Age1Clip.Walk]).toBe(clips[Age1Clip.Run]);
    expect(clips[Age1Clip.AttackMelee]!.frames % 2).toBe(1);
    expect(rows).toBe(56);
    expect(() => motionRows(animations.slice(0, 2))).toThrow();
  });
  it("reads a half-float position in the second row of a variable length frame", () => {
    const data = new Uint16Array(2 * 8 * 4);
    data.set([1.5, -0.5, 0.125].map(n => THREE.DataUtils.toHalfFloat(n)), 14 * 4);
    const texture = new THREE.DataTexture(data, 2, 8, THREE.RGBAFormat, THREE.HalfFloatType);
    const vat = {
      texture, normalTexture: texture, width: 2, height: 8, vertexCount: 3,
      hearth: { atlas: new THREE.CanvasTexture({} as HTMLCanvasElement), clips: [{start: 2, frames: 2}] },
    };
    expect(sampleVatPosition(vat, Age1Clip.Idle, 1, 2)).toEqual([1.5, -0.5, 0.125]);
  });

  it("bakes a weighted joint rotation and a rigid socket into the same animation", () => {
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) });
    try {
      const target = new THREE.Group();
      const mesh = new THREE.BufferGeometry();
      mesh.setAttribute("position", new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,2,0], 3));
      mesh.setAttribute("normal", new THREE.Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1], 3));
      const body = mesh.clone();
      body.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0,0,0,0, 0,1,0,0, 0,0,0,0], 4));
      body.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1,0,0,0, .25,.75,0,0, 1,0,0,0], 4));
      const material = new THREE.MeshStandardMaterial();
      const skinned = new THREE.SkinnedMesh(body, material);
      const hip = new THREE.Bone(), hand = new THREE.Bone();
      hand.name = "hand";
      skinned.add(hip, hand);
      skinned.bind(new THREE.Skeleton([hip, hand]));
      hand.add(new THREE.Mesh(mesh, material));
      target.add(skinned);
      const idle = new THREE.AnimationClip("idle", 1, [
        new THREE.VectorKeyframeTrack("hand.position", [0,1], [0,0,0, 2,0,0]),
        new THREE.QuaternionKeyframeTrack("hand.quaternion", [0,1], [0,0,0,1, 0,Math.SQRT1_2,0,Math.SQRT1_2]),
      ]);
      const clips = [idle, new THREE.AnimationClip("walk",1,[]), new THREE.AnimationClip("death",1,[])];
      const { vat } = compileHearth(target, clips, 2);
      const finalFrame = vat.hearth!.clips[Age1Clip.Idle]!.frames - 1;
      const [x, y, z] = sampleVatPosition(vat, Age1Clip.Idle, finalFrame, 1);
      expect(x).toBeCloseTo(1.75);
      expect(y).toBeCloseTo(0);
      expect(z).toBeCloseTo(-.75);
      expect(sampleVatPosition(vat, Age1Clip.Idle, finalFrame, 3)[0]).toBeCloseTo(2);
      const normals = vat.normalTexture.image.data as Uint8Array;
      expect(normals[(finalFrame * vat.width + 1) * 4]).toBe(248);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("has a dedicated model for each Hearth role", () => {
    expect(Object.keys(HEARTH_ASSETS)).toEqual(expect.arrayContaining([
      "civilian", "civilian_f", "clubman", "hearth_shaman", "hero_a1", "rock_slinger", "trail_scout",
    ]));
    expect(new Set(Object.values(HEARTH_ASSETS)).size).toBe(Object.keys(HEARTH_ASSETS).length);
  });

  const reader = new NodeIO();
  for (const [id, file] of Object.entries(HEARTH_ASSETS)) {
    it(id + " is self-contained with one compact rig and usable action clips", async () => {
      const buf = readFileSync("public/assets/age1/units/" + file);
      expect(buf.toString("ascii",0,4)).toBe("glTF");
      expect(buf.length).toBeLessThan(1_000_000);
      const glb = JSON.parse(buf.toString("utf8",20,20+buf.readUInt32LE(12)));
      expect(glb.extensionsRequired ?? []).not.toContain("KHR_draco_mesh_compression");
      expect(glb.skins.length).toBeGreaterThan(0);
      const joints = new Set<number>();
      for (const skin of glb.skins) for (const joint of skin.joints) joints.add(joint);
      expect(joints.size).toBe(19);
      const clips = glb.animations.map((a: {name: string}) => a.name);
      const expected = ["idle","walk","run","attack","hit","death"];
      if (id.startsWith("civilian")) expected.push("carry","build","gather","mine","chop");
      if (id === "rock_slinger") expected.push("throw");
      expect(clips).toEqual(expect.arrayContaining(expected));
      let triangles = 0;
      for (const mesh of glb.meshes) for (const part of mesh.primitives) {
        triangles += glb.accessors[part.indices ?? part.attributes.POSITION].count / 3;
      }
      expect(triangles).toBeGreaterThan(1000);
      expect(triangles).toBeLessThanOrEqual(id === "clubman" ? 1760 : 2000);
      const root = (await reader.readBinary(buf)).getRoot();
      let skinnedVertices = 0;
      for (const mesh of root.listMeshes()) for (const part of mesh.listPrimitives()) {
        expect(part.listTargets()).toHaveLength(0);
        const weights = part.getAttribute("WEIGHTS_0"), indices = part.getAttribute("JOINTS_0");
        expect(Boolean(weights)).toBe(Boolean(indices));
        if (!weights || !indices) continue;
        expect(indices.getCount()).toBe(weights.getCount());
        const w: number[] = [], bones: number[] = [];
        for (let i = 0; i < weights.getCount(); i++) {
          weights.getElement(i, w);
          indices.getElement(i, bones);
          if (!w.every(n => n >= 0 && n <= 1) || Math.abs(w.reduce((a,b) => a+b, 0) - 1) > 1e-5 ||
              !bones.every(n => Number.isInteger(n) && n >= 0 && n < joints.size)) {
            throw new Error(`${id} invalid weights or bone index at vertex ${i} in ${mesh.getName()}`);
          }
          ++skinnedVertices;
        }
      }
      expect(skinnedVertices).toBeGreaterThan(0);
      for (const image of glb.images) expect(image.uri).toBeUndefined();
    });
  }
});
