/**
 * Author movement, occupations, melee strikes and healing directly on the
 * project's 19-joint rigs. Run from the repository root with
 *   node tools/hearth-actions.mjs
 * after npm ci. An optional source and destination directory allow checking
 * against the previous character files. The generated GLBs require no solver
 * at runtime. Coordinate convention: floor Y=0, forward +Z, left +X.
 */
import { NodeIO, Logger } from "@gltf-transform/core";
import { dedup, prune } from "@gltf-transform/functions";
import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";

const source = process.argv[2] ?? "public/assets/age1/units";
const output = process.argv[3] ?? source;
const io = new NodeIO();
const v = (...a) => new Vector3(...a);
const rot = (x, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, "YXZ"));
const position = (bone) => bone.getWorldPosition(v());
const rotation = (bone) => bone.getWorldQuaternion(new Quaternion());
const setWorld = (bone, q) => bone.quaternion.copy(rotation(bone.parent).invert().multiply(q));
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const ease = t => t * t * (3 - 2 * t);
const ramp = (t, a, b) => ease(clamp((t-a)/(b-a), 0, 1));
const pulse = (t, from, peak, end) => ramp(t, from, peak) - ramp(t, peak, end);
const mid = 9/16; // Work impacts are sampled on this frame by the game.

// Point a bone along the desired limb segment while retaining its bind roll.
function aim(bone, localAxis, destination) {
  const q = rotation(bone);
  const original = localAxis.clone().normalize().applyQuaternion(q);
  const target = destination.clone().sub(position(bone)).normalize();
  setWorld(bone, new Quaternion().setFromUnitVectors(original, target).multiply(q));
}

// Two-link IK with a pole in body space. Keep the elbow just shy of lock at
// maximum reach. The same solver plants both feet under load with splayed knees.
function limb(upper, lower, end, target, pole) {
  const a = lower.position.length(), b = end.position.length();
  const start = position(upper);
  const ray = target.clone().sub(start);
  const len = clamp(ray.length(), Math.abs(a-b) + .002, a+b-.001);
  ray.normalize();
  const along = (a*a - b*b + len*len)/(2*len);
  const height = Math.sqrt(Math.max(0, a*a-along*along));
  const hinge = pole.addScaledVector(ray, -pole.dot(ray)).normalize();
  const joint = start.clone().addScaledVector(ray, along).addScaledVector(hinge, height);
  aim(upper, lower.position, joint);
  aim(lower, end.position, start.addScaledVector(ray, len));
}

