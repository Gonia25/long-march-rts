import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildVatGeometry } from "./bakeSkinned";
import { dressFauna, faunaSilhouette } from "./fauna";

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
    expect(close.getAttribute("position").count / 3).toBeLessThanOrEqual(2000);
    expect(close.getAttribute("teamMask").array.every(m => m === 0)).toBe(true);
    expect(far.index!.count / 3).toBeLessThanOrEqual(250);
    expect(far.getAttribute("teamMask").array.every(m => m === 0)).toBe(true);
    const size = close.boundingBox!.getSize(new THREE.Vector3()).length();
    mixer.setTime(idle.duration * .48);
    const pose = buildVatGeometry(scene);
    expect(pose.getAttribute("position").array.every(Number.isFinite)).toBe(true);
    expect(pose.boundingBox!.getSize(new THREE.Vector3()).length()).toBeLessThan(size * 1.5);
    mixer.stopAllAction();
    close.dispose();
    pose.dispose();
    far.dispose();
  });
});
