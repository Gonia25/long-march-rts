import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildVatGeometry, bakeSkinnedVat, ANIMAL_CLIP_MAP } from "./bakeSkinned";
import { Age1Clip } from "./clips";
import { poseStart, sampleVatPosition } from "./bake";
import { boarClips, dressFauna, faunaSilhouette } from "./fauna";

describe("Hearth Age wildlife", () => {
  it.each(["deer","boar","wolf"])("keeps the original %s rig and fits its coat into the triangle budget", async species => {
    const source = new Uint8Array(readFileSync("public/assets/age1/units/" + species + ".glb"));
    const { scene, animations } = await new GLTFLoader().parseAsync(source.buffer, "");
    const meshes: THREE.Mesh[] = [];
    scene.traverse(obj => { if (obj instanceof THREE.Mesh) meshes.push(obj); });
    const rigs = meshes.map(mesh => (mesh as THREE.SkinnedMesh).skeleton);
    await dressFauna(scene, meshes, species);
    meshes.forEach((mesh, i) => expect((mesh as THREE.SkinnedMesh).skeleton).toBe(rigs[i]));
    const idle = animations.find(a => a.name.endsWith("Idle"))!;
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(idle).play();
    const close = buildVatGeometry(scene);
    const far = faunaSilhouette(close);
    expect(close.index!.count / 3).toBeLessThanOrEqual(2000);
    expect(close.getAttribute("position").count).toBeLessThan(close.index!.count);
    expect(close.index!.array.every(i=>i<close.getAttribute("position").count)).toBe(true);
    expect(far.index!.array.every(i=>i<far.getAttribute("position").count)).toBe(true);
    expect(close.getAttribute("teamMask").array.every(m => m === 0)).toBe(true);
    expect(far.index!.count / 3).toBeLessThanOrEqual(250);
    expect(far.getAttribute("teamMask").array.every(m => m === 0)).toBe(true);
    const size = close.boundingBox!.getSize(new THREE.Vector3()).length();
    mixer.setTime(idle.duration * .48);
    const pose = buildVatGeometry(scene);
    expect(pose.getAttribute("position").array.every(Number.isFinite)).toBe(true);
    expect(pose.boundingBox!.getSize(new THREE.Vector3()).length()).toBeLessThan(size * 1.5);
    mixer.stopAllAction();
    const takes = species === "boar" ? boarClips(animations) : animations;
    const vat = bakeSkinnedVat(scene, takes, ANIMAL_CLIP_MAP);
    expect(vat.height).toBe(40);
    expect(vat.normalTexture.type).toBe(THREE.UnsignedByteType);
    expect(poseStart(vat, Age1Clip.Death)).toBe(32);
    expect(poseStart(vat, Age1Clip.Gather)).toBe(24);
    for (let frame=0; frame<8; frame++) {
      let buried = 0;
      for (let i=0; i<vat.vertexCount; ++i) {
        if (sampleVatPosition(vat, Age1Clip.Death, frame, i)[1] < -.013) ++buried;
      }
      expect(buried).toBeLessThanOrEqual(vat.vertexCount * .02);
    }
    // Nothing should slide through a frozen pose in the second half.
    for (let frame=4;frame<7;frame++) {
      let step = 0;
      for (let i=0; i<vat.vertexCount; i+=9) {
        const a = new THREE.Vector3(...sampleVatPosition(vat,Age1Clip.Walk,frame,i));
        const b = new THREE.Vector3(...sampleVatPosition(vat,Age1Clip.Walk,frame+1,i));
        step = Math.max(step, a.distanceTo(b));
      }
      expect(step).toBeGreaterThan(size*.01);
    }
    const walk = takes.find(a=>a.name.endsWith("Walk"))!;
    mixer.clipAction(walk).play();
    mixer.setTime((4/7) * walk.duration * .999);
    const actual = buildVatGeometry(scene);
    expect(vat.vertexCount).toBe(actual.getAttribute("position").count);
    for(let i=0; i<vat.vertexCount; i+=19) {
      const rendered = new THREE.Vector3().fromBufferAttribute(actual.getAttribute("position"),i);
      const baked = new THREE.Vector3(...sampleVatPosition(vat,Age1Clip.Walk,4,i));
      // Source rigs vary in size. Quantization error for non-subnormal
      // half-floats is below 2^-10 times the magnitude per component.
      expect(rendered.distanceTo(baked)).toBeLessThan(.000001 + .001 * rendered.length());
    }
    mixer.stopAllAction();
    vat.texture.dispose();
    vat.normalTexture.dispose();
    actual.dispose();
    close.dispose();
    pose.dispose();
    far.dispose();
  });
});
