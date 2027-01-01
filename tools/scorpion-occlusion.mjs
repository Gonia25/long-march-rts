/**
 * Bake short-range contact shade from the complete sculpt in the bind pose.
 * Each Fibonacci direction rasterizes one temporary depth buffer. Accumulate
 * cosine-weighted visibility at the vertices. Far occluders (a raised arm
 * over the skirt, for example) lose influence before the next pose.
 */
import {Matrix4,Vector3} from "three";

export function burnish(data,head,weapon) {
  const sockets=[head,weapon].map(n=>new Matrix4().fromArray(n.getWorldMatrix()));
  const v=new Vector3(), count=data.p.length/3;
  const p=new Float32Array(data.p),normal=new Float32Array(data.n);
  for(let i=0;i<count;i++){
    const basis=sockets[data.rig[i*4]-20];
    if(!basis)continue;
    v.fromArray(p,3*i).applyMatrix4(basis).toArray(p,3*i);
    v.fromArray(normal,3*i).transformDirection(basis).toArray(normal,3*i);
  }
  const size=576, scale=size/3.04;
  const depth=new Float32Array(size*size);
  const X=new Float32Array(count),Y=new Float32Array(count),Z=new Float32Array(count);
  const exposure=new Float32Array(count),occluded=new Float32Array(count);
  const first=new Vector3(),second=new Vector3();
  const samples=112;
  for(let s=0;s<samples;s++){
    const y=(s+.5)*2/samples-1,a=s*2.3999632297,r=Math.sqrt(1-y*y);
    const x=r*Math.cos(a),z=r*Math.sin(a);
    v.set(x,y,z);
    first.set(0,1,0).cross(v).normalize();
    second.crossVectors(v,first);
    depth.fill(-Infinity);
    for(let i=0;i<count;i++){
      const k=3*i,px=p[k],py=p[k+1]-1,pz=p[k+2];
      X[i]=scale*(px*first.x+py*first.y+pz*first.z)+size/2;
      Y[i]=scale*(px*second.x+py*second.y+pz*second.z)+size/2;
      Z[i]=px*x+py*y+pz*z;
    }
    for(let f=0;f<data.index.length;f+=3) {
      const i=data.index[f],j=data.index[f+1],k=data.index[f+2];
      const ax=X[i],ay=Y[i],bx=X[j],by=Y[j],cx=X[k],cy=Y[k];
      const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay;
      const d=ux*vy-uy*vx;
      if(Math.abs(d)<.001)continue;
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(size-1,Math.floor(Math.max(ax,bx,cx)));
      const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bottom=Math.min(size-1,Math.floor(Math.max(ay,by,cy)));
      for(let py=top;py<=bottom;py++)for(let px=left;px<=right;px++){
        const b=((px-ax)*vy-(py-ay)*vx)/d,c=((py-ay)*ux-(px-ax)*uy)/d;
        if(b<0||c<0||b+c>1)continue;
        const zi=Z[i]+b*(Z[j]-Z[i])+c*(Z[k]-Z[i]);
        const at=py*size+px;
        if(zi>depth[at])depth[at]=zi;
      }
    }
    for(let i=0;i<count;i++){
      const l=i*3;
      const dot=normal[l]*x+normal[l+1]*y+normal[l+2]*z;
      if(dot<.08)continue;
      const w=dot*(.82+y*.32);
      const dz=depth[Math.round(Y[i])*size+Math.round(X[i])]-Z[i];
      exposure[i]+=w;
      if(dz>.0032/dot)occluded[i]+=w*Math.max(0,1-dz/.255);
    }
  }
  for(let i=0;i<count;i++){
    const ao=occluded[i]/Math.max(1,exposure[i]);
    const exposed=data.rig[4*i]===20?.81:1.28;
    data.surface[i*4]=Math.round(data.surface[i*4]*Math.max(.13,1-exposed*ao));
  }
}
