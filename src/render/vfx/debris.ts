import * as THREE from "three";

export type DebrisMaterial = "wood" | "stone" | "metal";
const colours:Record<DebrisMaterial,readonly number[]>={
  wood:[0x674126,0x52311d,0x9b7752,0x493529,0x9a8b74,0x746e63,0x868379],
  stone:[0x675f57,0xa7a49a,0x8b7568,0x967b61,0x8d8478,0xafa195,0x666461],
  metal:[0x4e5157,0x7c6659,0x696c70,0x525765,0x524d49,0x868888,0x3e4142],
};

interface Fragment {
  x: number; z: number; y: number;
  vx: number; vz: number; vy: number;
  length: number; width: number; yaw: number; tilt: number; spin: number;
  age: number; life: number; tint: number;
}

/** One bounded, instanced batch. Broken roof timbers and foundation stone
 * fall under gravity, slide briefly and sink into the ground. Cosmetic only.
 * A local sequence gives a stable burst without consuming simulation RNG. */
export class BuildingDebris {
  readonly mesh: THREE.InstancedMesh<THREE.BoxGeometry,THREE.MeshLambertMaterial>;
  private readonly pool: Fragment[]=[];
  private readonly model=new THREE.Object3D();
  private readonly color=new THREE.Color();
  private replace=0;

  constructor(private readonly cap:number){
    const geometry=new THREE.BoxGeometry(1,1,1);
    const material=new THREE.MeshLambertMaterial();
    this.mesh=new THREE.InstancedMesh(geometry,material,cap);
    this.mesh.name="Timber and rubble";
    this.mesh.visible=false;
    this.mesh.count=0;
    this.mesh.frustumCulled=false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  collapse(x:number,z:number,radius:number,seed:number,surface:DebrisMaterial="wood"):void{
    let state=(seed*1664525+1013904223)>>>0;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const count=Math.ceil(10+radius*12);
    const palette=colours[surface];
    for(let i=0;i<count;i++){
      const stone=i%3===0 || surface==="stone" && i%3===1;
      const a=i*2.39996+random()*.8, distance=radius*(.21+.53*random());
      const speed=(.20+random()*.75)*(stone?.60:1);
      const width=stone?.10+.26*random():.065+.106*random();
      const f={
        x:x+Math.cos(a)*distance,z:z+Math.sin(a)*distance,y:.16+random()*radius*(stone?.52:1.04),
        vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:.47+random()*(stone?1.12:1.84),
        length:stone?width*1.35:Math.min(radius*.92+.18,.36+random()*.98),width,
        yaw:random()*Math.PI,tilt:random()-.5,spin:random()*5-2.5,
        age:0,life:8+random()*8,tint:palette[(stone?4:0)+Math.floor(random()*(stone?3:4))]!,
      };
      if(this.pool.length<this.cap) this.pool.push(f);
      else this.pool[this.replace++%this.cap]=f;
    }
  }

  /** A ram tears short strips off the struck face. Share the rubble batch
   * and leave existing collapse pieces in place when the pool is full. */
  chips(x: number, y: number, z: number, dx: number, dz: number, count: number, seed: number, surface:DebrisMaterial="wood"): void {
    let state = (seed ^ 0x76d2beab) >>> 0;
    const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    const normal = Math.atan2(dz, dx);
    for (let i = 0; i < count && this.pool.length < this.cap; ++i) {
      const side = i % 2 ? 1 : -1;
      const angle = normal + (dx || dz ? side * (.54 + .98 * random()) : random() * Math.PI * 2);
      const speed = 1.1 + random() * 2.1;
      this.pool.push({
        x: x - side * dz * .16, z: z + side * dx * .16, y: y + .16 * random(),
        vx: Math.cos(angle) * speed, vz: Math.sin(angle) * speed, vy: 1.22 + 2.71 * random(),
        length: .17 + .28 * random(), width: .037 + .046 * random(),
        yaw: -angle, tilt: random() * 2.9 - 1.45, spin: random() * 15 - 7.5,
        age: 0, life: 1.4 + random() * 1.55, tint: surface==="wood" ? (i % 2 ? 0xa16739 : 0xe7b469) : colours[surface][i%7]!,
      });
    }
  }

  step(dt:number):void{
    if(!this.pool.length) return;
    const model=this.model;
    let n=0;
    for(const f of this.pool){
      f.age+=dt;
      if(f.age>=f.life) continue;
      const ground=.061+f.width*.38;
      f.vy-=9.81*dt;
      f.y+=f.vy*dt;
      f.x+=f.vx*dt; f.z+=f.vz*dt;
      f.yaw+=f.spin*dt;
      if(f.y<=ground){
        f.y=ground;
        f.vy=Math.abs(f.vy)>1.4?-f.vy*.19:0;
        f.vx*=.42; f.vz*=.42; f.spin*=.3;
      }
      const fade=Math.min(1,(f.life-f.age)*.72);
      model.position.set(f.x,f.y-(1-fade)*f.width,f.z);
      model.rotation.set(0,f.yaw,f.tilt*Math.min(1,(f.y-ground)*2+.12),"YXZ");
      model.scale.set(f.length*fade,f.width*fade,f.width*fade);
      model.updateMatrix();
      this.mesh.setMatrixAt(n,model.matrix);
      this.mesh.setColorAt(n,this.color.setHex(f.tint));
      this.pool[n++]=f;
    }
    this.pool.length=n;
    this.mesh.count=n;
    this.mesh.visible=!!n;
    if(n){
      this.mesh.instanceMatrix.needsUpdate=true;
      if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
    }
  }

  dispose():void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.pool.length=0;
  }
}
