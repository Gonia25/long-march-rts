/**
 * Instanced GPU particle pool for fire, smoke, dust, sparks, and mild hit puffs.
 * Simulation is visual-only and uses a cheap CPU integrator writing instance matrices.
 */

import * as THREE from "three";

type ContactKind = "fibre" | "wood" | "fleck" | "powder" | "grit" | "alloy" | "mortar" |
  "halo" | "violetGlow" | "chalk" | "slag" | "soot" | "spray" | "ion" | "flash" | "plasma" | "recovery" | "crownContactOuter" | "crownContactCore" | "crownContactSpark" | "crownContactWisp" | "trebuchetStoneFlour" | "trebuchetDustCurtain" | "hearthBlessingSilk" | "hearthBlessingThread";
export type RibbonKind = "glint" | "exhaust" | "violet" | "streak" | "bolt" | "scree" | "pulse" | "beam" | "filament" | "wake" | "track" | "scuff" | "crownVeil" | "crownCore" | "treatmentMint" | "treatmentPearl" | "treatmentJade" | "crownFracture";
export type ParticleKind = "fire" | "smoke" | "dust" | "spark" | "blood" | "ember" | "heal" | "splinter" | "droplet" | "chaff" | "trace" | "pebbleTrace" | ContactKind | RibbonKind;

interface Particle {
  alive: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  scale: number;
  drift: number;
}

interface ParticleStyle {
  color: readonly [number, number, number];
  opacity: number;
  size: number;
  life: number;
  /** -3 camera-facing line, -4 foam, -5 tread, -6 ground disturbance. */
  ribbon?: number;
  motion?: "chip" | "cloud";
}

