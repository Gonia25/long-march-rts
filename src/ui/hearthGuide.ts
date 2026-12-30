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
    {key:"camera",title:"Explore the valley",cue:"Slide two fingers to pan, pinch to zoom, or tap the minimap. Tap Hearth Age above to return home.",control:"hud-age"},
    {key:"select",title:"Choose a civilian",cue:"Tap an idle worker or use Idle Civ beside the map. Drag around several workers to give them one order.",control:"btn_idle_civ"},
    {key:"food",title:"Bring home food",cue:"With a civilian selected, tap the red berry patch. Workers gather and return on their own."},
    {key:"wood",title:"Cut timber",cue:"Tap Idle Civ, then a tree. The forest thins as you chop. Send another worker to the same stand to speed it up.",control:"btn_idle_civ"},
    {key:"water",title:"Draw water",cue:"Tap Water at the top to find the riverbank, then tap + Idle worker. A spring can also supply water."},
    {key:"stone",title:"Quarry stone",cue:"Choose another idle worker and tap a pale outcrop. The lower-left map shows the resource colors."},
    {key:"gold",title:"Find gold",cue:"Send a civilian to the rocks with golden seams. Pan out or pinch to see more of the valley."},
    {key:"copper",title:"Mine copper",cue:"Send your sixth worker to a copper vein. Look for orange seams across the dark rock."},
    {key:"citizen",title:"Grow your settlement",cue:"Tap the large central Hearth and train a civilian. Tap open ground while the Hearth is selected to set a rally point.",control:"train-civilian"},
    {key:"granary_silo",title:"Store your harvest",cue:"Select a civilian, choose Granary and tap clear ground beside your food. Wait until construction finishes.",control:"build-granary_silo"},
    {key:"timber_yard",title:"Shorten the walk",cue:"Use a worker to build a Timber yard on open ground close to the forest. Smaller trips mean more wood.",control:"build-timber_yard"},
    {key:"farm_plot",title:"Plant a farm",cue:"Build a Farm beside the granary for a renewable source of food. A finished farm can take a gather order.",control:"build-farm_plot"},
  ],
  tut_2: [
    {key:"select",title:"Choose your builders",cue:"Tap Idle Civ or drag a box around a few workers. The Multi control beside Lasso can select all idle workers.",control:"btn_idle_civ"},
    {key:"multi",title:"Plan several buildings",cue:"Tap Multi in the construction panel, beside Populate. The next placements will wait for confirmation.",control:"multi-build-toggle"},
    {key:"plan",title:"Lay out a short wall",cue:"Choose Palisade and drag a line over at least three open tiles. Leave a gap for your workers.",control:"build-palisade_wall"},
    {key:"wall",title:"Raise the palisade",cue:"Confirm the plan with the checkmark. Watch your builders move along the line. Finish three sections.",control:"multi-build-confirm"},
    {key:"cartwright_pit",title:"Open a workshop",cue:"Select an idle worker and build a Cartwright on open ground. Leave a route out for the cart.",control:"build-cartwright_pit"},
    {key:"cart",title:"Train a siege crew",cue:"Tap the finished Cartwright and train a Ram cart. Set its rally point beside your wall.",control:"train-spiked_ram_cart"},
    {key:"advance",title:"Advance the cart",cue:"Select the ram, tap Advance, then tap open ground beyond the wall. Use a group of clubmen to escort it in battle.",control:"cmd-attack-move"},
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
    const id=this.objectives.next?.control;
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
      :"Keep practicing here or start a fresh Hearth Age match against a rival.");
    this.next.textContent=task?"Skip":goal.lesson==="tut_1"?"Next lesson":"Play Hearth Age";
  }
}