function makeRig(doc) {
  const nodes = doc.getRoot().listNodes();
  const rig = Object.fromEntries(nodes.map(n => [n.getName(), new Object3D()]));
  for (const n of nodes) {
    const bone = rig[n.getName()];
    // The source bind pose is JSON, while animation keys are Float32.
    // Match their precision before solving, including on an in-place rebuild.
    bone.position.fromArray(n.getTranslation().map(Math.fround));
    bone.quaternion.fromArray(n.getRotation().map(Math.fround));
    for (const child of n.listChildren()) bone.add(rig[child.getName()]);
  }
  // Start every frame on the same anatomical pose so there is no accumulated
  // twist and the loop closes exactly, including the shoulder and wrist roll.
  const idle = doc.getRoot().listAnimations().find(a => a.getName() === "idle");
  for (const c of idle.listChannels()) {
    const property = c.getTargetPath() === "rotation" ? "quaternion" : "position";
    rig[c.getTargetNode().getName()][property].fromArray(c.getSampler().getOutput().getElement(0, []));
  }
  const neutral = nodes.map(n => {
    const bone = rig[n.getName()];
    return { bone, position: bone.position.clone(), rotation: bone.quaternion.clone() };
  });
  const reset = () => {
    for (const key of neutral) {
      key.bone.position.copy(key.position);
      key.bone.quaternion.copy(key.rotation);
      key.bone.scale.setScalar(1);
    }
  };
  const feet = ["L","R"].map(side => {
    const foot = rig["Foot"+side];
    return { side, foot, target:position(foot), orientation:rotation(foot) };
  });
  const stance = (height, forward, lean, twist, shift = 0, glance = 0) => {
    rig.Hips.position.set(shift, height, forward);
    rig.Hips.quaternion.copy(rot(lean * .27, twist * .14));
    rig.Spine.quaternion.copy(rot(lean * .39, twist * .36));
    rig.Chest.quaternion.copy(rot(lean * .34, twist * .50, -.9 * shift));
    rig.Head.quaternion.copy(rot(-.32 * lean, glance - twist * .56));
    for (const {side, foot, target, orientation} of feet) {
      limb(rig["Thigh"+side], rig["Shin"+side], foot, target, v(side === "L" ? .43 : -.43, 0, 1));
      setWorld(foot, orientation);
    }
  };
  const hand = (side, x, y, z, elbow = .65) => {
    const wrist = rig["Hand"+side];
    limb(rig["UpperArm"+side], rig["Forearm"+side], wrist, v(x,y,z),
      v(side === "L" ? elbow : -elbow, -.72, -.82));
  };
  // Plant the lead foot before contact, then step back into the guard.
  const lunge = (t, length) => {
    const { foot, target, orientation } = feet[0];
    const lift = pulse(t, .105,.23,.38) + pulse(t,.68,.83,.98);
    const plant = ramp(t,.115,.38) - ramp(t,.68,.98);
    const point = target.clone().add(v(.024*plant, .059*lift, length*plant));
    limb(rig.ThighL, rig.ShinL, foot, point, v(.43,0,1));
    setWorld(foot,orientation);
  };
  // Define the angle of the stone head and the cutting edge independently of
  // the wrist. A draw angle of zero points the haft forward, edge down.
  const axe = (angle, yaw, size) => {
    const y = v(Math.sin(yaw) * Math.cos(angle), Math.sin(angle), Math.cos(yaw) * Math.cos(angle));
    const x = v(Math.sin(yaw) * Math.sin(angle), -Math.cos(angle), Math.cos(yaw) * Math.sin(angle));
    setWorld(rig.ToolPivot, new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,v().crossVectors(x,y))));
    rig.ToolPivot.scale.setScalar(size);
  };
  return { rig, feet, reset, stance, hand, axe, lunge };
}

