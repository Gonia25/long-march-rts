import {expect,it} from "vitest";
import {DeliveryLog,type Delivery} from "../../src/sim/world/playerLedger";
class ShiftOracle {
  entries:Delivery[]=[];
  totals=new Float64Array(6);
  record(tick:number,index:number,amount:number,building?:number){if(amount<=0||index<0||index>=6)return;this.entries.push({tick,index,amount,...(building===undefined?{}:{building})});this.totals[index]=(this.totals[index]??0)+amount;}
  income(tick:number,index:number){while(this.entries.length&&(this.entries[0]?.tick??tick)<=tick-1200){const row=this.entries.shift()!;this.totals[row.index]=(this.totals[row.index]??0)-row.amount;}return this.totals[index]??0;}
  last(){return this.entries.at(-1);}
  recent(tick:number){this.income(tick,0);return this.entries.slice();}
}
it("preserves every rolling amount, recent event and last-delivery report under sustained large delivery windows",()=>{
 const a=new DeliveryLog(),b=new ShiftOracle();
 for(let tick=0;tick<2600;tick++){
  const n=tick%120<5?240:tick%11;
  for(let i=0;i<n;i++){const index=(7*i+tick)%6,amount=(i%47)*.125,building=i%4?i%17:undefined;a.record(tick,index,amount,building);b.record(tick,index,amount,building);}
  for(let r=0;r<6;r++)expect(a.income(tick,r)).toBe(b.income(tick,r));
  expect(a.last()).toEqual(b.last());
  if(tick%160===0)expect(a.recent(tick)).toEqual(b.recent(tick));
 }
 for(const tick of [3800,3801]){expect(a.recent(tick)).toEqual(b.recent(tick));expect(a.last()).toEqual(b.last());for(let r=0;r<6;r++)expect(a.income(tick,r)).toBe(b.income(tick,r));}
},120000);
