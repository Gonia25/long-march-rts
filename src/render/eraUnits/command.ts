import { Form, OPEN, SIDES, TOP, dye, tint, type Point } from "./form";
import { badge } from "./mantles";
import { Surface } from "./surfaces";
import type { Look } from "./wardrobe";

const PALE=0xffefc9, INK=0x211c25, GOLD=0xffc957, AZURE=0x008389, STEEL=0xe6edf3;

// Hands are returned to the sleeve builder. The insignia and the gripping
// arm then share a single, existing movement channel and shoulder pivot.
export function command(f:Form,l:Look):[Point,Point] {
  const p=l.period;
  f.surface=Surface.Grain;
  if(p===2) {
    // Tall blue and gold crook with an open, turned-over end.
    const hand:Point=[-.488,1.043,.163];
    f.shaft([-.318,.508,.129],[-.67,1.601,.213],.021,0x9c7034,.023,AZURE,f.inspection?9:4,TOP);
    f.surface=Surface.Scale;
    if(f.close) {
      // A solid crook keeps a bright edge even when viewed head-on.
      f.surface=Surface.Grain;
      f.bend([[[-.633,1.492,.201],.032,AZURE],[[-.685,1.638,.229],.039,AZURE],
        [[-.784,1.737,.252],.036,GOLD],[[-.892,1.681,.278],.04,PALE],
        [[-.935,1.574,.297],.03,GOLD],[[-.87,1.496,.327],.026,AZURE]],f.inspection?7:3);
      f.shaft([-.329,.56,.133],[-.297,.421,.125],.033,AZURE,0,GOLD,4,OPEN);
      if(f.inspection) for(const t of [.214,.593,.861]){
        const x=-.318-.352*t,y=.508+1.093*t,z=.129+.084*t;
        f.shaft([x+.006,y-.023,z],[x-.006,y+.023,z],.026,GOLD,.027,PALE,6,OPEN);
      }
    } else {
      f.ribbon([[[-.603,1.548,.22],[-.688,1.548,.22],GOLD,GOLD],
        [[-.694,1.706,.236],[-.745,1.635,.226],GOLD,GOLD],
        [[-.848,1.697,.26],[-.804,1.618,.26],GOLD,AZURE],
        [[-.886,1.494,.301],[-.788,1.513,.283],AZURE,GOLD]]);
    }
    return [hand,[.164,.95,.253]];
  }
  if(p===3) {
    // A fluted copper head and a lapis inset on the ceremonial staff.
    const hand:Point=[-.434,.976,.164];
    f.shaft([-.317,.653,.108],[-.617,1.481,.253],.022,0x6a3721,.028,l.trim,f.inspection?7:3,OPEN);
    f.loft("y",[[-.568,1.339,.224,.043,.049,GOLD],[-.617,1.48,.253,.103,.09,l.metal],
      [-.675,1.658,.284,0,0,PALE]],f.inspection?10:f.close?6:5,OPEN,Surface.Scale);
    if(f.close)badge(f,[-.645,1.49,.371],.068,GOLD,dye(0x243658,4),Surface.Wings);
    return [hand,[.317,.822,.111]];
  }
  if(p<=6) {
    // A wide, swept leaf; a short triangular gold-edged blade; and a
    // long straight edge with a formal cross-bar on the heraldic mount.
    const leaf=p===4, short=p===5;
    const hand:Point=leaf?[-.418,1.081,.226]:short?[-.486,1.097,.242]:[-.522,1.021,.18];
    const [x,y,z]=hand, width=leaf?.183:short?.135:.213;
    const steel=short?0xe1d9bf:STEEL;
    f.shaft([x-width,y+.063,z+.078],[x+width,y+.073,z+.059],.023,l.metal,.021,GOLD,f.inspection?7:3);
    const tip:Point=leaf?[-.814,1.881,.492]:short?[-.861,1.797,.477]:[-.759,2.088,.372];
    // A pair of swept bevels catches the light differently on the
    // two sides. Keep each tip, hand and gesture pivot exactly in place.
    if(f.close){
      const base=f.mark;
      const sections=f.inspection?[0,.137,.571,.769,.918]:[0,.532];
      for(const t of sections){
        const row=f.mark;
        const X=x-.019+(tip[0]-x+.019)*t;
        const Y=y+.066+(tip[1]-y-.066)*t;
        const Z=z+.058+(tip[2]-z-.058)*t;
        const radius=leaf?.041+.021*Math.sin(t*3.36):short?.05-.026*t:.042-.019*t;
        for(let k=0;k<4;k++){
          const a=k===1?1:k===3?-1:0,b=k===0?1:k===2?-1:0;
          const depth=(1-t*.55)*.021;
          const ink=k===0?steel:k===1?tint(steel,.687):k===2?tint(steel,.514):PALE;
          f.vertex(X+a*radius,Y+a*radius*.33,Z+b*depth,ink,1,f.pose,k%2,t,Surface.Grain,2);
          if(row!==base){
            const i=row+k,j=row+(k+1)%4;
            f.patch([i-4,j-4,i,j-4,j,i]);
          }
        }
      }
      const point=f.vertex(...tip,steel,1,f.pose,.5,1,Surface.Grain,2);
      for(let i=0;i<4;i++)f.triangle(point-4+i,point-4+(i+1)%4,point);
      if(f.inspection){
        f.shaft([x+.058,y-.116,z-.061],[x-.019,y+.066,z+.058],.023,0x462b22,.022,GOLD,6,OPEN);
        f.loft("y",[[x+.079,y-.163,z-.083,0,0,l.metal],
          [x+.064,y-.132,z-.073,.036,.041,GOLD],
          [x+.048,y-.094,z-.048,.018,.021,0x80542e]],6,OPEN,Surface.Grain);
      }
    } else f.loft("y",[[x-.019,y+.045,z+.056,short?.079:.059,.041,l.trim],
      [x-(leaf?.226:short?.147:.143),y+(leaf?.386:short?.314:.589),z+(leaf?.15:short?.123:.124),
        leaf?.081:.047,.039,steel],[...tip,0,0,steel ]],4,OPEN);
    if(leaf && f.close)badge(f,[x-.02,y+.092,z+.149],.07,l.trim,dye(0x9b2330,4),Surface.Star);
    return [hand,leaf?[.236,.906,.199]:[.077,1.004,.374]];
  }
  if(p===7) {
    // A clasped command baton with an ivory end and crescent finial.
    const hand:Point=[-.149,1.022,.376];
    f.shaft([.082,.912,.351],[-.631,1.304,.329],.021,0x731a24,.026,l.metal,f.inspection?9:4,TOP);
    f.loft("y",[[-.647,1.215,.331,0,0,l.metal],[-.636,1.307,.329,.075,.061,GOLD],
      [-.629,1.428,.337,0,0,PALE]],f.inspection?8:4,OPEN,Surface.Rosette);
    if(f.close) {
      f.surface=Surface.Grain;
      for(const s of SIDES)f.fabric([[-.639,1.258,.333],[-.639+s*.15,1.464,.312],
        [-.639+s*.139,1.308,.312]],l.trim);
    }
    return [hand,[.075,.928,.325]];
  }
  if(p===8) {
    // Brass field glass with a blue glass front, held above the pommel.
    const hand:Point=[-.423,1.139,.342];
    f.loft("z",[[-.413,1.111,.143,.031,.031,INK],[-.438,1.187,.594,.041,.041,0x945926],
      [-.451,1.219,.771,.058,.058,GOLD]],f.inspection?10:f.close?6:4,TOP);
    if(f.inspection)for(const v of [.245,.537,.716]){
      const x=-.412-.05*(v-.143),y=1.111+(v-.143)*.174;
      f.loft("z",[[x,y,v,.036+.029*v,.036+.029*v,GOLD],
        [x,y+.004,v+.021,.036+.029*v,.036+.029*v,0xa37c36]],8,OPEN);
    }
    if(f.close)f.loft("z",[[-.451,1.219,.774,.043,.043,0x14445a],[-.451,1.22,.801,0,0,0x80e7f6]],6,OPEN);
    return [hand,[.12,1.061,.312]];
  }
  if(p===9 || p===11) {
    const field=p===9;
    const hand:Point=field?[-.359,.899,.292]:[-.327,1.109,.402];
    const [x,y,z]=hand;
    f.shaft([x,y-.117,z-.047],[x,y+.077,z+.037],.029,field?0x713720:0x644733,.027,GOLD,f.inspection?7:4,TOP);
    const finial:Point=[x,y+(field?.049:.082),z+(field?.397:.342)];
    const patina=field?0x895f42:0x32353a;
    f.loft("z",[[x,y+.064,z-.049,.024,.032,INK],[x,y+.067,z+.134,field?.031:.027,.031,patina],
      [...finial,.014,.016,0x353637]],f.inspection?8:f.close?4:3,TOP,Surface.Grain);
    if(f.inspection){
      f.loft("z",[[x,y+.067,z+.008,.026,.039,patina],[x,y+.061,z+.069,.034,.041,INK],
        [x,y+.061,z+.089,.029,.035,field?GOLD:0x847a62]],7,TOP);
      f.shaft([x,y-.084,z-.033],[x,y-.106,z-.047],.032,0x39271a,.031,GOLD,6,TOP);
    }
    return [hand,field?[.22,.964,.234]:[.33,.751,.09]];
  }
  if(p===10) {
    // A slim ebony marshal's baton with two enamelled end caps.
    const hand:Point=[-.278,1.109,.326];
    f.shaft([-.104,.965,.298],[-.611,1.384,.379],.021,GOLD,.029,INK,f.inspection?8:4);
    f.shaft([-.578,1.354,.376],[-.683,1.445,.386],.036,l.metal,.041,GOLD,f.inspection?8:f.close?5:3);
    return [hand,[.214,.833,.196]];
  }
  if(p===12) {
    // Green-black field glasses in an open, supported pose.
    const hand:Point=[-.163,1.031,.351];
    for(const s of SIDES) {
      f.loft("z",[[s*.041,1.122,.31,.042,.043,INK],[s*.083,1.059,.397,.059,.057,0x555642],
        [s*.079,1.006,.467,.059,.057,INK]],f.inspection?10:f.close?5:3,TOP,Surface.Gaiter);
      if(f.close)f.loft("z",[[s*.079,1.006,.471,.045,.044,0x174358],
        [s*.079,1.016,.487,0,0,0x71d2cd]],f.inspection?9:4,OPEN);
      if(f.inspection){
        f.shaft([s*.077,1.014,.456],[s*.079,1.004,.47],.057,0x774f28,.057,0xa18859,9,OPEN);
        f.shaft([0,1.062,.385],[s*.126,1.065,.39],.024,INK,.022,0x5f614a,6,OPEN);
      }
    }
    return [hand,[.178,1.065,.421]];
  }
  // An early cyber-textile pennon unfolding out of the gauntlet.
  const hand:Point=[-.436,1.085,.237];
  f.surface=Surface.Ceramic;
  f.ribbon([[[-.344,.98,.256],[-.478,1.081,.247],l.metal,l.shell],
    [[-.397,1.228,.319],[-.762,1.299,.232],l.glass,l.trim],
    [[-.689,1.614,.374],[-.852,1.487,.258],l.glass,l.glass]]);
  if(f.close)badge(f,[-.625,1.353,.353],.063,l.trim,dye(l.lining,4),Surface.Star);
  return [hand,[.226,.819,.098]];
}