function workerTakes(body, female) {
  const {rig, stance, hand, axe, lunge} = body;
  const reach = female ? .027 : 0;
  return {
    carry_idle(t) {
      // Shift the weight over the heels at a blocked doorway. A shallow
      // two-handed lift resettles the load without spilling the full pail.
      const shift = .044*Math.sin(tau*(t%1));
      const lift = pulse(t,.18,.39,.78);
      const tuck = pulse(t,.39,.65,.95);
      stance(.872+.017*lift-.014*tuck, -.045, .184-.04*lift, .041*lift, shift, -.182*tuck);
      for (const sign of [-1,1]) {
        hand(sign<0 ? "R" : "L", sign*.308+shift*.78,
          1.038+.063*lift-.012*tuck, .413-.044*tuck-.013*sign*lift,.62);
      }
      rig.ToolPivot.scale.setScalar(.001);
    },
    attack(t) {
      // Both workers have a short haft. Step in and turn the shoulder to
      // reach the target. Each makes a different cut through the same mark.
      const wind = pulse(t,.015,female ? .25 : .305,.50);
      const cut = pulse(t,.278,.50,.96);
      const follow = pulse(t,.5,.634,.91);
      const high = female ? .62 : 1;
      stance(.92+.017*wind-.107*cut, -.043*wind+.125*cut, .18-.263*wind+.321*cut,
        -.522*wind+.448*cut+.32*follow, -.066*wind+.059*cut);
      lunge(t,.236);
      hand("L",.255+.24*cut,1.121+.144*wind-.104*cut,.313+.194*wind-.307*cut);
      hand("R",-.39-(female ? .279 : .132)*wind+.286*cut+.256*follow,
        1.074+.731*high*wind+.072*cut-.246*follow, .284-.193*wind+.576*cut-.145*follow);
      axe(.401+1.673*high*wind-.31*cut-.688*follow,
        -.718-.61*(1-high)*wind+.96*cut+.567*follow,1);
    },
    water(t) {
      // Both palms go down together. Shift weight back over the heels at the
      // basin, then pull the vessel inward before lifting it to the chest.
      const dip = pulse(t, .07, mid, .96);
      const extend = pulse(t, .05, .45, .90);
      stance(.927 - .483*dip, -.16*dip, .22 + 1.185*dip, -.035 + .07*extend);
      for (const side of ["L","R"]) {
        hand(side, (side==="L" ? 1 : -1)*(.304 + reach), 1.065 - .948*dip, .40+.243*extend);
      }
      rig.ToolPivot.scale.setScalar(.001);
    },
    chop(t) {
      // Hook the blade into a trunk at waist height. The shoulder turns
      // before the wrist, which straightens at the moment of impact.
      const wind = pulse(t, 0, .28, mid), cut = pulse(t, .28, mid, .99);
      const draw = pulse(t, mid, .74, .96);
      stance(.923+.022*wind-.088*cut, -.043*wind+.047*cut, .18-.08*wind+.294*cut,
        -.56*wind+.46*cut, -.075*wind+.053*cut);
      hand("L", .27 + .06*cut, 1.022 + .174*wind, .33+.164*wind-.159*cut);
      hand("R", -.352-.266*wind+.194*cut, 1.116+.26*wind-.11*cut,
        .34-.34*wind+.432*cut-.13*draw);
      axe(.632+.501*wind-.698*cut+.078*draw, -.361-.937*wind+.534*cut, 1);
    },
    gather(t) {
      // Reach past the opposite palm to pick the berries, then deposit a
      // handful into it. The left arm stays forward to support the branch.
      const pick = pulse(t, .04, .46, .83);
      const pass = pulse(t, .59, .84, 1);
      const lift = pulse(t, .49, .68, .87);
      stance(.935 - .132*pick, -.065*pick, .32+.50*pick, .36*pick-.18*pass, -.04*pick, -.11*pick);
      hand("L", .203, .96 - .235*pick, .437 + .164*pick);
      hand("R", -.216 + .287*pass, .97 - .448*pick + .16*lift + .081*pass, .35 + .47*pick + .107*pass);
      rig.ToolPivot.scale.setScalar(.001);
    },
    hunt(t) {
      // Crouch beside the quarry and draw the short edge across the hide.
      const cut = pulse(t, .29, mid, .99);
      const draw = pulse(t, .52, .75, .99);
      const wind = pulse(t, .01, .28, .53);
      stance(.69 - .091*cut, -.106 + .053*cut, .87 + .155*cut - .205*wind,
        .21*cut - .27*wind, -.032*cut);
      hand("L", .229, .487 - .103*cut, .65 + .066*cut);
      hand("R", -.288+.148*cut, .601+.208*wind-.187*cut, .52+.206*cut-.13*draw);
      axe(.19 + .92*wind - .52*cut, .24 - .26*draw, .68);
    },
    mine(t) {
      const wind = pulse(t, .01, .31, .55), strike = pulse(t, .31, mid, 1);
      const recoil = pulse(t, mid, .68, .95);
      stance(.92 + .023*wind - .155*strike, -.051*wind, .24 - .36*wind + .56*strike,
        .33*strike - .44*wind, -.033*wind + .046*strike);
      hand("L", .308 + .08*strike, 1.034 + .155*wind - .207*strike, .34 + .077*wind);
      hand("R", -.321 - .16*wind, 1.029 + .62*wind - .434*strike + .056*recoil,
        .34 + .271*strike - .142*wind);
      axe(.482 + 1.677*wind - 1.104*strike + .15*recoil, -.28*wind+.123*strike, 1);
    },
    build(t) {
      // Shorter, forward-facing hammer arc, using a close grip.
      const wind = pulse(t, 0, .34, mid), blow = pulse(t, .34, mid, .96);
      const rebound = pulse(t, mid, .67, .84);
      stance(.929 - .05*blow, .015, .27 + .143*blow, .074 + .21*blow - .164*wind);
      hand("L", .226, 1.033-.071*blow, .571+.066*blow);
      hand("R", -.298, 1.13 + .374*wind - .22*blow + .035*rebound, .414 + .195*blow -.11*wind);
      axe(.68 + 1.07*wind - .769*blow + .19*rebound, .033, .79);
    }
  };
}

