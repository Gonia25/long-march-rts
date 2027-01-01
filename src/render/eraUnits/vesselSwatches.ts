import { Surface } from "./surfaces";

/** A bolt of linen, folded skins and a row of glazed ports. Coordinate
 * units are the same as the other swatches. Each little panel has to
 * survive the half-resolution cells as well as the first mip level. */
export function vesselSwatch(tile:number,x:number,y:number):number {
  const u=Math.abs(x-27.5), v=Math.abs(y-27.5);
  const hash=Math.imul(x*373+y*41,0x39d54283)>>>24;
  const grain=(hash-127)*.08;
  let value:number;
  if(tile===Surface.Canvas){
    // The stitched seams catch light on one side and pucker where the
    // head and foot ropes are tensioned. Avoid a flat repeated stripe.
    const hem=Math.min(y,55-y);
    const fold=u+.83*Math.cos(y*.093)+.11*hem;
    const panel=fold%14;
    value=167+grain+Math.sin(fold*.448)*14+Math.cos(y*.157+u*.27)*4;
    if(panel<2.1)value-=35;
    else if(panel<4.1)value+=15;
    if(hem<8)value-=Math.cos((u+.37*hem)*1.05)*(8-hem)*3;
    if(hem<2.8||u>24.8)value=hem<1.4||u>26 ? 117 : 202;
    else if(hem<5.3)value=114;
  }else if(tile===Surface.Skin){
    // Longitudinal overlapping sheets with recessed inspection covers.
    // The central field remains calm enough to carry a painted device.
    const seam=Math.abs(x-15-.16*y);
    const aft=Math.abs(y-11-Math.max(0,x-32)*.27);
    const hatch=Math.max(u-18,v-19,u+.55*v-24);
    value=159+grain*.65+x*.17-y*.12+6*Math.cos(y*.132+x*.166);
    if(x>15+.16*y)value+=9;
    if(y<11+Math.max(0,x-32)*.27)value-=11;
    if(hatch>0&&hatch<2)value-=22;
    if(hatch>-2&&hatch<=0)value+=17;
    if(seam<1.15||aft<1.24)value=107;
    else if(seam<2.8||aft<3)value=188;
    if(x>34&&x<47&&y>28&&y<42){
      const slat=(x*.14+y)%5;
      value=slat<2.1?79:slat<3.7?193:151;
    }
    if(y>49&&x%11<2.4)value-=41;
    if(u>26||v>26)value-=27;
  }else{
    // The same projection can be cropped to its glazed strip on a
    // bridge, or used whole for a wood gallery and its mouldings.
    const mullion=(x+1)%11;
    value=144+grain+11*Math.sin(.27*x+.16*y);
    if(y<7||y>47)value+=31;
    if(v>23.4)value=94;
    if(v<14.3)value=94;
    if(v<12.4)value=214;
    if(v<10.4){
      value=62+Math.max(0,27-y)*3.2+Math.max(0,3-Math.abs(mullion-6+.095*y))*17;
      if(y>34)value=49;
      if(y<19)value=122;
      if(mullion<2.6)value=mullion<1?108:191;
    }
  }
  return Math.round(Math.min(231,Math.max(22,value)));
}
