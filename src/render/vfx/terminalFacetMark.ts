import type {DisplaySurfacePoint} from './visualContactSurface';
/** A short-lived, non-gory shell-light motif on an already-confirmed and
 * displayed authored surface. These decorative lines never represent a
 * physical wound, detached geometry, damage, or native hit direction. */
export function terminalFacetSegments(n:DisplaySurfacePoint,low:boolean):readonly (readonly [number,number,number,number,number,number])[] {
 const length=Math.hypot(n.nx,n.ny,n.nz);if(!Number.isFinite(length+n.x+n.y+n.z)||length<.5)return [];
 const nx=n.nx/length,ny=n.ny/length,nz=n.nz/length,flat=Math.hypot(nx,nz);
 const other=Math.hypot(nx,ny),ux=flat>.04?-nz/flat:ny/other,uy=flat>.04?0:-nx/other,uz=flat>.04?nx/flat:0;
 const vx=ny*uz-nz*uy,vy=nz*ux-nx*uz,vz=nx*uy-ny*ux;
 const r=.39,off=.038,gap=.17;
 const corners=[[0,r],[r*.83,0],[0,-r],[-r*.83,0]] as const;
 const point=(u:number,v:number)=>[n.x+off*nx+u*ux+v*vx,n.y+off*ny+u*uy+v*vy,n.z+off*nz+u*uz+v*vz] as const;
 const result=[] as [number,number,number,number,number,number][];
 for(let i=0;i<4;i++){if(low&&i===2)continue;const a=corners[i]!,b=corners[(i+1)%4]!;
  const start=point(a[0]+(b[0]-a[0])*gap,a[1]+(b[1]-a[1])*gap),end=point(b[0]+(a[0]-b[0])*gap,b[1]+(a[1]-b[1])*gap);
  result.push([...start,...end]);
 }
 return result;
}
