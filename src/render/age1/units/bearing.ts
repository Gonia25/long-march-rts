import * as THREE from "three";

// The shared Hearth skeleton is authored in metres, +Z forward, +X left.
// A guard is wider than a travelling step, with the weapon-side foot back.
const stances = {
  clubman:      { width: .086, lead: .127, sink: .083, lean: .306, turn: -.225 },
  hero_a1:      { width: .105, lead: .114, sink: .031, lean: .081, turn: -.2 },
  trail_scout:  { width: .066, lead: .144, sink: .072, lean: .137, turn: -.294 },
  rock_slinger: { width: .058, lead: .105, sink: .056, lean: .118, turn:  .115 },
  hearth_shaman:{ width: .022, lead: .048, sink: .019, lean: -.036, turn: -.054 },
  civilian:     { width: .037, lead: .072, sink: .037, lean: .083, turn: -.093 },
  civilian_f:   { width: .031, lead: .065, sink: .032, lean: .069, turn:  .061 },
};

const thigh = .44113493, shin = .39166301;
const reach = thigh + shin - .001;
const sides = ["L","R"] as const;

function leg(tracks: Map<string,THREE.KeyframeTrack>, side: "L" | "R") {
  const upper = tracks.get("Thigh"+side+".quaternion");
  const lower = tracks.get("Shin"+side+".quaternion");
  const foot = tracks.get("Foot"+side+".quaternion");
  if (!upper || !lower || !foot) return;
  return {
    sign: side === "L" ? 1 : -1, upper, lower, foot,
    hip: new THREE.Quaternion(), knee: new THREE.Quaternion(), sole: new THREE.Quaternion(),
    ray: new THREE.Vector3(), direction: new THREE.Vector3(), joint: new THREE.Vector3(),
    axis: new THREE.Vector3(), delta: new THREE.Quaternion(),
  };
}

type Leg = NonNullable<ReturnType<typeof leg>>;

// Redirect a segment without rolling it about its long axis.
function aim(chain:Leg, q:THREE.Quaternion, target:THREE.Vector3) {
  chain.axis.set(0,1,0).applyQuaternion(q);
  q.premultiply(chain.delta.setFromUnitVectors(chain.axis,target.normalize()));
}

function plant(chain: Leg, hips: THREE.Quaternion, key: number, bend: number) {
  const {sign, upper, lower, foot, hip, knee, sole, ray, direction, joint, delta} = chain;
  const distance = ray.length();
  direction.copy(ray).divideScalar(distance);
  const along = (thigh*thigh - shin*shin + distance*distance) / (2*distance);
  joint.set(sign*bend,0,1);
  joint.addScaledVector(direction,-joint.dot(direction)).normalize()
    .multiplyScalar(Math.sqrt(Math.max(0,thigh*thigh-along*along))).addScaledVector(direction,along);
  aim(chain,knee,ray.sub(joint));
  aim(chain,hip,joint);
  // Restore the original world rotation at the ankle, including the
  // authored toe roll. The new bend stops at the shin.
  delta.copy(hips).invert().multiply(hip).toArray(upper.values,key);
  hip.invert().multiply(knee).toArray(lower.values,key);
  knee.invert().multiply(sole).toArray(foot.values,key);
}

/** Adopt a fighting guard in the source keys once, before baking the VAT.
 * No extra rows, per-unit skeletons, changes to time or distance travelled.
 * Occupations, carrying, casts and falls keep their original takes. */