const STYLE: Record<ParticleKind, ParticleStyle> = {
  exhaust: { color: [.93, .75, .55], opacity: .56, size: .121, life: .23, ribbon:-3 },
  violet: { color: [1.06, .51, 2.36], opacity: .945, size: .14, life: .162, ribbon:-3 },
  halo: { color: [.32, 1.55, 2.73], opacity: .89, size: .68, life: .244, motion:"cloud" },
  violetGlow: { color: [1.25, .50, 2.12], opacity: .93, size: .556, life: .195, motion:"cloud" },
  chalk: { color: [.635,.64,.613], opacity: .64, size: .641, life: .416, motion:"cloud" },
  glint: { color: [1.93, 1.56, .91], opacity: .98, size: .088, life: .153, ribbon:-3 },
  streak: { color: [1.93, .96, .32], opacity: .89, size: .058, life: .105, ribbon:-3 },
  bolt: { color: [.30, .138, .031], opacity: .98, size: .089, life: .137, ribbon:-3 },
  scree: { color: [.384, .311, .226], opacity: .86, size: .238, life: .17, ribbon:-3 },
  pulse: { color: [.17, 1.08, 1.95], opacity: .928, size: .111, life: .144, ribbon:-3 },
  // Colossus-only decorative colors, shared pooled line primitive.
  crownVeil: {color:[.69,.55,2.25],opacity:.78,size:.45,life:.31,ribbon:-3},
  crownCore: {color:[1.62,2.03,2.38],opacity:.96,size:.16,life:.27,ribbon:-3},
  // Miniature textured fantasy fire, kept near the exact native contact.
  // Layering is purely decorative and resolves in under one second.
  // Local fictional masonry material art, requested only by the existing
  // confirmed Trebuchet receiving-stone decoration. No new event or break.
  trebuchetStoneFlour:{color:[.86,.81,.72],opacity:.84,size:1.28,life:.63,motion:"cloud"},
  trebuchetDustCurtain:{color:[.64,.57,.46],opacity:.71,size:.94,life:.83,motion:"cloud"},
  hearthBlessingSilk:{color:[.92,.76,.49],opacity:.78,size:.86,life:.63,motion:"cloud"},
  hearthBlessingThread:{color:[1.14,.91,.52],opacity:.75,size:.64,life:.77,motion:"cloud"},
  crownContactOuter:{color:[2.26,.18,.025],opacity:.98,size:1.04,life:.62},
  crownContactCore:{color:[2.72,1.02,.29],opacity:1,size:.73,life:.45},
  crownContactSpark:{color:[2.36,.77,.17],opacity:.98,size:.084,life:.53,motion:"chip"},
  crownContactWisp:{color:[.20,.12,.10],opacity:.38,size:.52,life:.91,motion:"cloud"},
  crownFracture:{color:[1.98,.094,.28],opacity:.96,size:.055,life:.87,ribbon:-3},
  // Fictional support art, only exposed by a native successful treatment pair.
  treatmentMint:{color:[.20,1.49,.94],opacity:.62,size:.105,life:.41,ribbon:-3},
  treatmentPearl:{color:[1.32,1.72,1.45],opacity:.86,size:.035,life:.36,ribbon:-3},
  treatmentJade:{color:[.40,1.04,.80],opacity:.65,size:.085,life:.30,ribbon:-3},
  beam: { color: [.63, .36, 1.91], opacity: .74, size: .157, life: .133, ribbon:-3 },
  filament: { color: [1.4, 1.67, 2.], opacity: .95, size: .034, life: .12, ribbon:-3 },
  wake: { color: [.432, .668, .751], opacity: .45, size: .27, life: .81, ribbon:-4 },
  track: { color: [.019, .013, .009], opacity: .416, size: .195, life: 1.24, ribbon:-5 },
  scuff: { color: [.047, .033, .025], opacity: .53, size: .68, life: 2.84, ribbon:-6 },
  alloy: { color: [.63, .614, .565], opacity: .976, size: .117, life: .513, motion:"chip" },
  mortar: { color: [.473, .39, .294], opacity: .987, size: .142, life: .47, motion:"chip" },
  slag: { color: [1.91, .737, .159], opacity: 1, size: .083, life: .238, motion:"chip" },
  spray: { color: [.49, .799, 1.06], opacity: .87, size: .074, life: .483, motion:"chip" },
  ion: { color: [.177, 1.119, 1.946], opacity: .958, size: .105, life: .234, motion:"chip" },
  soot: { color: [.157, .135, .118], opacity: .57, size: .75, life: .747, motion:"cloud" },
  flash: { color: [2.273, 1.17, .362], opacity: 1, size: .458, life: .119, motion:"cloud" },
  plasma: { color: [.257, 1.297, 2.377], opacity: 1, size: .416, life: .174, motion:"cloud" },
  recovery: { color: [.136, 1.077, .531], opacity: .67, size: .256, life: .484, motion:"cloud" },
  trace: { color: [.95, .83, .64], opacity: .58, size: .12, life: 1 },
  pebbleTrace: { color: [.66,.74,.79], opacity:.72,size:.105,life:1 },
  fibre: { color: [.87, .58, .28], opacity: .94, size: .102, life: .26 },
  wood: { color: [.91, .51, .185], opacity: .98, size: .145, life: .44 },
  fleck: { color: [.26, .033, .012], opacity: .78, size: .080, life: .22 },
  powder: { color: [.68, .51, .32], opacity: .42, size: .57, life: .30 },
  grit: { color: [.29, .17, .076], opacity: .44, size: .52, life: .48 },
  fire: { color: [1, 0.48, 0.12], opacity: 0.82, size: 0.42, life: 0.55 },
  smoke: { color: [0.42, 0.4, 0.38], opacity: 0.24, size: 0.72, life: 1.6 },
  dust: { color: [0.31, 0.21, 0.115], opacity: 0.21, size: 0.28, life: 0.36 },
  spark: { color: [1.5, 0.86, 0.32], opacity: 1, size: 0.125, life: 0.24 },
  blood: { color: [0.27, 0.045, 0.02], opacity: 0.5, size: 0.105, life: 0.24 },
  heal: { color:[.32,1,.48], opacity:.88,size:.115,life:.84 },
  splinter: {color:[.69,.363,.16], opacity:.87,size:.105,life:.38},
  droplet: {color:[.51,.94,1.21], opacity:.94,size:.081,life:.46},
  chaff: {color:[.74,.50,.23], opacity:.86,size:.078,life:.32},
  ember: { color: [1, 0.62, 0.18], opacity: 0.9, size: 0.18, life: 0.7 },
};

