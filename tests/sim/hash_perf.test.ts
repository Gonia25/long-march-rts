import {describe,it,expect} from "vitest";
import {createFnv1a64,fnv1a64} from "../../src/sim/math/hash";
const prime=0x100000001b3n,offset=0xcbf29ce484222325n,mask=(1n<<64n)-1n;
function oracle(bytes:Iterable<number>){let h=offset;for(const b of bytes)h=((h^BigInt(b&255))*prime)&mask;return h;}
describe("exact FNV limb multiply",()=>{
 it("matches the independent modulo-2^64 BigInt algorithm for arbitrary bytes and high-bit words",()=>{
  const data=new Uint8Array(100000);let seed=0x5ba61;for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=seed>>>18;}
  expect(fnv1a64(data)).toBe(oracle(data));
  const h=createFnv1a64(),bytes:number[]=[];
  for(const n of [0,1,-1,0xdeadbeef,0x80000000,0xffffffff,0x7fffffff]){h.hashI32(n);for(let i=0;i<4;i++)bytes.push((n>>>(8*i))&255);}
  expect(h.digest()).toBe(oracle(bytes));
 });
});
