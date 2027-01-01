import { describe, expect, it } from "vitest";
import { createSimWorld, serializeSimWorld } from "../../src/sim/worldState";
import { hasReadableSaveHeader, LARGE_SAVE_MAGIC, SAVE_HEADER_BYTES } from "../../src/sim/serialization/saveHeader";

describe("browser save selection header screen", () => {
  const saved = () => serializeSimWorld(createSimWorld({ seed: 33, playerCount: 2 }));
  it("accepts native legacy-compatible binary and rejects mismatched metadata", () => {
    const binary = saved();
    expect(hasReadableSaveHeader(binary, 0)).toBe(true);
    expect(hasReadableSaveHeader(binary, 1)).toBe(false);
  });
  it("keeps legitimate native LMS2 saves with more than 4096 slots readable",()=>{
    const world=createSimWorld({seed:33,playerCount:8,populationCap:1200});
    world.entities.count=4097;
    const binary=serializeSimWorld(world);
    expect(new DataView(binary).getUint32(0,true)).toBe(LARGE_SAVE_MAGIC);
    expect(hasReadableSaveHeader(binary,0)).toBe(true);
  });
  it("rejects old menu's matching-tick truncated header, magic, and impossible map sizes", () => {
    const binary = saved();
    expect(hasReadableSaveHeader(binary.slice(0, 48), 0)).toBe(false);
    expect(hasReadableSaveHeader(binary.slice(0, SAVE_HEADER_BYTES), 0)).toBe(false);
    const badMagic = binary.slice(0); new DataView(badMagic).setUint32(0, 0, true);
    expect(hasReadableSaveHeader(badMagic, 0)).toBe(false);
    const badType = binary.slice(0); new DataView(badType).setUint32(48, 0xffffffff, true);
    expect(hasReadableSaveHeader(badType, 0)).toBe(false);
    const badMap = binary.slice(0); new DataView(badMap).setInt32(32, 0x7fffffff, true);
    expect(hasReadableSaveHeader(badMap, 0)).toBe(false);
  });
});
