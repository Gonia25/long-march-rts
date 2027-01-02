import type { InputHudState, InputWorldView } from "../input/types";
import type { PlayerCommand } from "../sim/types";

export type Lesson = "tut_1" | "tut_2";
export interface TrainingState {
  lesson: Lesson;
  done: string[];
  compact: boolean;
}

interface Task {
  key: string;
  title: string;
  cue: string;
  control?: string;
}

const lessons: Record<Lesson, Task[]> = {
  tut_1: [
    {key:"camera",title:"Explore the valley",cue:"Tap somewhere on the minimap to explore. On desktop: arrow keys and mouse wheel. On touch: drag clear ground to pan and pinch to zoom. Lasso selects groups.",control:"minimap"},
    {key:"select",title:"Choose a civilian",cue:"Tap Workers beside the minimap to find and select an idle civilian. Tap again to cycle through idle workers.",control:"btn_idle_civ"},
    {key:"food",title:"Bring home food",cue:"Tap Food at the top to find berries, then + Idle worker to send one there. Workers gather and return on their own."},
    {key:"wood",title:"Cut timber",cue:"Tap Wood at the top to locate a tree stand, then + Idle worker. Another worker at the same stand speeds up collection.",control:"btn_idle_civ"},
    {key:"water",title:"Draw water",cue:"Tap Water at the top to find the riverbank, then tap + Idle worker. A spring can also supply water."},
    {key:"stone",title:"Quarry stone",cue:"Tap Stone at the top, then + Idle worker. Pale stone outcrops are also visible on the minimap."},
    {key:"gold",title:"Find gold",cue:"Tap Gold at the top, then + Idle worker. Gold deposits have golden seams."},
    {key:"copper",title:"Mine copper",cue:"Tap Copper at the top, then + Idle worker. Copper veins have orange seams."},
    {key:"citizen",title:"Grow your settlement",cue:"Tap Primal Age at the top to select your Hearth, then Train Civilian. Leave the rally unset for a free builder.",control:"train-civilian"},
    {key:"granary_silo",title:"Store your harvest",cue:"Find a builder with Workers beside the map. Choose Granary and tap clear ground beside food. Wait for completion.",control:"build-granary_silo"},
    {key:"timber_yard",title:"Shorten the walk",cue:"Select a civilian, choose Timber yard and tap open ground near a forest. Smaller trips mean more wood.",control:"build-timber_yard"},
    {key:"farm_plot",title:"Plant a farm",cue:"Build a Farm beside the granary for a renewable source of food. A finished farm can take a gather order.",control:"build-farm_plot"},
  ],
  tut_2: [
    {key:"select",title:"Choose your builders",cue:"Tap Workers beside the minimap to select a builder. Turn on Multi beside Lasso, then tap Workers to select every idle builder.",control:"btn_idle_civ"},
    {key:"multi",title:"Plan several buildings",cue:"Tap Multi in the construction panel, beside Populate. The next placements will wait for confirmation.",control:"multi-build-toggle"},
    {key:"plan",title:"Lay out a short wall",cue:"Choose Palisade and tap three neighboring clear tiles. Leave a gap for workers to pass. You can also draw a wall line.",control:"build-palisade_wall"},
    {key:"wall",title:"Raise the palisade",cue:"Confirm the plan with the checkmark. Watch your builders move along the line. Finish three sections.",control:"multi-build-confirm"},
    {key:"cartwright_pit",title:"Open a workshop",cue:"Select an idle worker and build a Cartwright on open ground. Leave a route out for the cart.",control:"build-cartwright_pit"},
    {key:"cart",title:"Train a siege crew",cue:"Tap the finished Cartwright and train a Ram cart. Tap clear ground beside your wall to set a rally point.",control:"train-spiked_ram_cart"},
    {key:"advance",title:"Advance the cart",cue:"Select the ram, tap Advance, then tap open ground beyond your wall. In battle, tap Military then double-tap a soldier to select the visible army.",control:"cmd-attack-move"},
  ],
};