function clubStrike({rig, stance, hand, lunge}) {
  return {
    attack(t) {
      // The club rises behind the shoulder, then accelerates into a long
      // diagonal swing. Hold the forward contact on the damage frame and
      // recover across the chest rather than stopping at the feet.
      const wind = pulse(t, .01, .28, .50);
      const hit = pulse(t, .255, .50, .98);
      const through = pulse(t, .46, .64, .89);
      stance(.917 + .021*wind - .113*hit, .04*hit - .051*wind, .17-.315*wind+.352*hit,
        -.45*wind+.38*hit+.202*through, -.064*wind+.057*hit);
      lunge(t,.174);
      hand("L", .284+.162*hit, 1.122+.234*wind-.134*hit, .32+.185*wind-.385*hit);
      hand("R", -.386-.15*wind+.283*hit+.19*through,
        1.045+.744*wind+.028*hit-.238*through, .29-.26*wind+.51*hit-.095*through, .81);
      const angle = .62 + 1.73*wind - .64*hit - .43*through;
      const yaw = -.37 + .422*hit + .31*through;
      setWorld(rig.WarClub, rot(Math.PI/2-angle, yaw));
    }
  };
}

function thrust({rig, stance, hand, lunge}) {
  return {
    attack(t) {
      // Support the haft with the leading hand. Its direction is always
      // defined by the two actual grips, even at full extension.
      const draw = pulse(t,.006,.298,.492);
      const drive = pulse(t,.31,.50,.83);
      const withdraw = pulse(t,.516,.716,.965);
      stance(.909-.07*draw-.103*drive, -.105*draw+.172*drive,
        .235-.125*draw+.242*drive, -.208-.485*draw-.132*drive, -.053*draw+.013*drive);
      lunge(t,.32);
      hand("R",-.418-.093*draw+.187*drive, 1.036+.095*draw+.052*drive-.084*withdraw,
        .256-.403*draw+.181*drive-.082*withdraw);
      hand("L",.146-.172*draw-.281*drive,1.191-.068*draw-.104*drive,
        .51-.119*draw+.35*drive);
      const grip = rig.HandL.localToWorld(v(0,.05,0));
      const axis = grip.sub(position(rig.ToolPivot)).normalize();
      const pitch = Math.acos(clamp(axis.y,-1,1));
      setWorld(rig.ToolPivot, rot(pitch, Math.atan2(axis.x,axis.z)).multiply(rot(0,-.162+.31*drive)));
    },
  };
}

function maceStrike({rig, stance, hand, lunge}) {
  return {
    attack(t) {
      // The stone mace clears the crown on the right, accelerates over
      // the shoulder and rebounds after driving down in front of the lead foot.
      const draw = pulse(t,.01,.305,.50);
      const hit = pulse(t,.295,.50,.984);
      const low = pulse(t,.50,.62,.822);
      const rebound = pulse(t,.633,.797,1);
      stance(.927+.015*draw-.139*hit, -.072*draw+.091*hit,
        .115-.293*draw+.418*hit, -.442*draw+.362*hit+.094*low, -.049*draw+.061*hit);
      lunge(t,.218);
      hand("L",.30+.15*hit,1.133+.315*draw-.162*hit,.39+.134*draw-.245*hit);
      hand("R",-.451-.139*draw+.323*hit+.15*low,
        1.196+.568*draw-.053*hit-.341*low+.054*rebound,
        .285-.233*draw+.583*hit-.123*low,.91);
      const pitch = .787-1.534*draw+.799*hit+.64*low-.258*rebound;
      setWorld(rig.ToolPivot,rot(pitch, -.738+.898*hit+.215*low+.707*draw, .341*draw));
    },
  };
}

