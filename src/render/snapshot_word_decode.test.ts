import { describe, expect, it } from "vitest";
import { decodeRenderSnapshot, SNAPSHOT_MAGIC, SNAPSHOT_VERSION } from "./snapshot";
import { ENTITY_BYTES, HEADER_BYTES, NO_OWNER } from "../sim/serialization/renderSnapshot";

describe("LMR1 word decoding", () => {
  it("reads independent old-layout bytes exactly, including concealed markers and signed positions", () => {
    const n = 9600;
    const input = new ArrayBuffer(HEADER_BYTES + n * ENTITY_BYTES + 8);
    const v = new DataView(input);
    v.setUint32(0, SNAPSHOT_MAGIC, true);
    v.setUint32(4, SNAPSHOT_VERSION, true);
    v.setUint32(8, 0x89abcdef, true);
    v.setUint32(12, n, true);
    const expected = [];
    const concealed = new Set<number>();
    for (let i=0;i<n;i++) {
      const o=HEADER_BYTES+i*ENTITY_BYTES;
      const slot=(i*41117)&65535;
      const owner=i%13===0?NO_OWNER:i%8;
      const cooldownTicks=i%256, typeIndex=(i*371)&65535, flags=(i*33821)&65535;
      const posX=Math.imul(i,1234567), posY=Math.imul(i,-9876543);
      const facing=Math.imul(i,0x76543210), hp=Math.imul(i,0x8abcdf7), hpMax=Math.imul(i,0x75555555);
      const orderType=(i*17)&255, carry=(i*11)&255, carryAmount=(i*7)&255, animBits=(i*3)&255;
      v.setUint16(o,slot,true);v.setUint8(o+2,owner);v.setUint8(o+3,cooldownTicks);
      v.setUint16(o+4,typeIndex,true);v.setUint16(o+6,flags,true);
      v.setInt32(o+8,posX,true);v.setInt32(o+12,posY,true);v.setInt32(o+16,facing,true);
      v.setInt32(o+20,hp,true);v.setInt32(o+24,hpMax,true);
      v.setUint8(o+28,orderType);v.setUint8(o+29,carry);v.setUint8(o+30,carryAmount);v.setUint8(o+31,animBits);
      if(owner===NO_OWNER)concealed.add(slot);
      else expected.push({slot,owner,cooldownTicks,typeIndex,flags,posX,posY,facing,hp,hpMax,
        orderType,carryResource:carry===255?-1:carry,carryAmount,animBits});
    }
    const result=decodeRenderSnapshot(input);
    expect(result.tick).toBe(0x89abcdef);
    expect(result.entities).toEqual(expected);
    expect(result.concealedSlots).toEqual(concealed);
    expect(result.playerCivIndex).toEqual(Array(8).fill(0));
  });
});
