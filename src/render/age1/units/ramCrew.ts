import * as THREE from "three";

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
    const skin = side < 0 ? 0xac6c49 : 0xc58b61;
    const hair = side < 0 ? 0x35251f : 0x563628;
    const hide = side < 0 ? 0x805231 : 0x61452b;
    function shape(parent: THREE.Group, geometry: THREE.BufferGeometry, color: number) {
      const paint = new THREE.MeshBasicMaterial({ color });
      paint.name = color === 0xffffff ? "team_color" : color === skin ? "ram_skin"
        : color === hair ? "ram_hair" : "ram_hide";
      const mesh = new THREE.Mesh(geometry, paint);
      parent.add(mesh);
      return mesh;
    }
    const torso = new THREE.Group();
    crew.add(torso);
    shape(torso, new THREE.CylinderGeometry(.161, .112, .334, 6), hide).position.y = .148;
    shape(torso, new THREE.CylinderGeometry(.166, .149, .079, 6, 1, true), 0xffffff).position.y = .243;
    shape(torso, new THREE.CylinderGeometry(.123, .155, .132, 6, 1, true), 0x423226).position.y = .012;
    const head = new THREE.Group();
    torso.add(head);
    head.position.set(0, .392, .036);
    shape(head, new THREE.CylinderGeometry(.107,.072,.172,6), skin).position.z = .01;
    shape(head, new THREE.CylinderGeometry(.074,.126,.099,6), hair).position.set(0,.081,-.018);
    shape(head, new THREE.CylinderGeometry(.133,.121,.058,6,1,true), 0xffffff).position.y = .045;
    // A broad dyed shoulder wrap reads from overhead when the shelter
    // hides the tunic. Match the headband and the cart's bindings.
    shape(head, new THREE.OctahedronGeometry(.039), skin).position.set(0,-.003,.106);
    shape(torso, new THREE.CylinderGeometry(.107,.201,.095,6,1,true), 0xffffff).position.y = .317;
    const limbs = [-1,1].map(sign => {
      function limb(color: number, radius: number) {
        return shape(crew, new THREE.CylinderGeometry(radius*.74, radius, 1, 4, 1, true), color);
      }
      const hand = shape(crew, new THREE.OctahedronGeometry(.069), skin);
      const foot = shape(crew, new THREE.BoxGeometry(.109,.089,.184), 0x432d21);
      return {sign, hand, foot, upper:limb(skin,.058), arm:limb(skin,.049),
        thigh:limb(hide,.091), shin:limb(0x71432b,.067)};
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
        const pitch = .32 + .43*push - .12*load - 1.71*fall;
        torso.position.set(sway,.599 - .13*load + effort - .432*fall,
          -1.294 + .39*push + .43*at(chassis,t) - .27*fall);
        torso.rotation.set(pitch,0,-2*sway+.31*side*fall);
        head.rotation.x = -.59*pitch + .12*load;
        for (const {sign,hand,foot,upper,arm,thigh,shin} of limbs) {
          const grip = new THREE.Vector3(.117*sign, .724+at(rise,t)-.56*fall,
            -.968+at(chassis,t)+.5*at(stroke,t)-.78*fall);
          hand.position.copy(grip);
          const shoulder = new THREE.Vector3(.14*sign,.257,0).applyQuaternion(torso.quaternion).add(torso.position);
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
