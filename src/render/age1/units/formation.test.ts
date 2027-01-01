import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { appendFormation } from "./formation";
import { GroundContacts } from "./contact";
import { writeInstanceTeamColors } from "../../shaders";
import { INITIAL_INSTANCES, instanceAnim, instanceData, instanceGeometry, reserveInstance } from "./instanceBuffers";
import { LOADS, LoadMesh } from "./loads";
import { formationTier } from "./layer";
import type { Sample } from "./skin";

describe("Large Hearth armies", () => {
  it("shares static vertex data but keeps independent upload handles", () => {
    const src = new THREE.BoxGeometry();
    const a = instanceGeometry(src), b = instanceGeometry(src);
    for (const [name, attr] of Object.entries(src.attributes)) {
      expect(a.getAttribute(name)).not.toBe(b.getAttribute(name));
      expect(a.getAttribute(name).array).toBe(attr.array);
      expect(b.getAttribute(name).array).toBe(attr.array);
    }
    expect(a.index).not.toBe(b.index);
    expect(b.index?.array).toBe(src.index?.array);
    a.dispose(); b.dispose(); src.dispose();
  });

  it("preserves the grip transform across close and twelve-triangle load meshes", () => {
    for (const kind of [...LOADS,"emptyPail","meat"] as const) {
      const mesh = new LoadMesh(kind);
      try {
        const close = mesh.geometry;
        const expected = new THREE.Matrix4().makeTranslation(3,.67,4);
        mesh.setMatrixAt(0, expected);
        mesh.count = 1;
        mesh.show(true);
        expect(mesh.geometry.getAttribute("position").count).toBe(36);
        expect(mesh.visible).toBe(true);
        const actual = new THREE.Matrix4();
        mesh.getMatrixAt(0,actual);
        expect(actual.elements[13]).toBeCloseTo(expected.elements[13]!);
        mesh.show(false);
        expect(mesh.geometry).toBe(close);
        expect((close.index?.count ?? close.getAttribute("position").count) / 3).toBeLessThan(160);
      } finally { mesh.release(); }
    }
  });

  it("retains queued owner writes while skipping stable cohort colours",()=>{
    const team=instanceData(3,8);
    writeInstanceTeamColors(team,[0,1,2],true);
    expect(team.updateRanges).toEqual([{start:0,count:9}]);
    const initial=team.version;
    writeInstanceTeamColors(team,[0,1,2],true);
    expect(team.version).toBe(initial);
    writeInstanceTeamColors(team,[2],true);
    expect(team.updateRanges).toEqual([{start:0,count:9}]);
    expect(team.version).toBe(initial+1);
    team.clearUpdateRanges();
    writeInstanceTeamColors(team,[2,3,2],true);
    expect(team.updateRanges).toEqual([{start:0,count:6}]);
    const badge=instanceData(4,8);
    writeInstanceTeamColors(badge,[0],true);
    badge.setW(0,7);
    writeInstanceTeamColors(badge,[0],true);
    expect(badge.getW(0)).toBe(7);
    expect(badge.version).toBe(2);
  });

  it("shares the body direction and keeps team tint until a ground slot changes",()=>{
    const g=new GroundContacts(256);
    try {
      const {mesh}=g;
      const draw=(flip:boolean)=>{
        mesh.count=0;
        for(let i=0;i<144;i++)g.addAligned(i,4,flip?1:0,.8,.6,i*.001,false,false,false);
        g.flush();
      };
      draw(false);
      const tint=mesh.geometry.getAttribute("instanceTeamColor") as THREE.InstancedBufferAttribute;
      const initial=tint.version;
      draw(false);
      expect(tint.version).toBe(initial);
      draw(true);
      expect(tint.version).toBeGreaterThan(initial);
      const pose=mesh.geometry.getAttribute("instanceShadowPose");
      expect(pose.getX(100)).toBeCloseTo(.8);
      expect(pose.getY(100)).toBeCloseTo(.6);
      // Matrix rows allocated after growth are valid for bounds/sorting too.
      const m=mesh.instanceMatrix.array;
      for(let i=0;i<144;i++)for(const d of [0,5,10,15])expect(m[16*i+d]).toBe(1);
    }finally{g.dispose();}
  });

  it("clears owner tint once when a shadow replaces a unit, then reuses the buffer",()=>{
    const ground=new GroundContacts(4);
    try {
      const {mesh}=ground;
      ground.add(1,2,1);
      ground.add(2,2,0);
      ground.flush();
      const tint=mesh.geometry.getAttribute("instanceTeamColor") as THREE.InstancedBufferAttribute;
      const before=tint.version;
      for(let i=0;i<3;i++){
        mesh.count=0;
        ground.addOutcrop(1,2);
        ground.addFallen(2,2,0,.7,.5-i*.1,false);
        ground.flush();
        expect([...tint.array.slice(0,6)]).toEqual([0,0,0,0,0,0]);
        expect(tint.version).toBe(before+1);
      }
    } finally {ground.dispose();}
  });

  it("keeps live feet, falling silhouettes and outcrops in one growing ground pass", () => {
    const ground = new GroundContacts(85);
    try {
      const { mesh } = ground;
      expect(mesh.instanceMatrix.count).toBe(INITIAL_INSTANCES);
      ground.add(7, 9, 0, Math.PI / 2, .14);
      ground.addFallen(5, 6, 0, .85, .4, false);
      ground.addFallen(4, 3, 0, 1, 1, true);
      ground.add(6, 7, 7, 1, .6, false, true);
      for (let i = 0; i < 100; i++) ground.addOutcrop(i, i);
      ground.flush();
      expect(mesh.count).toBe(85);
      const pose = mesh.geometry.getAttribute("instanceShadowPose");
      expect(pose.getY(0)).toBeCloseTo(1);
      expect(pose.getZ(0)).toBeCloseTo(.14);
      expect(pose.getX(1)).toBeCloseTo(.559);
      expect(pose.getZ(1)).toBeCloseTo(.4);
      expect([1, 2, 3, 84].map(i => pose.getW(i))).toEqual([-3, -4, -1, -2]);
      const origin = mesh.geometry.getAttribute("instanceOrigin") as THREE.InstancedBufferAttribute;
      expect(origin.updateRanges).toEqual([{start: 0, count: 85 * 3}]);
      expect(mesh.instanceMatrix.version).toBe(0);
      for (let i=0; i<mesh.count; i++) {
        expect([origin.getX(i),origin.getY(i),origin.getZ(i)])
          .toEqual([...mesh.instanceMatrix.array.slice(16*i+12,16*i+15)]);
      }
      mesh.count = 0;
      ground.add(2, 8, 1, Math.PI);
      ground.flush();
      expect(pose.getX(0)).toBeCloseTo(-1);
      expect(origin.updateRanges).toEqual([{start: 0, count: 3}]);
      expect([origin.getX(0),origin.getY(0),origin.getZ(0)]).toEqual([2,Math.fround(.105),8]);
    } finally { ground.dispose(); }
  });

  it("keeps a stable tier on either side of each boundary", () => {
    const tier = (previous: number, n: number) => formationTier(previous, n, "auto_ipad");
    expect(tier(0, 181)).toBe(0);
    expect(tier(1, 181)).toBe(1);
    expect(tier(1, 350)).toBe(1);
    expect(tier(2, 350)).toBe(2);
    expect(tier(2, 700)).toBe(2);
    expect(tier(3, 700)).toBe(3);
    expect(tier(0, 600)).toBe(2);
    expect(tier(0, 1200)).toBe(3);
    expect(tier(3, 10)).toBe(0);
  });

  it("keeps every joint chain and the weapon at each resolution", () => {
    const root = new THREE.Group();
    for (const name of ["Head","Hips","Chest","ToolPivot",
      ...["L","R"].flatMap(s => ["UpperArm","Forearm","Hand","Thigh","Shin","Foot"].map(n => n+s))]) {
      const bone = new THREE.Bone();
      bone.name = name;
      root.add(bone);
    }
    const samples: Sample[] = [], ids: number[] = [];
    const tiers = appendFormation(root, "civilian", {
      positions: [], normals: [], teams: [], paint: [], uvs: [], ids, samples,
    }, .5, .5);
    expect(samples.length).toBeLessThan(150);
    expect(tiers.map(indices => indices.length / 3)).toEqual([207,127,65]);
    for (const indices of tiers) {
      const matrices = new Set(indices.map(i => samples[ids[i]!]!.part.matrixWorld));
      for (const bone of root.children) expect(matrices.has(bone.matrixWorld)).toBe(true);
    }
  });

  it("grows a live instance buffer without losing existing poses, colors or transforms", () => {
    const geo = new THREE.BoxGeometry();
    geo.setAttribute("instanceAnim", instanceData(4));
    geo.setAttribute("instanceTeamColor", instanceData(3));
    geo.setAttribute("instancePoseMix", instanceData(4));
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), INITIAL_INSTANCES);
    mesh.count = 0;
    const pos = geo.getAttribute("position");
    let releases = 0;
    mesh.addEventListener("dispose", () => releases++);
    const matrix = new THREE.Matrix4();
    for (let i=0; i<1200; i++) {
      expect(reserveInstance(mesh)).toBe(true);
      mesh.setMatrixAt(i, matrix.makeTranslation(i,0,i+1));
      instanceAnim(mesh).setXYZW(i, i, 1, 2, 3);
      geo.getAttribute("instancePoseMix").setXYZW(i, i+2, .5, .25, 4);
      geo.getAttribute("instanceTeamColor").setXYZ(i, 0, i, 0);
      mesh.count++;
    }
    expect(releases).toBe(7);
    expect(geo.getAttribute("position")).toBe(pos);
    for (const i of [1,15,16,63,255,512,1023,1199]) {
      mesh.getMatrixAt(i, matrix);
      expect(matrix.elements[12]).toBe(i);
      expect(instanceAnim(mesh).getX(i)).toBe(i);
      expect(geo.getAttribute("instanceTeamColor").getY(i)).toBe(i);
      expect(geo.getAttribute("instancePoseMix").getX(i)).toBe(i+2);
    }
    geo.dispose();
    mesh.material.dispose();
    mesh.dispose();
  });
});
