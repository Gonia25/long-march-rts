import {readFileSync} from "node:fs";
import {expect,it,vi} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {GameHUD} from "../../src/ui/GameHUD";
import type {InputController} from "../../src/input/InputController";
import type {InputBuildingView,InputWorldView} from "../../src/input/types";
import {emptyWorldView} from "../../src/input/stubs";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as DataBundleInput);
// Minimal DOM seam only: exercise the real queue signature, removal,
// order/refund visibility and closure. Existing actual-browser tests cover
// the shared icon DOM/CSS and real gesture→native worker orders.
type Node={testId?:string;className?:string;title?:string;detail?:string;caption?:string;click?:()=>void;remove():void;setAttribute(name:string,value:string):void};
function fixture(){
 const actions=vi.fn();const getState=vi.fn(()=>{throw Error('queue renderer recomputed controller state')});
 const children:Node[]=[];const node=():Node=>{const n:Node={remove(){const i=children.indexOf(n);if(i>=0)children.splice(i,1)},setAttribute(){}};return n};
 const grid={querySelectorAll:()=>[],querySelector:(s:string)=>children.find(n=>s.includes('queue-cancel')?n.testId==='queue-cancel':n.className==='lm-refund-placeholder'),append:(n:Node)=>children.push(n),get childElementCount(){return children.length}} as unknown as HTMLElement;
 const doc={createElement:()=>node()} as unknown as Document;
 const building=(slot:number):InputBuildingView=>({slot,owner:0,typeId:'war_camp',tileX:slot+3,tileY:4,hp:100,hpMax:100,alive:true});
 const q=(kind:'unit'|'age'='unit')=>({ready:true,occupants:0,queue:[{kind,id:kind==='unit'?'clubman':'2',left:200,seconds:10}]});
 const world=emptyWorldView({buildings:[building(0),building(1),building(2)],report:{learned:[],workshops:{0:q(),1:q(),2:q('age')}}});
 const hud=new GameHUD({registry,controller:{getState,hudAction:actions} as unknown as InputController,getWorld:()=>world,document:doc});
 const internals=hud as unknown as {syncQueue(grid:HTMLElement,world:InputWorldView,slot:number,civIndex:number,selected:readonly number[]):void;iconButton(testId:string,iconId:string,title:string,onClick:()=>void,detail:string,caption:string):HTMLButtonElement;bindShortcut(button:HTMLButtonElement,index:number):void};
 vi.spyOn(internals,'iconButton').mockImplementation((testId,_iconId,title,click,detail,caption)=>Object.assign(node(),{testId,title,click,detail,caption}) as unknown as HTMLButtonElement);
 vi.spyOn(internals,'bindShortcut').mockImplementation(()=>{});
 return {world,children,actions,getState,sync:(selected:readonly number[])=>internals.syncQueue(grid,world,selected[0]!, -1,selected)};
}
it('renders exact already reconciled group and single paid tails without a second controller state read',()=>{
 const f=fixture();f.sync([0,1,2]);expect(f.children).toHaveLength(1);const group=f.children[0]!;
 expect(group).toMatchObject({testId:'queue-cancel',title:'Refund group',caption:'Refund · 2'});
 group.click!();expect(f.actions).toHaveBeenLastCalledWith({type:'cancelGroupLast',tails:[{buildingSlot:0,expectedLength:1,id:'clubman',kind:'unit'},{buildingSlot:1,expectedLength:1,id:'clubman',kind:'unit'}]});
 f.sync([0,1,2]);expect(f.children[0]).toBe(group);
 f.sync([1]);expect(f.children).toHaveLength(1);const single=f.children[0]!;expect(single).not.toBe(group);
 expect(single).toMatchObject({testId:'queue-cancel',title:'Cancel '+registry.unitsById.get('clubman')!.name,caption:'Refund'});
 single.click!();expect(f.actions).toHaveBeenLastCalledWith({type:'cancelLast',expectedLength:1});
 f.world.report!.workshops[1]!.queue=[];f.sync([1]);expect(f.children).toHaveLength(1);expect(f.children[0]!.className).toBe('lm-refund-placeholder');
 f.sync([2]);expect(f.children).toHaveLength(1);expect(f.children[0]!.className).toBe('lm-refund-placeholder');
 expect(f.getState).not.toHaveBeenCalled();expect(f.actions).toHaveBeenCalledTimes(2);
});

it('worker footer Stop exposes the existing selected-unit action with an explicit accessible name',()=>{
 const actions=vi.fn(),node={type:'',dataset:{} as Record<string,string>,className:'',textContent:'',title:'',onclick:()=>{},setAttribute:vi.fn()};
 const hud=new GameHUD({registry,controller:{hudAction:actions} as unknown as InputController,getWorld:()=>emptyWorldView(),document:{createElement:()=>node} as unknown as Document});
 const stop=(hud as unknown as {createWorkerStop():HTMLButtonElement}).createWorkerStop();
 expect(stop).toBe(node);expect(node.dataset.testid).toBe('cmd-stop');expect(node.textContent).toBe('Stop');expect(node.className).toBe('lm-worker-stop');
 expect(node.setAttribute).toHaveBeenCalledWith('aria-label',"Stop the selected workers' current orders");
 expect(actions).not.toHaveBeenCalled();node.onclick();expect(actions).toHaveBeenCalledExactlyOnceWith({type:'stop'});
});
