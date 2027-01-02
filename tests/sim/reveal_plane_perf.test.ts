import {describe,expect,it} from "vitest";
import {revealFogPlane} from "../../src/sim/serialization/matchRules";

describe("exact packed reveal operation",()=>{
  it("preserves every byte value, every lane and unused tail",()=>{
    const bytes=Uint8Array.from({length:65540},(_,i)=>(i*173+(i>>>8))&255);
    for(const all of [false,true]){
      const a=bytes.slice(),b=bytes.slice();b[65536]=99; a[65536]=99;
      for(let i=0;i<65536;i++)if(all)b[i]=2;else if(b[i]===0)b[i]=1;
      revealFogPlane(a,65536,all);expect(a).toEqual(b);
    }
  });
  it("retains unaligned and short scenario planes",()=>{
    for(const all of [false,true])for(const offset of [0,1,3])for(const n of [4,5,8,17]){
      const a=new Uint8Array([99,0,1,2,255,0,0,127,99]),b=a.slice();
      const x=a.subarray(offset,8),y=b.subarray(offset,8);
      for(let i=0;i<n;i++)if(all)y[i]=2;else if((y[i]??0)===0)y[i]=1;
      revealFogPlane(x,n,all);expect(a).toEqual(b);
    }
  });
});