function blessing({rig, stance, hand}) {
  return {
    heal(t) {
      // Open the left arm toward the patient. The staff remains upright
      // and the free hand traces a high arc before the bow.
      const raise = pulse(t, .01, .32, .86);
      const offer = pulse(t, .33, .62, 1);
      const bow = pulse(t, .53, .78, 1);
      stance(.925+.023*raise-.076*bow, .043*bow, .136-.215*raise+.39*bow,
        -.18*offer, -.036*raise);
      hand("L", .242+.31*raise-.151*offer, 1.092+.682*raise-.039*offer, .33+.335*offer-.126*raise);
      hand("R", -.487-.128*raise, 1.098+.151*raise-.034*bow, .24+.095*raise);
      setWorld(rig.ToolPivot, rot(.054+.16*offer, .33*raise, .103+.172*raise));
    }
  };
}

// One complete cycle in bind-space meters. Each foot stays on a particular
// patch of ground during the support phase. As the heel lifts, the contact
// point rolls forward to the ball of the foot before that leg swings free.
const strides = { walk: 1.84, run: 2.44, carry: 1.68 };
const tau = Math.PI * 2;

function travel({rig, feet, hand, axe}, id, type, time) {
  const running = type === "run", loaded = type === "carry";
  const length = strides[type];
  const t = time % 1;
  const phase = tau * t;
  const forward = Math.cos(phase);
  const support = Math.sin(phase);
  const swing = Math.cos(phase - .16);
  const bob = running ? -.05*Math.sin(phase*2) : -.04*Math.cos(phase*2);
  const height = (running ? .873 : loaded ? .877 : .891) + bob;
  const weight = running ? .022 : loaded ? .059 : .045;
  const lean = running ? .306 : loaded ? .235 : .159;
  const sway = weight*support;
  const twist = (running ? .212 : loaded ? .083 : .165)*forward;

  rig.Hips.position.set(sway, height, 0);
  rig.Hips.quaternion.copy(rot(.04, -twist, .037*support));
  rig.Spine.quaternion.copy(rot(lean*.53-.02, twist, -.054*support));
  rig.Chest.quaternion.copy(rot(lean*.47-.02+.21*bob, twist*.95, -.033*support));
  rig.Head.quaternion.copy(rot(-lean*.76-.45*bob, -twist*.84, .047*support));
  rig.Creel?.quaternion.multiply(rot(-.034*Math.cos(phase*2-.5),0,.074*support));

  for (const {side, foot, target, orientation} of feet) {
    const sign = side === "L" ? 1 : -1;
    const q = (t + (sign > 0 ? 0 : .5)) % 1;
    const contact = running ? .36 : .5;
    const u = clamp((q-contact)/(1-contact),0,1);
    const lift = Math.sin(Math.PI*u) ** 2;
    const advance = (running ? .345 : loaded ? .35 : .378) - length*q + length*ease(u);
    const toe = (running ? .98 : .64)*pulse(q, contact-.15, contact+.073, .93);
    const heel = (running ? .116 : .206)*(1-ramp(q,0,.09)+ramp(q,.84,.97));
    const pitch = toe - heel;
    // The ankle describes a small arc around the planted toe or heel.
    const tip = pitch > 0 ? .179 : -.067;
    const dy = tip*Math.sin(pitch) + target.y*(Math.cos(pitch)-1);
    const dz = target.y*Math.sin(pitch) + tip*(1-Math.cos(pitch));
    const rise = (running ? .33 : .127)*lift;
    const ankle = v(sign*((loaded ? .158 : .126)+.022*lift),target.y+dy+rise,advance+dz);
    limb(rig["Thigh"+side],rig["Shin"+side],foot,ankle,v(sign*.18,0,1));
    setWorld(foot,rot(pitch,sign*-.09).multiply(orientation));
  }
  if (loaded) {
    // Brace both palms against the load. A quiet counter-rotation absorbs
    // the sway of a laden step, preserving a level surface in a full pail.
    for (const sign of [-1,1]) {
      hand(sign<0 ? "R" : "L", sign*.308+sway*.7,
        1.057+.62*bob-sign*support*.014, .439-sign*.026*forward, .62);
    }
    rig.ToolPivot.scale.setScalar(.001);
    return;
  }
  // The left arm counterbalances the right leg. Weapon mass limits the
  // opposite forearm's swing. The long pole never passes through a knee.
  const heightL = running ? 1.135 : id==="clubman" ? .958 : 1.036;
  hand("L", .344 + .038*swing + .47*sway, heightL + .64*bob - (running ? .131 : .074)*swing,
    .194 - (running ? .343 : .276)*swing);
  const heightR = 1.047 + .64*bob + .048*swing;
  if (id === "shaman") {
    hand("R", -.506+sway*.53, heightR+.086, .24 + .151*swing);
    setWorld(rig.ToolPivot, rot(.244+.155*forward,.184*support,.114));
  } else if (id === "scout") {
    hand("R", -.472+sway*.45, heightR+.044, .24 + .189*swing);
    setWorld(rig.ToolPivot, rot(1.19+.088*support, -.18-.052*forward));
  } else if (id === "scorpion") {
    hand("R", -.457+sway*.41, heightR+.108, .29 + .185*swing);
    setWorld(rig.ToolPivot, rot(.781-.114*forward, -.836+.141*support));
  } else if (id === "slinger") {
    hand("R", -.492+sway*.48, heightR+.061, .275+.213*swing);
    // Let the loaded pouch trail the hand as the wrist reverses.
    setWorld(rig.ToolPivot, rot(2.64-.094*support, -1.454+.748*Math.cos(phase-.69)));
  } else if (id === "clubman") {
    hand("R", -.422+sway*.57, heightR-.062, .206+.224*swing);
    setWorld(rig.WarClub, rot(1.113-.178*forward, -.931+.25*swing));
  } else {
    hand("R", -.41+sway*.55, heightR-.01, .243+.208*swing);
    axe(.28+.204*forward,-1.024+.224*swing,1);
  }
}

