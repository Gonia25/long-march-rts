interface Point { x: number; z: number }

// Conservative broad phase for presentation only. Insert into every touched
// cell so each query reads one ordered list. The original narrow tests still
// decide visibility and distances, including first-in-order ties.
const cell = (n:number) => Math.floor(n / 12);
const key = (i:number,j:number) => i + j*65536;
const empty: readonly never[] = [];

export class LocalCandidates<T extends Point> {
  private readonly cells = new Map<number,T[]>();
  private readonly pool:T[][] = [];

  clear():void {
    for (const list of this.cells.values()) {
      list.length=0;
      this.pool.push(list);
    }
    this.cells.clear();
  }

  add(p:T,reach:number):void {
    if (!Number.isFinite(p.x + p.z + reach)) return;
    const right=cell(p.x+reach), bottom=cell(p.z+reach);
    for (let j=cell(p.z-reach); j<=bottom; ++j) {
      for (let i=cell(p.x-reach); i<=right; ++i) {
        const k=key(i,j);
        let list=this.cells.get(k);
        if (!list) {
          list=this.pool.pop() ?? [];
          this.cells.set(k,list);
        }
        list.push(p);
      }
    }
  }

  at(x:number,z:number):readonly T[] {
    return this.cells.get(key(cell(x),cell(z))) ?? empty;
  }
}