export function newTraining(lesson: Lesson): TrainingState {
  return {lesson,done:[],compact:false};
}

interface View {x:number; y:number; zoom:number}

export class Objectives {
  readonly done:Set<string>;
  private camera?: View;
  constructor(readonly lesson:Lesson,done:readonly string[]=[]){this.done=new Set(done);}
  get tasks():Task[]{return lessons[this.lesson];}
  get next():Task|undefined{return this.tasks.find(task=>!this.done.has(task.key));}
  get progress():number{return this.tasks.filter(t=>this.done.has(t.key)).length;}

  observe(world:InputWorldView,state:InputHudState,view:View,commands:readonly PlayerCommand[]):void {
    const done=this.done;
    const me=world.playerId;
    this.camera??=view;
    if(Math.hypot(view.x-this.camera.x,view.y-this.camera.y)>1 || Math.abs(view.zoom-this.camera.zoom)>.2) done.add("camera");
    if(state.multiBuild) done.add("multi");
    if(state.queuedFoundations.filter(f=>f.buildingId==="palisade_wall").length>=3) done.add("plan");
    let workers=0;
    for(const entity of world.entities) {
      if(entity.owner!==me || !entity.alive) continue;
      if(entity.typeId==="civilian") {
        workers++;
        if(state.selectedUnits.includes(entity.slot)) done.add("select");
      }
      if(entity.typeId==="spiked_ram_cart") {
        done.add("cart");
        if(commands.some(c=>c.type==="attackMove" && c.entityIds.includes(entity.slot))) done.add("advance");
      }
    }
    if(workers>6) done.add("citizen");
    for(const [key,amount] of Object.entries(world.incomePerMin)) if(amount>0) done.add(key);
    for(const site of world.resources) if((site.workers??0)>0) done.add(site.resourceId);
    let walls=0;
    for(const b of world.buildings){
      if(!b.alive || b.owner!==me || !world.report?.workshops[b.slot]?.ready) continue;
      done.add(b.typeId);
      if(b.typeId==="palisade_wall") walls++;
    }
    if(walls>=3) {done.add("multi");done.add("plan");done.add("wall");}
  }
}

/** A guide observes accepted orders and completed work. It never writes to the simulation. */
export class HearthGuide {
  readonly objectives: Objectives;
  private readonly card: HTMLElement;
  private readonly title: HTMLButtonElement;
  private readonly cue: HTMLElement;
  private readonly next: HTMLButtonElement;
  unmount():void {
    this.highlight?.classList.remove("lm-guided");
    this.card.remove();
    this.highlight=null;
  }
  private progress=-1;
  private compact:boolean;
  private highlight:HTMLElement|null=null;

  constructor(private readonly host:HTMLElement, initial:TrainingState,
    private readonly launch:(next: Lesson|null)=>void) {
    this.objectives=new Objectives(initial.lesson,initial.done);
    this.compact=initial.compact;
    const doc=host.ownerDocument;
    this.card=doc.createElement("aside");
    this.card.dataset.testid="hearth-guide";
    this.card.className="lm-training";
    this.title=doc.createElement("button");
    this.title.dataset.testid="training-title";
    this.title.addEventListener("click",()=>{this.compact=!this.compact;this.updateCard();});
    this.cue=doc.createElement("span");
    this.cue.setAttribute("aria-live","polite");
    this.next=doc.createElement("button");
    this.next.dataset.testid="training-next";
    this.next.addEventListener("click",()=>{
      const task=this.objectives.next;
      if(task){this.objectives.done.add(task.key);this.updateCard();}
      else this.launch(initial.lesson==="tut_1"?"tut_2":null);
    });
    this.card.append(this.title,this.cue,this.next);
    host.append(this.card);
    this.updateCard();
  }

  save():TrainingState{
    return {lesson:this.objectives.lesson,done:[...this.objectives.done],compact:this.compact};
  }

