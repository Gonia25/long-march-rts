import {expect,it} from 'vitest';
import {terminalFacetSegments} from './terminalFacetMark';
it('creates a compact shell-light facet on the supplied authored display point and normal only',()=>{
 const n={x:4,y:2,z:5,nx:.6,ny:.8,nz:0};
 for(const low of [false,true]){const rows=terminalFacetSegments(n,low);expect(rows.length).toBe(low?3:4);expect(rows).toEqual(terminalFacetSegments(n,low));
  for(const s of rows){expect(s.every(Number.isFinite)).toBe(true);for(let i=0;i<6;i+=3){const dx=s[i]!-n.x,dy=s[i+1]!-n.y,dz=s[i+2]!-n.z;expect(Math.hypot(dx,dy,dz)).toBeLessThan(.41);expect(dx*n.nx+dy*n.ny+dz*n.nz).toBeCloseTo(.038,7);}}
 }
 expect(terminalFacetSegments({...n,nx:0,ny:0,nz:0},false)).toEqual([]);
 const vertical={...n,nx:.01,ny:Math.sqrt(1-.0001),nz:0};
 for(const row of terminalFacetSegments(vertical,false))for(let i=0;i<6;i+=3)expect((row[i]!-n.x)*vertical.nx+(row[i+1]!-n.y)*vertical.ny).toBeCloseTo(.038,7);
});
