/** A long shin and a short cuff often share an edge. Weight by the angle
 * at the corner rather than the face area, so a narrow rolled edge still
 * turns the light. Work directly in the authoring
 * coordinates before packing, so the fine lid / pupil facets have the
 * same highlight on a Float32 browser and a half-float device. */
export function surfaceNormals(p:readonly number[],faces:readonly number[]):Float32Array {
  const n=new Float32Array(p.length);
  for(let k=0;k<faces.length;k+=3){
    const a=3*faces[k]!, b=3*faces[k+1]!, c=3*faces[k+2]!;
    const ux=p[b]!-p[a]!, uy=p[b+1]!-p[a+1]!, uz=p[b+2]!-p[a+2]!;
    const vx=p[c]!-p[a]!, vy=p[c+1]!-p[a+1]!, vz=p[c+2]!-p[a+2]!;
    const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
    const area=Math.sqrt(x*x+y*y+z*z);
    if(!area)continue;
    const uv=ux*vx+uy*vy+uz*vz;
    const wa=Math.atan2(area,uv)/area;
    const wb=Math.atan2(area,ux*ux+uy*uy+uz*uz-uv)/area;
    const wc=Math.PI/area-wa-wb;
    n[a]=n[a]!+wa*x; n[a+1]=n[a+1]!+wa*y; n[a+2]=n[a+2]!+wa*z;
    n[b]=n[b]!+wb*x; n[b+1]=n[b+1]!+wb*y; n[b+2]=n[b+2]!+wb*z;
    n[c]=n[c]!+wc*x; n[c+1]=n[c+1]!+wc*y; n[c+2]=n[c+2]!+wc*z;
  }
  for(let j=0;j<n.length;j+=3){
    const x=n[j]!,y=n[j+1]!,z=n[j+2]!;
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[j]=x*scale;n[j+1]=y*scale;n[j+2]=z*scale;
  }
  return n;
}

/**
 * Short-range light loss at overlaps in the rest mesh. A much smaller
 * version of the court sculpt's depth projections. Compute once when an
 * archetype is assembled and store the result in the original RGB bytes.
 * Keep the range short so swinging an arm cannot leave a silhouette on
 * the ground, on a shield or across a companion object.
 */
const views=[
  [1,0,.59], [-1,0,.59], [0,1,.59], [0,-1,.59],
  [.7071,.7071,.92], [-.7071,.7071,.92],
  [.7071,-.7071,.92], [-.7071,-.7071,.92],
] as const;
const size=48;
const zBuffer=new Float32Array(size*size);

export function contactRelief(
  p:readonly number[], faces:readonly number[], normal:ArrayLike<number>,
  paint:readonly number[], close:boolean,
):Uint8Array {
  const color=new Uint8Array(paint);
  if(faces.length<=60)return color;
  const n=p.length/3;
  const work=new Float32Array(n*5);
  const v=work.subarray(n,2*n),z=work.subarray(2*n,3*n);
  const visibility=work.subarray(3*n,n*4),weights=work.subarray(n*4);
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity,zmin=Infinity,zmax=-Infinity;
  for(let i=0;i<p.length;i+=3) {
    const a=p[i]!,b=p[i+1]!,c=p[i+2]!;
    xmin=Math.min(xmin,a); xmax=Math.max(xmax,a);
    ymin=Math.min(ymin,b); ymax=Math.max(ymax,b);
    zmin=Math.min(zmin,c); zmax=Math.max(zmax,c);
  }
  const ox=(xmin+xmax)*.5, oy=(ymin+ymax)*.5, oz=(zmin+zmax)*.5;
  const extent=Math.max(.6,xmax-xmin,ymax-ymin,zmax-zmin);
  const scale=(close?45:32)/extent;
  const maxGap=extent*.216;
  const bias=.38/scale;
  const num=close?8:4;
  for(let s=0;s<num;s++){
    const [dx,dz,h]=views[s]!, flat=Math.sqrt(1-h*h);
    zBuffer.fill(-Infinity);
    for(let i=0,k=0;i<n;i++,k+=3){
      const x=p[k]!-ox,y=p[k+1]!-oy,d=p[k+2]!-oz;
      const forward=x*dx+d*dz;
      work[i]=(x*dz-d*dx)*scale+23.5;
      v[i]=(y*flat-h*forward)*scale+23.5;
      z[i]=h*y+forward*flat;
    }
    for(let i=0;i<faces.length;i+=3){
      const a=faces[i]!, b=faces[i+1]!, c=faces[i+2]!;
      const x=work[a]!,y=v[a]!,bx=work[b]!,by=v[b]!,cx=work[c]!,cy=v[c]!;
      const ux=bx-x,uy=by-y,vx=cx-x,vy=cy-y;
      const area=ux*vy-uy*vx;
      // A closed body casts with the nearest outward faces. This also
      // avoids counting the return side of sewn sailcloth twice.
      if(area<.04)continue;
      const x0=Math.max(0,Math.ceil(Math.min(x,bx,cx)));
      const x1=Math.min(size-1,Math.floor(Math.max(x,bx,cx)));
      const y0=Math.max(0,Math.ceil(Math.min(y,by,cy)));
      const y1=Math.min(size-1,Math.floor(Math.max(y,by,cy)));
      if(x0>x1 || y0>y1)continue;
      const front=z[a]!, dzb=(z[b]!-front)/area,dzc=(z[c]!-front)/area;
      for(let row=y0;row<=y1;row++){
        let l=(x0-x)*vy-(row-y)*vx, m=(row-y)*ux-(x0-x)*uy;
        let at=row*size+x0;
        for(let column=x0;column<=x1;column++,at++,l+=vy,m-=uy){
          if(l<0||m<0||l+m>area)continue;
          const depth=front+l*dzb+m*dzc;
          if(depth>zBuffer[at]!)zBuffer[at]=depth;
        }
      }
    }
    for(let i=0,k=0;i<n;i++,k+=3){
      const d=normal[k+1]!*h+(normal[k]!*dx+normal[k+2]!*dz)*flat;
      if(d<.12)continue;
      const x=Math.round(work[i]!),y=Math.round(v[i]!);
      if(x<0||x>=size||y<0||y>=size)continue;
      const gap=zBuffer[x+y*size]!-z[i]!;
      weights[i]=weights[i]!+d;
      if(gap*d>bias && gap<maxGap)visibility[i]=visibility[i]!+d*(1-gap/maxGap);
    }
  }
  for(let i=0,j=0;i<n;i++,j+=3){
    const shade=Math.min(.262,visibility[i]!*.477/Math.max(1.6,weights[i]!));
    color[j]=Math.round(paint[j]!*(1-shade));
    color[j+1]=Math.round(paint[j+1]!*(1-1.065*shade));
    color[j+2]=Math.round(paint[j+2]!*(1-.953*shade));
  }
  return color;
}
