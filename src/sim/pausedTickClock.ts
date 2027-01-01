/** Local solo worker cadence. A paused or ended match shouldn't wake a
 * 20 Hz timer just to return without doing work. Resume at the next original
 * cadence boundary; never make up missed ticks or process player orders here. */
export class PausedTickClock {
  private period=0;
  private epoch=0;
  private active=false;
  private first:ReturnType<typeof setTimeout>|undefined;
  private interval:ReturnType<typeof setInterval>|undefined;
  constructor(private readonly tick:()=>void,private readonly now=()=>performance.now()){}
  configure(period:number,active:boolean):void {
    this.setActive(false);
    this.period=period;
    this.epoch=this.now();
    this.setActive(active);
  }
  setActive(active:boolean):void {
    if(this.active===active)return;
    this.active=active;
    if(!active){
      if(this.first!==undefined)clearTimeout(this.first);
      if(this.interval!==undefined)clearInterval(this.interval);
      this.first=this.interval=undefined;
      return;
    }
    if(!(this.period>0))return;
    const elapsed=Math.max(0,this.now()-this.epoch);
    const delay=this.period-elapsed%this.period;
    this.first=setTimeout(()=>{
      this.first=undefined;
      if(!this.active)return;
      // Install before tick(): a final result can stop this very callback.
      this.interval=setInterval(this.tick,this.period);
      this.tick();
    },delay);
  }
}
