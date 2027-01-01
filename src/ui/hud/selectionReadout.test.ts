import {expect,it} from 'vitest';
import type { InputEntityView } from '../../input/types';
import {groupHealth,healthDetails,healthPct} from './selectionReadout';
const unit=(slot:number,typeId:string,hp:number,max:number,owner=0,alive=true):InputEntityView=>({slot,typeId,hp,hpMax:max,owner,alive,idle:false,x:0,y:0});
it('summarizes live selected health, including critical type hidden by healthy heavy units',()=>{
 const result=groupHealth([unit(1,'clubman',20,90),unit(2,'clubman',90,90),unit(3,'rock_slinger',65,65),unit(4,'spiked_ram_cart',750,750),unit(5,'clubman',5,90,1),unit(6,'clubman',0,90,0,false)],0);
 expect(result.all).toEqual({count:4,hp:925,max:995,wounded:1,critical:1});
 expect(healthDetails(result.all)).toBe('92% HP · 1 wounded · 1 critical');
 expect(result.byType.get('clubman')).toEqual({count:2,hp:110,max:180,wounded:1,critical:1});
 expect(healthPct(result.byType.get('rock_slinger')!)).toBe(100);
});
