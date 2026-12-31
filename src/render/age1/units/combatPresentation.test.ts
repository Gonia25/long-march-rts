import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog, SnapshotEntity } from "../../types";
import { Age1Clip } from "./clips";
import { ClubmanMotion, fallDuration } from "./clubmanMotion";
import { CrowdSpacing } from "./crowd";
import { secondStrike } from "./hearth";
import { SLING_RELEASE } from "./poseBlend";
import { cartAssembly } from "./ramCart";
import { ORDER_ATTACK, ORDER_MOVE } from "./selectAnim";

const actor = (slot: number, cooldownTicks: number): SnapshotEntity => ({
  slot, cooldownTicks, orderType: ORDER_ATTACK, typeIndex: 0, owner: 0,
  posX: 0, posY: 0, facing: 0, flags: 0, hp: 80, hpMax: 80,
});

describe("combat poses", () => {
  it.each([
    ["clubman", 28, .5], ["hero_a1", 28, .5], ["trail_scout", 26, .5],
    ["rock_slinger", 30, SLING_RELEASE], ["spiked_ram_cart", 40, .5],
  ] as const)("varies the %s follow-through but preserves a simultaneous contact", (role, ticks, contact) => {
    const motion = new ClubmanMotion();
    const phases = [1, 2, 3, 4].map(slot => {
      const frame = (t: number) => motion.sample(actor(slot, ticks - t % ticks), 1 + t, (1 + t) / 20, role);
      motion.sample(actor(slot, 0), 0, 0, role);
      const impact = frame(0);
      expect(impact.phase).toBe(contact);
      const first = motion.alternateStrike(slot, impact.clip, impact.phase);
      const through = frame(3);
      expect(through.phase).toBeGreaterThan(contact);
      // Keep the fighter in view. A full second without a sample clears
      // the observed cooldown to avoid inventing attacks through the fog.
      frame(17);
      const drawn = frame(ticks - 6);
      expect(drawn.phase).toBeLessThan(contact);
      const drive = frame(ticks - 1);
      expect(drive.phase).toBeGreaterThan(drawn.phase);
      expect(drive.phase).toBeLessThan(contact);
      expect(motion.alternateStrike(slot, drive.clip, drive.phase)).not.toBe(first);
      const next = frame(ticks);
      expect(next.phase).toBe(contact);
      expect(motion.alternateStrike(slot, next.clip, next.phase)).not.toBe(first);
      return through.phase;
    });
    expect(new Set(phases).size).toBe(4);
  });

  it("raises the guard during an approach, then relaxes without inventing a blow", () => {
    const motion = new ClubmanMotion();
    for (let i=0; i<=16; ++i) {
      const {clip} = motion.sample({...actor(1,0), posX: i*SCALE/8},i,i/20);
      expect(clip).toBe(i ? Age1Clip.Walk : Age1Clip.Idle);
    }
    expect(motion.readiness(1)).toBeGreaterThan(.6);
    for (let i=17;i<=26;++i) motion.sample({...actor(1,0), orderType: ORDER_MOVE},i,i/20);
    expect(motion.readiness(1)).toBeLessThan(.01);
  });

  it("preserves grip, footfall, contact and loop endpoints while changing the shoulder arc", () => {
    const keys = Array.from({length:17},(_,i)=>i/16);
    const tracks = ["Chest", "FootL", "ToolPivot", "ForearmL"].map(name =>
      new THREE.QuaternionKeyframeTrack(name+".quaternion",keys,keys.flatMap(()=>[0,0,0,1])));
    const clip = new THREE.AnimationClip("attack",1,tracks);
    const alternate = secondStrike(clip,"trail_scout");
    expect(alternate.tracks[0]!.values).not.toEqual(clip.tracks[0]!.values);
    for (const i of [0,8,16]) expect(alternate.tracks[0]!.values.slice(i*4,i*4+4)).toEqual(
      clip.tracks[0]!.values.slice(i*4,i*4+4));
    for (const i of [1,2,3]) expect(alternate.tracks[i]!.values).toEqual(clip.tracks[i]!.values);
  });
});

describe("ram pushers", () => {
  it("makes room behind the axle only and keeps the same footprint in front", () => {
    const catalog = { unitIdByTypeIndex: ["clubman", "spiked_ram_cart"] } as unknown as RenderCatalog;
    const crowd = new CrowdSpacing();
    crowd.update([{...actor(1,0),typeIndex:1},{...actor(2,0),posX:1.52*SCALE},{...actor(3,0),posX:-1.52*SCALE}],catalog,0);
    expect(crowd.offset("clubman",2)!.dx).toBe(0);
    expect(crowd.offset("clubman",3)!.dx).toBeLessThan(-.1);
  });
  it("keeps both hands attached during compression, contact and rebound", () => {
    const {root,clips} = cartAssembly(new THREE.Texture());
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clips.find(c=>c.name==="attack")!).play();
    for (const time of [.375,.5,.5625]) {
      mixer.setTime(time);
      const bar = root.getObjectByName("Handle")!.getWorldPosition(new THREE.Vector3());
      for (const name of ["Port", "Starboard"]) {
        const pusher = root.getObjectByName(name)!;
        const hands = pusher.children.filter(child => child instanceof THREE.Mesh && child.geometry instanceof THREE.OctahedronGeometry);
        expect(hands).toHaveLength(2);
        for (const hand of hands) {
          const point = hand.getWorldPosition(new THREE.Vector3());
          expect(point.z).toBeCloseTo(bar.z-.968, 4);
          expect(point.y).toBeCloseTo(bar.y+.724, 4);
        }
      }
    }
    expect(fallDuration(0,true)).toBe(1.5);
    expect(fallDuration(1,false)).not.toBe(fallDuration(2,false));
  });
});