// Keep the first authored resting pose as the seed. Glance in a different
// direction for each role as the weight shifts over the supporting foot.
function breathe({rig,feet}, id, time) {
  const t = time % 1;
  if (t === 0) return;
  const breath = (.5 - .5*Math.cos(tau*t)) * (id === "clubman" ? 1.3 : 1);
  const glance = pulse(t,.21,.42,.76) * (["civilian","shaman","slinger"].includes(id) ? -1 : 1);
  const side = Math.sin(tau*t)*breath;
  rig.Hips.position.x += .048*side;
  rig.Hips.position.y -= .018*breath;
  rig.Spine.quaternion.multiply(rot(-.029*breath,.062*glance,.082*side));
  rig.Chest.quaternion.multiply(rot(-.041*breath,.113*glance,-.044*side));
  rig.Head.quaternion.multiply(rot(.083*breath-.075*Math.abs(glance),
    (id==="scout"?.53:.27)*glance,-.065*side));
  rig.UpperArmL.quaternion.multiply(rot(.099*side,0,.079*breath));
  rig.ForearmL.quaternion.multiply(rot(.155*breath,.134*side));
  rig.UpperArmR.quaternion.multiply(rot(.065*side,-.053*breath));
  for (const {side, foot, target, orientation} of feet) {
    const thigh = rig["Thigh"+side], shin=rig["Shin"+side];
    const pole=position(shin).sub(position(thigh));
    limb(thigh,shin,foot,target,pole);
    setWorld(foot,orientation);
  }
}