export function refineBearing(animations: THREE.AnimationClip[], role: string): void {
  if (!Object.hasOwn(stances,role)) return;
  const stance = stances[role as keyof typeof stances];
  const melee = role === "clubman" || role === "trail_scout" || role === "hero_a1";
  const fighter = melee || role === "rock_slinger";
  const angles = new THREE.Euler(), delta = new THREE.Quaternion();
  const rotation = (x:number, y=0, z=0) => delta.setFromEuler(angles.set(x,y,z,"YXZ"));
  const shoulder = new THREE.Quaternion(), local = new THREE.Quaternion();
  const hips = new THREE.Quaternion(), q = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  for (const clip of animations) {
    const run = clip.name === "run", travelling = run || clip.name === "walk";
    const strike = melee && clip.name === "attack";
    if (!travelling && !strike && clip.name !== "idle") continue;
    const restingKing = role === "hero_a1" && !travelling && !strike;
    const pose = restingKing
      ? { width: .112, lead: .121, sink: .026, lean: .055, turn: -.101 }
      : stance;
    const tracks = new Map(clip.tracks.map(track => [track.name,track]));
    const root = tracks.get("Hips.position"), pelvis = tracks.get("Hips.quaternion");
    const left = leg(tracks,"L"), right = leg(tracks,"R");
    if (!root || !pelvis || !left || !right) continue;
    const legs = [left,right];
    // The authored takes use one clock across the body. Leave unrelated
    // or independently resampled rigs alone.
    const count = root.times.length;
    if (count < 2 || clip.tracks.some(track => track.times.length !== count ||
      track.times.some((time,i) => time !== root.times[i]))) continue;
    // glTF can share accessors between clips. Edit only these local arrays.
    for (const track of clip.tracks) track.values = track.values.slice();
    for (let frame=0; frame<count; ++frame) {
      const key = frame*4, phase = frame/(count-1);
      const support = Math.sin(phase*Math.PI*2), arc = Math.cos(phase*Math.PI*2);
      const smooth = THREE.MathUtils.smoothstep;
      // The weapon is free to take its authored path through the hit.
      const guard = strike ? 1-smooth(phase,.035,.43) + smooth(phase,.65,1) : 1;
      const width = pose.width * (travelling ? (run ? .34 : .54) : 1);
      const lead = travelling ? 0 : pose.lead;
      // The attack already steps forward. Blend out most of the stagger
      // only while that foot is airborne, then hold it through impact.
      const step = strike ? smooth(phase,.125,.375)-smooth(phase,.6875,1) : 0;
      const shift = travelling ? support*(fighter ? .014 : .007) : pose.width*guard*(.29 + (strike ? 0 : .20*support));
      let drop = pose.sink * (travelling ? (run ? .19 : .31) : strike ? .54*guard : 1);
      hips.fromArray(pelvis.values,key);
      for (const l of legs) {
        l.hip.fromArray(l.upper.values,key).premultiply(hips);
        l.knee.fromArray(l.lower.values,key).premultiply(l.hip);
        l.sole.fromArray(l.foot.values,key).premultiply(l.knee);
        if (restingKing && l === right) l.sole.premultiply(rotation(0,-.513));
        // Preserve the authored ankle paths on each support interval.
        l.ray.set(0,thigh,0).applyQuaternion(l.hip)
          .add(axis.set(0,shin,0).applyQuaternion(l.knee));
        l.ray.x += (l.sign > 0 ? width*(1-.56*step) : -width) - shift;
        l.ray.z += l.sign > 0 ? lead*(1-.76*step) : -lead;
        const {x,y,z} = l.ray;
        drop = Math.max(drop,-y-Math.sqrt(Math.max(0,reach*reach-x*x-z*z)));
      }
      root.values[frame*3] = root.values[frame*3]! + shift;
      root.values[frame*3+1] = root.values[frame*3+1]! - drop;
      for (const l of legs) {
        l.ray.y += drop;
        plant(l,hips,key,travelling ? .29 : fighter ? .57 : .4);
      }

      const lean = pose.lean * (travelling ? .51 : strike ? .47*guard : 1+.16*support);
      const turn = travelling ? .068*arc : pose.turn * (strike ? .51*guard : 1);
      const roll = travelling ? -.044*support : -.036*guard;
      function turnJoint(bone:string, delta:THREE.Quaternion) {
        const track = tracks.get(bone+".quaternion");
        if (track) q.fromArray(track.values,key).premultiply(delta).toArray(track.values,key);
      }
      turnJoint("Spine", rotation(.58*lean,.36*turn,.44*roll));
      turnJoint("Chest", rotation(.42*lean,.64*turn,.56*roll));
      // Hold the gaze up as the shoulders advance. Preserve the individual
      // glances, breathing and follow-through already in the performance.
      const focus = strike ? smooth(phase,.29,.5) - smooth(phase,.53,.80) : 0;
      const gaze = strike ? .079*guard + .165*focus : travelling ? .155 : restingKing ? .222 : fighter ? .228 : .177;
      turnJoint("Head", rotation(-lean-gaze,restingKing ? .26 : -.90*turn,-.73*roll));
      if (role === "clubman" && !strike) {
        // Bring the free fist up and present the club ahead of the hip.
        // Convert from chest space through the mirrored bind shoulders.
        for (const side of sides) {
          const sign = side === "L" ? 1 : -1;
          shoulder.set(-.529361,-.499137*sign,-.499137*sign,.470639).normalize();
          const upper = tracks.get("UpperArm"+side+".quaternion");
          if (!upper) continue;
          const lift = travelling ? -.8*lean : -lean-.13;
          // Alternate between a high close guard and a lower one at reach.
          // Each actor follows its own phase of the existing breathing cycle.
          const curl = side === "L" ? (travelling ? -.41 : -1.02+.22*arc) : (travelling ? -.21 : -.29-.27*arc);
          turnJoint("UpperArm"+side, local.copy(shoulder).invert().multiply(rotation(lift)).multiply(shoulder));
          shoulder.multiply(q.fromArray(upper.values,key));
          const elbow = rotation(curl,travelling ? 0 : side === "L" ? -.42 : .35-.18*arc-.11*support);
          turnJoint("Forearm"+side,local.copy(shoulder).invert().multiply(elbow).multiply(shoulder));
          // Rotate around the forearm rather than moving the weapon out
          // of the gripping hand. The club clears the neighbouring file.
          if (side === "R") {
            const arm = tracks.get("ForearmR.quaternion");
            if (arm) q.fromArray(arm.values,key).multiply(rotation(0,travelling ? -.48 : -1.11-.13*arc)).toArray(arm.values,key);
          }
        }
      }
    }
  }
}

