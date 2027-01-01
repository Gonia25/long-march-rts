/**
 * A travelling grip, an upright resting mace, a brief adjustment at the
 * collar and a measured recovery. Author these onto the original keys.
 * Leg tracks, stride, stance clock and the strike itself are not resampled.
 */
import {Euler, Object3D, Quaternion, Vector3, MathUtils} from "three";

const point=(...a)=>new Vector3(...a);
const rot=(...a)=>new Quaternion().setFromEuler(new Euler(...a,"YXZ"));
const world=b=>b.getWorldQuaternion(new Quaternion());
const position=b=>b.getWorldPosition(point());
const orient=(bone,to)=>bone.quaternion.copy(world(bone.parent).invert().multiply(to));

function bend(arm,elbow,wrist,to,pole) {
  const a=elbow.position.length(),b=wrist.position.length();
  const start=position(arm),v=to.clone().sub(start);
  const d=Math.min(v.length(),a+b-.001);
  v.normalize();
  const u=(d*d+a*a-b*b)/(2*d);
  pole.addScaledVector(v,-v.dot(pole)).normalize();
  const mid=start.clone().addScaledVector(v,u).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-u*u)));
  function aim(bone,axis,target) {
    const old=world(bone);
    const q=new Quaternion().setFromUnitVectors(axis.clone().normalize().applyQuaternion(old),
      target.clone().sub(position(bone)).normalize());
    orient(bone,q.multiply(old));
  }
  aim(arm,elbow.position,mid);
  aim(elbow,wrist.position,to);
}

export function courtBearing(root) {
  const rig={};
  const nodes=root.listNodes();
  for(const node of nodes)rig[node.getName()]=new Object3D();
  for(const node of nodes)for(const child of node.listChildren())rig[node.getName()].add(rig[child.getName()]);
  const ramp=(t,a,b)=>MathUtils.smoothstep(t,a,b);
  for(const clip of root.listAnimations()) {
    const name=clip.getName();
    if(!["idle","attack","walk","run"].includes(name))continue;
    const channels=clip.listChannels();
    const count=channels[0].getSampler().getInput().getCount();
    const changed=new Set(["ToolPivot"]);
    if(name==="idle")for(const k of ["UpperArmL","ForearmL","UpperArmR","ForearmR"])changed.add(k);
    for(const channel of channels){
      if(!changed.has(channel.getTargetNode().getName()))continue;
      const sampler=channel.getSampler();
      const output=sampler.getOutput();
      sampler.setOutput(output.clone().setArray(output.getArray().slice()));
    }
    for(let frame=0;frame<count;frame++) {
      const t=(frame/(count-1))%1;
      // Preserve every key around contact, including the authored socket.
      if(name==="attack" && t>=.19 && t<=.865) continue;
      for(const n of nodes) {
        const bone=rig[n.getName()];
        bone.quaternion.fromArray(n.getRotation());
        bone.position.fromArray(n.getTranslation());
      }
      for(const c of channels) {
        const obj=rig[c.getTargetNode().getName()];
        const sample=c.getSampler().getOutput().getElement(frame,[]);
        (c.getTargetPath()==="rotation"?obj.quaternion:obj.position).fromArray(sample);
      }
      const pivot=rig.ToolPivot,original=world(pivot);
      const breath=Math.sin(t*2*Math.PI);
      const atRest=rot(.198+.018*breath,-.86,.269);
      if(name==="idle") {
        bend(rig.UpperArmR,rig.ForearmR,rig.HandR,
          point(-.506+.012*breath,1.149+.014*breath,.189-.011*breath),point(.075,-.97,-.318));
        const reach=ramp(t,.49,.704)-ramp(t,.79,.964);
        const target=point(.377+.009*breath,.822+.01*breath,.26);
        target.lerp(point(.221,1.331,.193),reach);
        target.z+=.168*Math.sin(Math.PI*reach);
        bend(rig.UpperArmL,rig.ForearmL,rig.HandL,target,point(.69,-.81,-.54+.57*reach));
        orient(pivot,rot(.445+.018*breath,-.86,.234));
      } else if(name==="attack") {
        const weight=1-ramp(t,0,.19)+ramp(t,.865,1);
        orient(pivot,original.slerp(atRest,weight));
      } else {
        // Ease the long lower grip out beside the folded knee. This
        // roll follows the existing stride, with no change to attack,
        // shoulder motion, hand path, foot supports or key times.
        const carry=original.slerp(atRest,.56);
        const fold=Math.cos(2*Math.PI*(t-.207));
        const roll=name==="run" ? .311+.108*fold : .224+.068*fold;
        orient(pivot,carry.premultiply(rot(0,0,-roll)));
      }
      for(const c of channels) {
        const target=c.getTargetNode().getName();
        if(!changed.has(target))continue;
        const output=c.getSampler().getOutput();
        output.setElement(frame,frame===count-1?output.getElement(0,[]):rig[target].quaternion.normalize().toArray());
      }
    }
  }
}
