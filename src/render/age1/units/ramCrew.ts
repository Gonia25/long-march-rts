import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { operatorBody, operatorHead, operatorLimbs } from "./ramOperator";

const up = new THREE.Vector3(0, 1, 0);
const { sin, cos, PI, sqrt, hypot } = Math;
const clamp = THREE.MathUtils.clamp;

// Work only at kit creation. The two pushers bake into the cart's existing
// vertex textures and draw in its single batch at every distance.
export function rigCrew(root: THREE.Group, clips: THREE.AnimationClip[]): void {
  for (const side of [-1, 1]) {
    const crew = new THREE.Group();
    const name = side < 0 ? "Port" : "Starboard";
    crew.name = name;
    crew.position.x = side * .435;
    root.add(crew);
    const skin = side<0?0xa46041:0xb8754e, hair = side<0?0x261915:0x40281e;
    const hide = side < 0 ? 0x72462d : 0x583928;
    function shape(parent: THREE.Group, geometry: THREE.BufferGeometry, color: number) {
      const paint = new THREE.MeshBasicMaterial({ color, vertexColors:geometry.hasAttribute("color") });
      paint.name = color === 0xffffff ? "team_color" : color === skin ? "ram_skin"
        : color === hair ? "ram_hair" : "ram_hide";
      const mesh = new THREE.Mesh(geometry, paint);
      parent.add(mesh);
      return mesh;
    }
    const torso = new THREE.Group();
    crew.add(torso);
    const {back,wrap,strap} = operatorBody(side);
    shape(torso,back,skin).name = name+"Back";
    shape(torso,wrap,hide).name = name+"Wrap";
    shape(torso,strap,0xffffff).name = name+"Strap";
    const head = new THREE.Group();
    torso.add(head);
    head.position.set(0,.398,.037);
    const skull = operatorHead(side);
    shape(head,skull.face,skin).name = name+"Face";
    shape(head,skull.hair,hair).name = name+"Hair";
    shape(head,skull.beard,hair).name = name+"Beard";
    const limbs = [-1,1].map(sign => {
      const parts = operatorLimbs();
      // A smooth, untextured grip needs six animated points instead of
      // duplicating the same poles for all eight facets.
      const grip = new THREE.OctahedronGeometry(.069).deleteAttribute("normal").deleteAttribute("uv");
      const palm = mergeVertices(grip);
      palm.scale(.903,.918,.913);
      palm.computeVertexNormals();
      const hand = shape(crew,palm,skin);
      return {
        sign,hand,foot:shape(crew,parts.foot,0x493227),
        upper:shape(crew,parts.shoulder,skin),arm:shape(crew,parts.forearm,skin),
        thigh:shape(crew,parts.thigh,hide),shin:shape(crew,parts.shin,0x925e3b),
      };
    });
    const joints = [torso, head, ...limbs.flatMap(l => [l.upper,l.arm,l.thigh,l.shin,l.foot,l.hand])];
    for (const [i, joint] of joints.entries()) joint.name = name + "Joint" + i;

    // In the forward plane, bend each pair of equal-length links toward
    // the knee or away from the elbow. Endpoints stay on the handle/ground.
    const delta = new THREE.Vector3();
    function link(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
      delta.subVectors(b,a);
      mesh.position.lerpVectors(a,b,.5);
      mesh.scale.y = delta.length() + .018;
      mesh.quaternion.setFromUnitVectors(up,delta.normalize());
    }
    function bend(a: THREE.Vector3, b: THREE.Vector3, len: number) {
      const mid = new THREE.Vector3().lerpVectors(a,b,.5);
      const y = b.y-a.y, z = b.z-a.z;
      const amount = Math.sign(len)*sqrt(Math.max(0,len*len-.25*a.distanceToSquared(b))) / Math.max(.001,hypot(y,z));
      mid.z -= y * amount;
      mid.y += z * amount;
      return mid;
    }

    for (const clip of clips) {
      const count = clip.name === "walk" ? 12 : 16;
      const times = Array.from({length:count+1},(_,i)=>i/count);
      const poses = joints.map(() => ({p:[] as number[], q:[] as number[], s:[] as number[]}));
      // Read the cart's authored strokes directly. Recoil travels through the
      // handle to two braced shoulders, one fractionally later than the other.
      const track = (path:string) => clip.tracks.find(c => c.name === path);
      const stroke = track("Piston.position[z]");
      const handle = track("Handle.position[z]");
      const chassis = track("Chassis.position[z]");
      const rise = track("Chassis.position[y]");
      const at = (channel: THREE.KeyframeTrack | undefined, t: number) => {
        if (!channel) return 0;
        let i = 1;
        while (i < channel.times.length-1 && channel.times[i]! < t) i++;
        const a = channel.times[i-1]!, b = channel.times[i]!;
        return THREE.MathUtils.lerp(channel.values[i-1]!, channel.values[i]!, (t-a)/(b-a));
      };
      for (const t of times) {
        const phase = (t + (side===1 ? .31 : 0)) % 1;
        const walking = clip.name === "walk";
        const fall = clip.name === "death" ? THREE.MathUtils.smoothstep(t,.08,.69 + side*.055) : 0;
        const sway = walking ? .025*sin(2*PI*phase) : 0;
        const push = at(stroke,Math.max(0,t - (side===1 ? .033 : .012)));
        const load = Math.max(0,-push);
        const effort = walking ? .032*cos(4*PI*phase) : .012*sin(2*PI*t+side);
        // Brace on the bar before the load arrives. Keep the original
        // collapse at the end of the death clip.
        const brace = (walking ? .203 : .131) * (1-fall);
        const pitch = .32 + brace + .43*push - .12*load - 1.71*fall;
        torso.position.set(sway,.599 - .13*load + effort - .432*fall,
          -1.294 + .39*push + .43*at(chassis,t) - .27*fall);
        torso.rotation.set(pitch,0,-2*sway+.31*side*fall);
        head.rotation.set(-.59*pitch+.12*load,-.083*side,.57*sway);
        // Hands follow the handle itself, including when only the hanging
        // beam sways at rest. Release it as the chassis comes apart.
        const travel = clip.name === "death" ? .5*at(stroke,t) : at(handle,t);
        for (const {sign,hand,foot,upper,arm,thigh,shin} of limbs) {
          const grip = new THREE.Vector3(.117*sign, .724+at(rise,t)-.56*fall,
            -.968+at(chassis,t)+travel-.78*fall);
          hand.position.copy(grip);
          const shoulder = new THREE.Vector3(.166*sign,.257,-.007).applyQuaternion(torso.quaternion).add(torso.position);
          const elbow = bend(shoulder,grip,-.22);
          elbow.x += sign*.046;
          link(upper,shoulder,elbow);
          link(arm,elbow,grip);
          const q = (phase + (sign<0 ? .5 : 0))%1;
          const lift = walking ? clamp((q-.5)*2,0,1) : 0;
          const stride = walking ? .5*PI*(.25-q+lift*lift*(3-2*lift)) : sign*.16*side;
          const ankle = new THREE.Vector3(.086*sign,.047+.137*sin(PI*lift)**2,
            -1.375 + stride + .21*fall);
          const hip = torso.position.clone();
          hip.x += .077*sign;
          const knee = bend(hip,ankle,.341);
          link(thigh,hip,knee);
          link(shin,knee,ankle);
          foot.position.copy(ankle);
          foot.position.z += .037;
          foot.rotation.x = .35*sin(2*PI*lift);
        }
        joints.forEach((joint,i) => {
          const pose = poses[i]!;
          pose.p.push(...joint.position.toArray());
          pose.q.push(...joint.quaternion.toArray());
          pose.s.push(...joint.scale.toArray());
        });
      }
      joints.forEach((joint,i) => {
        const pose = poses[i]!;
        clip.tracks.push(new THREE.VectorKeyframeTrack(joint.name+".position",times,pose.p),
          new THREE.QuaternionKeyframeTrack(joint.name+".quaternion",times,pose.q),
          new THREE.VectorKeyframeTrack(joint.name+".scale",times,pose.s));
      });
    }
  }
}
