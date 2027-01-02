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

describe("Dense mixed LMR1 packet decoding",()=>{
  function mixed(entityCount:number,buildingCount:number,resourceCount:number,tail:number) {
    const bytes=HEADER_BYTES+entityCount*ENTITY_BYTES+buildingCount*32+resourceCount*20;
    const input=new ArrayBuffer(bytes+tail),v=new DataView(input);
    v.setUint32(0,SNAPSHOT_MAGIC,true);v.setUint32(4,SNAPSHOT_VERSION,true);v.setUint32(8,0xfedcba98,true);
    v.setUint32(12,entityCount,true);v.setUint32(16,buildingCount,true);v.setUint32(20,resourceCount,true);
    let o=HEADER_BYTES;
    const entities=[],buildings=[],resources=[],concealed=new Set<number>(),playerCivIndex:number[]=[];
    for(let i=0;i<entityCount;i++,o+=ENTITY_BYTES){
      const slot=i%17===0?37:(i*1997)&65535,owner=i%17===0?NO_OWNER:i%8,cooldownTicks=i%256,
        typeIndex=(i*383)&65535,flags=(i*173)&65535;
      const posX=Math.imul(i+1,0x76543210),posY=Math.imul(i+1,0x8abcdf7),facing=Math.imul(i+1,-98321),
        hp=Math.imul(i+1,0x75555555),hpMax=Math.imul(i+1,0xfa123456);
      const orderType=(i*7)&255,carry=i%5===0?255:i%255,carryResource=carry===255?-1:carry,
        carryAmount=i%256,animBits=(i*11)&255;
      v.setUint16(o,slot,true);v.setUint8(o+2,owner);v.setUint8(o+3,cooldownTicks);
      v.setUint16(o+4,typeIndex,true);v.setUint16(o+6,flags,true);
      [posX,posY,facing,hp,hpMax].forEach((n,j)=>v.setInt32(o+8+j*4,n,true));
      [orderType,carry,carryAmount,animBits].forEach((n,j)=>v.setUint8(o+28+j,n));
      if(owner===NO_OWNER)concealed.add(slot);
      else entities.push({slot,owner,cooldownTicks,typeIndex,flags,posX,posY,facing,hp,hpMax,orderType,carryResource,carryAmount,animBits});
    }
    for(let i=0;i<buildingCount;i++,o+=32){
      const slot=(i*381)&65535,owner=i%8,ownerAge=i%4===0?0:i%4===1?1:i%4===2?18:255;
      const typeIndex=(i*313)&65535,flags=(i*317)&65535,
        tileX=Math.imul(i+1,-498751),tileY=Math.imul(i+1,0xfedcba9),hp=Math.imul(i+1,-8221233),
        hpMax=Math.imul(i+1,0x76543210),buildProgress=Math.imul(i+1,0xfa123456);
      v.setUint16(o,slot,true);v.setUint8(o+2,owner);v.setUint8(o+3,ownerAge);
      v.setUint16(o+4,typeIndex,true);v.setUint16(o+6,flags,true);
      [tileX,tileY,hp,hpMax,buildProgress,0xfedcba].forEach((n,j)=>v.setInt32(o+8+j*4,n,true));
      buildings.push({slot,owner,...(ownerAge>1?{ownerAge}:{}),typeIndex,flags,tileX,tileY,hp,hpMax,buildProgress});
    }
    for(let i=0;i<resourceCount;i++,o+=20){
      const slot=(i*419)&65535,resourceIndex=(i*13)&255,siteKind=(i*17)&255,
        tileX=Math.imul(i+1,-0x76543210),tileY=Math.imul(i+1,0x76543210),
        remaining=Math.imul(i+1,0xfa123456),workers=Math.imul(i+1,-0xfe1234);
      v.setUint16(o,slot,true);v.setUint8(o+2,resourceIndex);v.setUint8(o+3,siteKind);
      [tileX,tileY,remaining,workers].forEach((n,j)=>v.setInt32(o+4+j*4,n,true));
      resources.push({slot,resourceIndex,siteKind,workers,tileX,tileY,remaining});
    }
    for(let i=0;i<tail;i++){const civ=i*37;v.setUint8(o++,civ&255);playerCivIndex.push(civ&255);}
    return {input,expected:{tick:0xfedcba98,entities,buildings,resources,playerCivIndex,...(concealed.size?{concealedSlots:concealed}:{})}};
  }
  it("preserves complete row values, order, legacy ownerAge absence and arbitrary civic byte tails",()=>{
    for(const [e,b,r] of [[2,100,921],[2,100,922],[340,400,600],[0,1024,0],[0,0,1200],[9600,4000,8192]] as const){
      for(const tail of [0,1,3,7,8]){
        const {input,expected}=mixed(e,b,r,tail),actual=decodeRenderSnapshot(input);
        expect(actual).toEqual(expected);expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
        expect(actual.concealedSlots?[...actual.concealedSlots]:[]).toEqual(expected.concealedSlots?[...expected.concealedSlots]:[]);
      }
    }
  });
  it("retains the original pre-row validation for malformed headers and lengths",()=>{
    const {input}=mixed(300,300,300,2);
    const mutate=(offset:number,n:number)=>{const copy=input.slice(0);new DataView(copy).setUint32(offset,n,true);return copy;};
    expect(()=>decodeRenderSnapshot(new ArrayBuffer(23))).toThrow("Render snapshot is truncated");
    expect(()=>decodeRenderSnapshot(mutate(0,0x12345678))).toThrow("Unexpected snapshot magic 0x12345678");
    expect(()=>decodeRenderSnapshot(mutate(4,99))).toThrow("Unsupported snapshot version 99");
    for(const offset of [12,16,20])expect(()=>decodeRenderSnapshot(mutate(offset,0xffffffff))).toThrow("Snapshot count exceeds SimWorld capacity");
    expect(()=>decodeRenderSnapshot(input.slice(0,input.byteLength-3))).toThrow("Invalid render snapshot length");
    const excess=new Uint8Array(input.byteLength+7);excess.set(new Uint8Array(input));
    expect(()=>decodeRenderSnapshot(excess.buffer)).toThrow("Invalid render snapshot length");
  });
});