function travellingTakes(graph,id) {
  const takes = { idle:t=>breathe(graph,id,t) };
  for (const type of Object.keys(strides)) {
    if (type !== "carry" || id.startsWith("civilian")) takes[type] = t=>travel(graph,id,type,t);
  }
  return takes;
}

function fall({rig, feet}, id, t) {
  // Buckle the knees first. Let the heels pivot in place until the hips
  // touch down. The shoulders and head follow with a small delayed rebound.
  const left = id === "slinger" || id === "civilian_f" || id === "scout";
  const side = left ? 1 : -1;
  const poles = id==="scout" || id==="shaman";
  const tool = rig.WarClub ?? rig.ToolPivot;
  const grip = rotation(tool);
  const flinch = pulse(t,0,.142,.365);
  const drop = ramp(t,.115,.579);
  const tip = ramp(t,.16,.68);
  const bounce = pulse(t,.575,.641,.75);
  const jolt = pulse(t,.676,.749,.845);
  const reach = ramp(t,.23,.69);
  const knee = pulse(t,.25,.49,.745);
  const rest = ramp(t,.61,.855);
  rig.Hips.position.set(.079*side*drop,.934-.119*flinch-.705*drop+.049*bounce,-.784*drop);
  rig.Hips.quaternion.copy(rot(-1.526*tip,.132*side*tip,.068*side*drop));
  rig.Spine.quaternion.copy(rot(.082+.253*flinch+.21*knee-.109*tip+.041*jolt,-.169*side*drop));
  rig.Chest.quaternion.copy(rot(.092-.372*flinch-.139*tip+.051*jolt,.108*side*reach));
  rig.Head.quaternion.copy(rot(-.085+.154*flinch+.158*knee+.22*jolt+.148*tip,
    -.27*side*flinch+.78*side*rest,.089*side*tip));
  // The empty wicker pack rolls off the back onto the left hip.
  rig.Creel?.quaternion.copy(rot(.04*jolt,-1.38*ramp(t,.34,.69)));
  for (const {side:footSide, foot, target, orientation} of feet) {
    const sign = footSide === "L" ? 1 : -1;
    const tuck = sign===side ? .156 : 0;
    const ankle = target.clone().add(v(.084*sign*rest,.056*tip+.086*jolt,(.048-tuck)*reach));
    limb(rig["Thigh"+footSide],rig["Shin"+footSide],foot,ankle,
      v(sign*(.34+2.6*tuck*reach),tip,1-.94*tip));
    setWorld(foot,rot(-1.29*reach,.45*sign*reach,.145*sign*reach).multiply(orientation));
  }
  for (const arm of ["L","R"]) {
    const sign = arm==="L" ? 1 : -1;
    const brace = arm==="L" && (left || id==="scorpion");
    const dest = v(sign*.379,1.08,.245);
    dest.add(v(.048*sign*flinch,.285*flinch,.127*flinch));
    dest.lerp(brace ? v(.109,.455,-.952) : v(sign*.596,.178,-.868), reach);
    dest.y += .127*jolt;
    dest.x += .173*sign*knee;
    const pole = v(.82*sign,-.72+.859*tip,-.86+.68*tip);
    limb(rig["UpperArm"+arm],rig["Forearm"+arm],rig["Hand"+arm],dest,pole);
  }
  // The long staves lie beside the shoulder. The shorter weapons land
  // outside the curled hand. Preserve the tool's parent socket throughout.
  const ground = rot(poles ? 1.661 : id.startsWith("civilian") ? 1.792 : 1.602,
    poles ? -2.943 : -1.927);
  setWorld(tool, grip.slerp(ground,ramp(t,.09,poles ? .58 : .7)));
}

