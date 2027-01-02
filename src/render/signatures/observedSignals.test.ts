import { describe, expect, it } from "vitest";
import { observedSignatureSignal, type ObservedSignatureSignal } from "./observedSignals";
import type { SnapshotEntity } from "../types";
import { SCALE } from "../../sim/math/fixed";
import { EntityFlag } from "../../sim/worldState";
import { NavalOrder } from "../../sim/world/navalOrders";
import { ANIM_BIT_CAST, ANIM_BIT_MOVING, ANIM_BIT_ATTACKING, ANIM_BIT_DELAY } from "../../sim/world/siteDisplay";
const actor = (overrides: Partial<SnapshotEntity> = {}): SnapshotEntity => ({
  slot: 9, owner: 0, typeIndex: 12, flags: EntityFlag.Alive, hp: 100, hpMax: 100,
  posX: 12*SCALE, posY: 19*SCALE, facing: 0, animBits: 0, carryAmount: 0, carryResource: -1,
  ...overrides,
});
const without = (source:SnapshotEntity,key:"animBits"|"carryAmount"|"carryResource"):SnapshotEntity=>{const row={...source};delete row[key];return row;};
const signal = (before: SnapshotEntity | undefined, now: SnapshotEntity, kind: ObservedSignatureSignal, gap=1) =>
  observedSignatureSignal(before, now, 10, 10+gap, kind);
const cast = actor({animBits: ANIM_BIT_CAST});
const fishing = actor({orderType: NavalOrder.Fishing, carryAmount: 2, carryResource: 0});
const catchFive = actor({orderType: NavalOrder.Fishing, carryAmount: 5, carryResource: 0});

describe("actual visible source-only V2 observed signals", () => {
  it("requires a genuine rising cast flag, not attack, delay, cooldown, held bit or absent packet field", () => {
    expect(signal(actor(), cast, "cast")).toBe(true);
    expect(signal(actor(), cast, "cast",4)).toBe(true);
    expect(signal(cast, cast, "cast")).toBe(false);
    expect(signal(actor(), actor({animBits: ANIM_BIT_ATTACKING|ANIM_BIT_DELAY,cooldownTicks:30}), "cast")).toBe(false);
    expect(signal(without(actor(),"animBits"),cast,"cast")).toBe(false);
    expect(signal(actor(),without(actor(),"animBits"),"cast")).toBe(false);
    expect(signal(actor(),cast,"cast",0)).toBe(false);
  });
  it("uses positive real fishing cargo gain, including first and final catch on native movement arrival", () => {
    expect(signal(actor({orderType:NavalOrder.Fishing}),fishing,"work")).toBe(true);
    expect(signal(fishing,catchFive,"work",4)).toBe(true);
    expect(signal(fishing,{...catchFive,animBits:ANIM_BIT_MOVING},"work")).toBe(true);
    expect(signal(fishing,{...catchFive,orderType:NavalOrder.FishDropoff,animBits:ANIM_BIT_MOVING},"work")).toBe(true);
    expect(signal(fishing,{...catchFive,orderType:NavalOrder.FishDropoff},"work")).toBe(true);
    expect(signal(fishing,{...fishing,animBits:ANIM_BIT_MOVING},"work")).toBe(false);
  });
  it("does not manufacture work from deposit, absent cargo, unknown resource, wrong order or unchanged load", () => {
    expect(signal({...fishing,orderType:NavalOrder.FishDropoff},actor({orderType:NavalOrder.Fishing}),"work")).toBe(false);
    expect(signal(without(fishing,"carryAmount"),catchFive,"work")).toBe(false);
    expect(signal(fishing,without(catchFive,"carryAmount"),"work")).toBe(false);
    expect(signal(fishing,without(catchFive,"carryResource"),"work")).toBe(false);
    expect(signal(fishing,{...catchFive,carryResource:-1},"work")).toBe(false);
    expect(signal(fishing,{...catchFive,carryResource:1},"work")).toBe(false);
    expect(signal(fishing,{...catchFive,orderType:0},"work")).toBe(false);
    expect(signal({...fishing,orderType:0},{...catchFive,orderType:NavalOrder.FishDropoff},"work")).toBe(false);
    expect(signal(fishing,fishing,"work")).toBe(false);
    expect(signal(fishing,{...catchFive,carryAmount:2.5},"work")).toBe(false);
  });
  it.each(["cast","work"] as const)("rejects absent, dead, stealthed, hidden resident, invalid or discontinuous %s source", kind => {
    const before = kind === "cast" ? actor() : fishing;
    const now = kind === "cast" ? cast : catchFive;
    expect(signal(before,now,kind)).toBe(true);
    expect(signal(undefined,now,kind)).toBe(false);
    for (const patch of [
      {slot:11},{owner:1},{typeIndex:13},{hpMax:101},{hp:0},{flags:0},
      {flags:EntityFlag.Alive|EntityFlag.Stealthed},{flags:EntityFlag.Alive|EntityFlag.Garrisoned},
      {flags:EntityFlag.Alive|EntityFlag.HomeResident},{posX:now.posX+2*SCALE},{posY:NaN},
    ]) expect(signal(before,{...now,...patch},kind)).toBe(false);
    expect(signal({...before,flags:EntityFlag.Alive|EntityFlag.Stealthed},now,kind)).toBe(false);
    expect(signal({...before,hp:0},now,kind)).toBe(false);
    expect(signal(before,now,kind,0)).toBe(false);
    expect(signal(before,now,kind,-1)).toBe(false);
    expect(signal(before,now,kind,5)).toBe(false);
    expect(signal(before,now,kind,1.5)).toBe(false);
    expect(signal({...before,owner:255},{...now,owner:255},kind)).toBe(false);
  });
  it("does not accept an unrelated inferred support result or mutate the source rows", () => {
    const before=Object.freeze(actor({hp:80}));
    const after=Object.freeze(actor({hp:100}));
    expect(signal(before,after,"cast")).toBe(false);
    expect(signal(before,after,"work")).toBe(false);
    expect(signal(before,after,"support" as ObservedSignatureSignal)).toBe(false);
    expect(before.hp).toBe(80); expect(after.hp).toBe(100);
  });
});