/** A second guard for squads. Leave the foot solve and hand sockets
 * alone. Shift weight over the lead knee, turn the ribs into the guard,
 * and periodically search the horizon between breaths. */
export function watchfulGuard(idle:THREE.AnimationClip, role:string):THREE.AnimationClip {
  const copy=idle.clone(), club=role==="clubman", scout=role==="trail_scout";
  const channels=new Map(copy.tracks.map(t=>[t.name,t]));
  const q=new THREE.Quaternion(), delta=new THREE.Quaternion(), euler=new THREE.Euler();
  const chest=channels.get("Chest.quaternion")!;
  for (let f=0;f<chest.times.length;f++) {
    const t=2*Math.PI*f/(chest.times.length-1);
    const rise=Math.cos(t), breathe=Math.sin(t);
    const look=Math.max(0,rise)**3;
    const turn=club?.31:scout?.35:-.271;
    function rotate(part:string,x:number,y:number,z:number) {
      const track=channels.get(part+".quaternion");
      if(!track) return;
      delta.setFromEuler(euler.set(x,y,z,"YXZ"));
      q.fromArray(track.values,f*4).premultiply(delta).toArray(track.values,f*4);
    }
    rotate("Spine",club?-.103:.064,.37*turn,-.02);
    rotate("Chest",.047*breathe,.63*turn+.05*rise,.069);
    rotate("Head",club?.09:-.04,-turn+.26*look-.054*breathe,-.049);
    // Both hands stay on the scout's shaft. The clubman presents
    // the free fist first, with the striking arm out to the side.
    if(club) {
      rotate("UpperArmL",-.19,.051,.065);
      rotate("UpperArmR",.31+.103*breathe,-.13,-.26);
      rotate("ForearmR",.034,-.65+.12*rise,.057);
    } else if (!scout) {
      rotate("UpperArmR",-.24,.024,-.24-.046*rise);
      rotate("UpperArmL",-.24-.091*breathe,.079,.016);
    }
  }
  return copy;
}