export class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly particles: Particle[];
  private readonly edge: THREE.InstancedBufferAttribute;
  private population = 0;
  private cursor = 0;
  readonly capacity: number;

  constructor(capacity: number) {
    this.capacity = Math.max(32, capacity);
    // A soft camera-facing quad fades out without leaving dark, opaque beads.
    const geo = new THREE.PlaneGeometry(1, 1);
    this.edge = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 2), 2);
    this.edge.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("particleEdge", this.edge);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec2 particleEdge;
        varying vec4 vTint;
        varying vec2 vLocal;
        varying float vCore;
        void main() {
          vec4 center = modelViewMatrix * instanceMatrix[3];
          // Spare matrix column carries world motion. Rotate with the lens
          // so fragments and the stone's short exposure follow their travel.
          if (particleEdge.y < -3.5) {
            // Foam and treads stay on the horizontal plane while the camera turns.
            vec3 axis = instanceMatrix[2].xyz;
            vec3 side = vec3(-axis.z,0.,axis.x) * (instanceMatrix[0].x/max(.0001,length(axis.xz)));
            center += modelViewMatrix * vec4(side * position.x - (1.-uv.y) * axis, 0.);
          } else if (particleEdge.y < 0.) {
            vec2 v = (modelViewMatrix * vec4(instanceMatrix[2].xyz, 0.)).xy;
            float speed = max(.00001, length(v));
            vec2 dir = v / speed;
            vec2 side = vec2(dir.y, -dir.x);
            float width = instanceMatrix[0].x;
            center.xy += side * position.x * width;
            if (particleEdge.y < -1.5) center.xy -= (1. - uv.y) * v;
            else center.xy += dir * position.y * instanceMatrix[1].y;
          } else center.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
          gl_Position = projectionMatrix * center;
          vLocal = uv * 2.0 - 1.0;
          vTint = vec4(instanceColor, particleEdge.x);
          vCore = particleEdge.y;
        }
      `,
      fragmentShader: `
        varying vec4 vTint;
        varying vec2 vLocal;
        varying float vCore;
        float fireHash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
        float fireNoise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(fireHash(i),fireHash(i+vec2(1,0)),f.x),mix(fireHash(i+vec2(0,1)),fireHash(i+vec2(1,1)),f.x),f.y);}
        void main() {
          float coverage = 1.0 - smoothstep(vCore < 0. ? .48 : min(.97,vCore), 1.0, length(vLocal));
          vec3 artTint=vTint.rgb;
          if(vCore>5.0){
            // A small fictional support-light fold with narrow translucent
            // silk-like highlights. No fire, ring or physical body change.
            float thread=step(5.5,vCore);
            float age=clamp(1.-vTint.a/mix(.78,.75,thread),0.,1.);
            vec2 q=vLocal;
            q.y-=.10*age;
            float u=(q.y+1.)*.5;
            float envelope=pow(max(0.,sin(clamp(u,0.,1.)*3.14159)),.65);
            float bend=mix(.26,-.32,thread)*sin(q.y*3.2+age*2.7)+mix(.07,-.12,thread)*q.y;
            float d=abs(q.x-bend);
            float width=mix(.24,.09,thread)*envelope;
            float silk=(1.-smoothstep(width*.18,width+.018,d))*envelope;
            float rib=1.-smoothstep(.012,.065,abs(q.x-bend-width*.27));
            float fray=fireNoise(q*vec2(11.,8.)+vec2(age*.4,-age*1.1));
            coverage=silk*(.36+.64*fray)*(.48+.52*rib);
            artTint=mix(vTint.rgb*.69,vec3(1.20,1.05,.73),rib*.70);
          } else if(vCore>4.0){
            // An uneven, locally layered stone-colored material fold, not
            // fire, a flash, a decal or an enlarged gameplay impact area.
            float curtain=step(4.5,vCore);
            float age=clamp(1.-vTint.a/mix(.84,.71,curtain),0.,1.);
            vec2 q=vLocal;
            q.y+=mix(-.12,.18,curtain)*age;
            q.x+=.10*sin(q.y*4.+age*4.);
            float n=fireNoise(q*vec2(4.3,5.4)+vec2(age*.4,-age*1.6))*.63+fireNoise(q*vec2(10.2,12.4)+5.7)*.37;
            float edgeNoise=fireNoise(q*vec2(6.6,4.4)+vec2(2.7,-age*2.2));
            float r=length(q*mix(vec2(.95,1.15),vec2(1.48,.76),curtain));
            float silhouette=1.-smoothstep(.42+.24*edgeNoise,.72+.18*edgeNoise,r);
            float grain=smoothstep(.22,.66,n);
            float core=1.-smoothstep(.15,.80,r);
            coverage=silhouette*(.38+.62*grain)*(.72+.28*core);
            artTint=mix(vTint.rgb*.60,vTint.rgb*1.22,n)*(.85+.15*core);
          } else if(vCore>2.2){
            // Deliberately miniature, layered textured orange-red fire.
            // Only Colossus's existing visible confirmed pair can request
            // these styles. A small lopsided field curls and fades; no
            // symmetrical sun graphic, cotton-ball silhouette or ground ring.
            float wisp=step(3.35,vCore), core=step(2.75,vCore)*(1.-wisp);
            float age=clamp(1.-vTint.a/(wisp>.5?.38:core>.5?1.:.98),0.,1.);
            vec2 q=vLocal;
            q.y-=.13*age;
            q.x+=.12*sin(q.y*4.+age*5.)*age;
            if(wisp>.5){q.x*=1.8;q.y*=.82;}
            vec2 p=q*vec2(4.5,4.)+vec2(age*.4,-age*2.7);
            float n=fireNoise(p)*.57+fireNoise(p*2.17+3.1)*.27+fireNoise(p*4.04-vec2(7.1,2.4))*.16;
            float r=length(q*vec2(1.05,.89));
            float outside=.47+.37*n+.04*sin(q.y*9.+q.x*5.);
            float silhouette=1.-smoothstep(outside-.13,outside+.075,r);
            if(wisp>.5){
              float curls=pow(clamp((n-.30)*1.6,0.,1.),1.8);
              coverage=silhouette*curls*.82;
              artTint=mix(vTint.rgb*.68,vTint.rgb*1.35,n);
            }else{
              float flame=smoothstep(.22,.69,n+.14*(1.-r));
              float hot=smoothstep(.48,.82,n+.22*(1.-r));
              coverage=silhouette*(.52+.48*flame);
              vec3 shade=mix(vec3(.48,.045,.009),vTint.rgb,.72+.28*flame);
              artTint=mix(shade,core>.5?vec3(3.0,1.88,.78):vec3(2.44,.52,.06),hot*.85);
              // Narrow high-contact center and bright turbulent seams.
              artTint+=vec3(.85,.38,.095)*pow(hot,4.)*max(0.,1.-r);
            }
          } else if(vCore>1.5){
            float d=abs(length(vLocal)-.74);
            coverage=1.-smoothstep(.019,.136,d);
          } else if (vCore < -1.5) {
            float u = vLocal.y * .5 + .5;
            if (vCore < -5.5) coverage = 1.-smoothstep(.23,.94,length(vLocal));
            else if (vCore < -4.5) {
              float tread = .63+.37*smoothstep(.11,.28,abs(fract(u*6.)-.5));
              coverage = tread*(1.-smoothstep(.63,1.,abs(vLocal.x)))*(1.-smoothstep(.78,1.,abs(vLocal.y)));
            } else if (vCore < -3.5) {
              // Irregular, foamy crests. Adjacent samples taper into each other.
              vec2 cell = floor(vec2(vLocal.x*6.,u*27.+vLocal.x*1.7));
              float bubbles = fract((cell.x*.187+cell.y*.331)*(cell.y*.19+cell.x*.151+1.4));
              float swell = sin(13.*u+vLocal.x*.7);
              float d = abs(vLocal.x+.16*swell+.09*bubbles);
              coverage = (.21+.79*bubbles)*(1.-smoothstep(.06,1.-.19*u,d))*(1.-smoothstep(.55,1.,abs(vLocal.y)));
            } else if (vCore < -2.5) {
              coverage = (1.-smoothstep(.19,1.,abs(vLocal.x)))*(.44+.56*u)*(1.-smoothstep(.82,1.,abs(vLocal.y)));
            } else coverage = u * (1. - smoothstep(.0, .26 + .74 * u, abs(vLocal.x)));
          }
          gl_FragColor = vec4(artTint, vTint.a * coverage);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 4;
    const colors = new Float32Array(this.capacity * 3);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage);
    this.particles = Array.from({ length: this.capacity }, () => ({
      alive: false,
      kind: "dust" as ParticleKind,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      scale: 1,
      drift: 0,
    }));
  }

  liveCount(): number {
    return this.population;
  }

  spawn(kind: ParticleKind, x: number, y: number, z: number, count: number, spread = 0.25): void {
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      p.alive = true;
      p.kind = kind;
      p.scale = 1;
      p.x = x + (Math.random() - 0.5) * spread;
      p.y = y + Math.random() * spread * 0.4;
      p.z = z + (Math.random() - 0.5) * spread;
      p.vx = (Math.random() - 0.5) * (kind === "smoke" ? 0.25 : 0.55);
      p.vz = (Math.random() - 0.5) * (kind === "smoke" ? 0.25 : 0.55);
      p.vy = kind === "smoke" ? 0.55 + Math.random() * 0.35 : kind === "fire" || kind === "ember" ? 0.7 + Math.random() * 0.5 : 0.15 + Math.random() * 0.25;
      if (kind === "dust") {
        p.y = Math.min(0.17, y + Math.random() * 0.035);
        p.vx *= 0.4;
        p.vz *= 0.4;
        p.vy = 0.12;
      } else if (kind === "droplet" || kind === "chaff") {
        const angle = Math.random() * Math.PI * 2;
        const speed = (.3 + Math.random() * .54) * (kind === "droplet" ? 1 : .65);
        p.vx = Math.sin(angle) * speed;
        p.vz = Math.cos(angle) * speed;
        p.vy = kind === "droplet" ? 1.15 + Math.random() * .85 : .24 + Math.random() * .5;
      } else if (kind === "heal") {
        p.vy=.80+Math.random()*.38;
        p.vx*=.37; p.vz*=.37;
      } else if (kind === "spark" || kind==="splinter") {
        p.vx *= 2.8;
        p.vz *= 2.8;
        p.vy *= 2;
      }
      p.life = STYLE[kind].life;
    }
  }

  /** One short fixed-point decorative contact flash on the actual native
   * receiving surface. No scatter, motion path or new hit is inferred. */
  crownPoint(kind:"crownContactOuter"|"crownContactCore",x:number,y:number,z:number):void {
    const p=this.alloc();p.alive=true;p.kind=kind;p.x=x;p.y=y;p.z=z;
    p.vx=p.vy=p.vz=0;p.scale=1;p.life=STYLE[kind].life;p.drift=0;
  }

  /** A single-frame tapered blur. Both endpoints are on the same simulated
   * trajectory. No history accumulates behind a stopped or hidden target. */
  trace(head: THREE.Vector3Like, tail: THREE.Vector3Like, pebbled=false): void {
    const p = this.alloc();
    p.alive = true;
    p.kind = pebbled?"pebbleTrace":"trace";
    p.life = p.scale = 1;
    p.x = head.x; p.y = head.y; p.z = head.z;
    p.vx = head.x - tail.x; p.vy = head.y - tail.y; p.vz = head.z - tail.z;
  }

  /** A short-lived path at a confirmed contact or movement step.
   * The endpoints are local samples, never tracked target positions. Only
   * foam can drift outwards as it fades, in tiles per second. */
  ribbon(kind:RibbonKind,x:number,y:number,z:number,X:number,Y:number,Z:number,scale=1,drift=0):void {
    const p=this.alloc();
    p.alive=true;
    p.kind=kind;
    p.x=X;p.y=Y;p.z=Z;
    p.vx=X-x;p.vy=Y-y;p.vz=Z-z;
    p.scale=scale;
    p.drift=drift;
    p.life=STYLE[kind].life;
  }

  /** Throw individual chips in a cone about the impulse. Cosmetic hashes
   * keep the burst stable across replays without touching the game RNG. */
  scatter(kind: ContactKind, x: number, y: number, z: number, dx: number, dz: number,
    count: number, seed: number, force = 1): void {
    let state = (seed ^ (kind.charCodeAt(0) << 21) ^ (kind.charCodeAt(1) << 9) ^ kind.length) >>> 0;
    const roll = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    const cloud = kind === "powder" || kind === "grit" || STYLE[kind].motion==="cloud";
    const direction = Math.atan2(dz, dx);
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const angle = direction + (roll() - .5) * (dx || dz ? 2.95 : Math.PI * 2);
      const speed = (cloud ? .38 + .81 * roll() : 1 + 1.83 * roll()) * force;
      p.alive = true;
      p.kind = kind;
      p.x = x + (roll() - .5) * .10;
      p.z = z + (roll() - .5) * .10;
      p.y = y + roll() * .085;
      p.vx = Math.cos(angle) * speed;
      p.vz = Math.sin(angle) * speed;
      p.vy = cloud ? .12 + roll() * .33 : (roll() * 2.76 - .73) * force;
      if(kind==="spray")p.vy=Math.abs(p.vy)+.94;
      if(kind==="hearthBlessingSilk"||kind==="hearthBlessingThread")p.vy=.17+.12*roll();
      if(kind==="trebuchetStoneFlour")p.vy=.30+.12*roll();
      if(kind==="trebuchetDustCurtain")p.vy=-.27-.10*roll();
      p.scale = (.72 + roll() * .56) * Math.sqrt(force);
      p.life = STYLE[kind].life;
    }
  }

  step(dt: number): void {
    if(!this.population){
      this.mesh.count=0;
      this.mesh.visible=false;
      return;
    }
    // Bound the physics step, but let stale effects expire on slow frames.
    const elapsed = Math.max(0, dt);
    const clamped = Math.min(0.05, elapsed);
    let written = 0;
    const limit=this.population;
    this.population=0;
    const matrix=this.mesh.instanceMatrix.array;
    const colors=this.mesh.instanceColor!.array;
    // Compact into the live prefix while writing the GPU stream. Preserve
    // translucent draw order and reuse retired slots in O(1) on the next
    // burst, without visiting any of the unused reserve.
    for (let i=0;i<limit;i++) {
      const p=this.particles[i]!;
      const trace = p.kind === "trace" || p.kind === "pebbleTrace";
      const style = STYLE[p.kind];
      const ribbon = style.ribbon;
      const chip = p.kind === "wood" || p.kind === "fibre" || p.kind === "fleck" || style.motion==="chip";
      const cloud = p.kind === "grit" || p.kind === "powder" || style.motion==="cloud";
      if (!trace) {
        // Show even a sub-frame tracer once on a slow display. Time jumps
        // and replay resets still flush the pool immediately.
        const fresh=(ribbon || style.motion) && p.life===style.life && elapsed<.49;
        p.life -= fresh ? Math.min(elapsed,.035) : elapsed;
      }
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      const crownPoint=p.kind==="crownContactOuter"||p.kind==="crownContactCore";
      if (!trace && !ribbon && !crownPoint) {
        p.x += p.vx * clamped;
        p.y += p.vy * clamped;
        p.z += p.vz * clamped;
      }
      if (trace) p.alive = false;
      else if (chip) {
        p.vy -= 9.81 * clamped;
        if (p.y <= .034) { p.alive = false; continue; }
      } else if (cloud) {
        const drag = 1 - clamped * 3.4;
        p.vx *= drag; p.vz *= drag;
      } else if (p.kind === "smoke") p.vy += 0.08 * clamped;
      else if (p.kind === "droplet" || p.kind === "chaff") {
        p.vy -= 9.8 * clamped;
        if (p.y < .025) {
          p.alive = false;
          continue;
        }
      } else if(!ribbon&&!crownPoint)p.vy -= (p.kind==="splinter"?4.9:0.35) * clamped;
      if(p.alive){
        const dst=this.population++;
        if (dst!==i) {
          this.particles[i]=this.particles[dst]!;
          this.particles[dst]=p;
        }
      }
      const fade = p.life / style.life;
      const size = style.size * (p.kind === "smoke" ? 1.4 - fade * 0.4 : 0.45 + fade * 0.55);
      // The only non-identity entries consumed by the shader are scale,
      // translation and the line vector. Avoid a fresh transform per mote.
      let sx:number, sy:number;
      if(crownPoint){
        // A compact flare expands during the first fraction of its life,
        // then rises asymmetrically and fades without a persistent decal.
        const age=1-fade, expansion=.72+.40*Math.sin(Math.min(1,age*1.5)*Math.PI*.5);
        sx=style.size*expansion;sy=sx*(p.kind==="crownContactOuter"?1.12:.94);
      } else if(ribbon){
        sx = style.size*p.scale*(ribbon===-4?1.76-.76*fade:ribbon===-3?.5+.5*fade:1);
        sy = 1;
      } else if (trace || chip) {
        sx=trace ? style.size : size * .58 * p.scale;
        sy=size * 1.85 * p.scale;
      } else if (cloud) {
        sx=style.size * p.scale * (1.65 - 1.05 * fade);
        sy=sx*((p.kind==="hearthBlessingSilk"||p.kind==="hearthBlessingThread")?1.52:p.kind==="trebuchetStoneFlour"?.72:p.kind==="trebuchetDustCurtain"?1.12:p.kind==="grit"?.48:.84);
      } else if (p.kind === "dust") {
        sx=style.size * (1.35 - 0.55 * fade); sy=sx*.6;
      } else if (p.kind === "droplet" || p.kind === "chaff" || p.kind === "splinter") {
        sx=size*.78;sy=size*(1.1+.28*Math.abs(p.vy));
      } else sx=sy=Math.max(.02,size);
      const at=written*16, directional=trace || chip || ribbon;
      matrix[at]=sx;matrix[at+5]=sy;
      matrix[at+8]=directional?p.vx:0;
      matrix[at+9]=directional?p.vy:0;
      matrix[at+10]=directional?p.vz:1;
      matrix[at+12]=p.x;matrix[at+13]=p.y;matrix[at+14]=p.z;
      if(ribbon===-4 && p.drift){
        const offset=p.drift*(style.life-p.life)/(Math.hypot(p.vx,p.vz)||1);
        matrix[at+12]=p.x-p.vz*offset;
        matrix[at+14]=p.z+p.vx*offset;
      }
      colors[written*3]=style.color[0];colors[written*3+1]=style.color[1];colors[written*3+2]=style.color[2];
      const edge=p.kind==="hearthBlessingSilk"?5.2:p.kind==="hearthBlessingThread"?5.7:p.kind==="trebuchetStoneFlour"?4.2:p.kind==="trebuchetDustCurtain"?4.7:p.kind==="halo" ? 2 : p.kind==="crownContactOuter" ? 2.5 : p.kind==="crownContactCore" ? 3.1 : p.kind==="crownContactWisp" ? 3.7 : trace ? -2 : chip ? -1 : p.kind === "droplet" ? .66 :
        p.kind === "spark" || p.kind === "ember" || p.kind === "splinter" ? .48 : 0;
      const reveal=p.kind==="crownFracture"?Math.min(1,(1-fade)*4.5):1;
      this.edge.setXY(written,style.opacity*fade*reveal,ribbon??edge);
      written += 1;
    }
    this.mesh.count = written;
    this.mesh.visible = written > 0;
    if (!written) return;
    for (const attr of [this.edge, this.mesh.instanceMatrix, this.mesh.instanceColor]) {
      if (!attr) continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, written * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }

  private alloc(): Particle {
    if (this.population<this.capacity) return this.particles[this.population++]!;
    // Saturation never allocates or waits. Each overflow replaces a
    // different live particle, just as on the original circular queue.
    const fallback=this.particles[this.cursor]!;
    this.cursor=(this.cursor+1)%this.capacity;
    return fallback;
  }
}