  sync(world:InputWorldView,state:InputHudState,view:View,commands:readonly PlayerCommand[]):void {
    if(state.pausedMenu || !this.objectives.next) return;
    this.objectives.observe(world,state,view,commands);
    if(this.progress!==this.objectives.progress) this.updateCard();
    const task=this.objectives.next;
    let id=task?.control;
    let cue=task?.cue;
    if(task){
      const hasWorker=world.entities.some(u=>u.owner===world.playerId && u.alive && u.typeId==="civilian" && state.selectedUnits.includes(u.slot));
      const [building]=state.selectedBuildings;
      const selectedBuilding=world.buildings.find(b=>b.slot===building && b.owner===world.playerId);
      if(["food","wood","water","stone","gold","copper"].includes(task.key)){
        const site=world.resources.find(r=>r.slot===state.selectedSite && r.resourceId===task.key && r.alive && r.remaining>0);
        if(site){
          if(state.idleCivilianCount>0){id="site-assign";cue="Tap + Idle worker to assign a worker to this deposit.";}
          else if(hasWorker){id=undefined;cue="No idle workers. Tap the deposit on the field to reassign your selected civilian.";}
          else {id="hud-pop";cue="No idle workers. Tap population, then Workers to find a civilian you can reassign to this deposit.";}
        }else id="res-"+task.key;
      }else if(task.key==="citizen"){
        id=selectedBuilding?.typeId==="home_base"?"train-civilian":"hud-age";
        if(selectedBuilding?.typeId==="home_base" && world.report?.workshops[selectedBuilding.slot]?.queue.some(q=>q.id==="civilian")){
          id=undefined;cue="Civilian queued. Wait until your new worker arrives.";
        }
      }
      else if(["granary_silo","timber_yard","farm_plot","cartwright_pit","multi","plan"].includes(task.key) && !hasWorker){
        id=state.idleCivilianCount>0?"btn_idle_civ":"hud-pop";
        cue=state.idleCivilianCount>0?"Tap Workers beside the map to select a builder.":"No idle workers. Tap population, then Workers to select a civilian for construction.";
      }else if(["granary_silo","timber_yard","farm_plot","cartwright_pit"].includes(task.key)){
        if(world.buildings.some(b=>b.owner===world.playerId && b.alive && b.typeId===task.key)){
          id=undefined;cue="Foundation laid. Wait until construction finishes.";
        }else if(state.placement?.buildingId===task.key){
          id=undefined;cue="Tap clear ground for the foundation. "+(task.key==="farm_plot"?"Keep it beside the Granary.":"Leave a route for workers.");
        }
      }else if(task.key==="plan" && state.placement?.buildingId==="palisade_wall"){
        id=undefined;cue="Tap clear tiles for three wall sections. Leave a gap for workers.";
      }
    }
    if(cue!==undefined && this.cue.textContent!==cue)this.cue.textContent=cue;
    const target=(!this.compact && id)?this.host.querySelector<HTMLElement>('[data-testid="'+id+'"]'):null;
    if(target!==this.highlight) {
      this.highlight?.classList.remove("lm-guided");
      this.highlight=target;
      this.highlight?.classList.add("lm-guided");
    }
  }

  private updateCard():void{
    const goal=this.objectives;
    const task=goal.next;
    this.progress=goal.progress;
    this.card.classList.toggle("lm-compact",this.compact);
    this.title.setAttribute("aria-expanded",String(!this.compact));
    this.title.textContent=(this.compact?"+ ":"− ")+(task
      ? (this.progress+1)+"/"+goal.tasks.length+" · "+task.title
      : goal.lesson==="tut_1"?"Hearth & Harvest complete":"Siege training complete");
    this.cue.textContent=task?.cue??(goal.lesson==="tut_1"
      ?"Keep practicing here or begin the next lesson in a fresh valley."
      :"Keep practicing here or start a fresh Primal Age match against a rival.");
    this.next.textContent=task?"Skip":goal.lesson==="tut_1"?"Next lesson":"Play Primal Age";
  }
}