function author(doc, id) {
  const graph = makeRig(doc);
  const takes = travellingTakes(graph,id);
  takes.death = t=>fall(graph,id,t);
  if (id === "shaman") Object.assign(takes,blessing(graph));
  if (id === "clubman") Object.assign(takes,clubStrike(graph));
  if (id === "scout") Object.assign(takes,thrust(graph));
  if (id === "scorpion") Object.assign(takes,maceStrike(graph));
  if (id.startsWith("civilian")) Object.assign(takes,workerTakes(graph,id === "civilian_f"));
  const pivot = id === "clubman" ? "WarClub" : "ToolPivot";
  const root = doc.getRoot(), buffer = root.listBuffers()[0];
  const durations = { idle:3.72,walk:.85,run:.55,carry:.9,carry_idle:2.73,attack:.7,death:1.5,chop:.9,water:2.08,gather:1.56,hunt:1.26,mine:1.11,build:.8,heal:1.9};
  const fields = ["Hips", "Spine", "Chest", "Head", "UpperArmL", "ForearmL", "UpperArmR", "ForearmR",
    "ThighL", "ShinL", "FootL", "ThighR", "ShinR", "FootR", pivot];
  if (graph.rig.Creel) fields.push("Creel");
  for (const a of root.listAnimations()) {
    if (a.getName() in takes) {
      for (const c of a.listChannels()) c.dispose();
      for (const s of a.listSamplers()) s.dispose();
      a.dispose();
    }
  }
  for (const [name, sample] of Object.entries(takes)) {
    const animation = doc.createAnimation(name);
    const steps = name in strides ? 24 : 16;
    const times = Array.from({length:steps+1}, (_,i) => i/steps);
    if (name in strides) animation.setExtras({ stride: strides[name] });
    const input = doc.createAccessor().setBuffer(buffer).setType("SCALAR")
      .setArray(Float32Array.from(times, t => t * durations[name]));
    const targets = [
      ...fields.map(key => [key, "rotation", "quaternion"]),
      ["Hips", "translation", "position"], [pivot, "scale", "scale"],
    ].map(([key,path,field]) => ({node:root.listNodes().find(n=>n.getName()===key), path, value:graph.rig[key][field], frames:[]}));
    for (const t of times) {
      graph.reset();
      sample(t);
      for (const target of targets) {
        const { frames, value } = target;
        if (value.isQuaternion && frames.length && value.dot(frames.at(-1)) < 0) {
          value.set(-value.x,-value.y,-value.z,-value.w);
        }
        frames.push(value.clone());
      }
    }
    for (const {node, path, value, frames} of targets) {
      if (path === "scale" && frames.every(f=>f.x === 1)) continue;
      const output = doc.createAccessor().setBuffer(buffer).setType(value.isQuaternion ? "VEC4":"VEC3")
        .setArray(Float32Array.from(frames.flatMap(f=>f.toArray())));
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(output);
      animation.addSampler(sampler);
      animation.addChannel(doc.createAnimationChannel().setSampler(sampler).setTargetNode(node).setTargetPath(path));
    }
  }
  // Unorm vertex paint frees more space than the new motion keys cost.
  for (const mesh of root.listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const c = p.getAttribute("COLOR_0");
      if (c && c.getComponentType() === 5126) {
        c.setArray(Uint8Array.from(c.getArray(), x=>Math.round(clamp(x,0,1)*255))).setNormalized(true);
      }
    }
  }
}

await mkdir(output, {recursive:true});
for (const id of ["civilian","civilian_f","shaman","clubman","scout","scorpion","slinger"]) {
  const filename = "hearth_"+id+".glb";
  const doc = await io.read(join(source,filename));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  author(doc, id);
  await doc.transform(prune({keepAttributes:true,keepLeaves:true}), dedup());
  const bytes = await io.writeBinary(doc);
  console.log(filename, bytes.length, "bytes");
  await writeFile(join(output,filename), bytes);
}
