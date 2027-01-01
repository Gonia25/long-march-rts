import { Form, OPEN, SIDES, TOP, dye, type Point } from "./form";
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
    f.shaft([-.318,.508,.129],[-.67,1.601,.213],.034,GOLD,.041,AZURE,4,TOP);
    f.surface=Surface.Scale;
    if(f.close) {
      // A solid crook keeps a bright edge even when viewed head-on.
      f.surface=Surface.Grain;
      f.bend([[[-.633,1.492,.201],.054,AZURE],[[-.685,1.638,.229],.066,AZURE],
        [[-.784,1.737,.252],.061,GOLD],[[-.892,1.681,.278],.068,PALE],
        [[-.935,1.574,.297],.051,GOLD],[[-.87,1.496,.327],.044,AZURE]],3);
      f.shaft([-.329,.56,.133],[-.297,.421,.125],.064,AZURE,0,GOLD,4,OPEN);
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
    f.shaft([-.317,.653,.108],[-.617,1.481,.253],.033,0x6a3721,.042,l.trim,3,OPEN);
    f.loft("y",[[-.568,1.339,.224,.053,.056,GOLD],[-.617,1.48,.253,.151,.12,l.metal],
      [-.675,1.658,.284,0,0,PALE]],f.close?6:5,OPEN,Surface.Scale);
    if(f.close)badge(f,[-.645,1.49,.371],.068,GOLD,dye(0x243658,4),Surface.Wings);
    return [hand,[.317,.822,.111]];
  }
  if(p<=6) {
    // A wide, swept leaf; a short triangular gold-edged blade; and a
    // long straight edge with a formal cross-bar on the heraldic mount.
    const leaf=p===4, short=p===5;
    const hand:Point=leaf?[-.418,1.081,.226]:short?[-.486,1.097,.242]:[-.522,1.021,.18];
    const [x,y,z]=hand, width=leaf?.183:short?.135:.213;
    const steel=short?PALE:STEEL;
    f.shaft([x-width,y+.063,z+.078],[x+width,y+.073,z+.059],.038,l.metal,.04,GOLD,3);
    const tip:Point=leaf?[-.814,1.881,.492]:short?[-.861,1.797,.477]:[-.759,2.088,.372];
    f.loft("y",[[x-.019,y+.045,z+.056,short?.104:.066,.059,l.trim],
      [x-(leaf?.226:short?.147:.143),y+(leaf?.386:short?.314:.589),z+(leaf?.15:short?.123:.124),
        leaf?.112:.068,.053,steel],[...tip,0,0,steel]],4,OPEN);
    if(leaf && f.close)badge(f,[x-.02,y+.092,z+.149],.07,l.trim,dye(0x9b2330,4),Surface.Star);
    return [hand,leaf?[.236,.906,.199]:[.077,1.004,.374]];
  }
  if(p===7) {
    // A clasped command baton with an ivory end and crescent finial.
    const hand:Point=[-.149,1.022,.376];
    f.shaft([.082,.912,.351],[-.631,1.304,.329],.034,0x731a24,.041,l.metal,4,TOP);
    f.loft("y",[[-.647,1.215,.331,0,0,l.metal],[-.636,1.307,.329,.101,.082,GOLD],
      [-.629,1.428,.337,0,0,PALE]],4,OPEN,Surface.Rosette);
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
    f.loft("z",[[-.413,1.111,.143,.044,.051,INK],[-.438,1.187,.594,.056,.067,0x945926],
      [-.451,1.219,.771,.083,.086,GOLD]],f.close?6:4,TOP);
    if(f.close)f.loft("z",[[-.451,1.219,.774,.057,.061,0x14445a],[-.451,1.22,.801,0,0,0x80e7f6]],6,OPEN);
    return [hand,[.12,1.061,.312]];
  }
  if(p===9 || p===11) {
    const field=p===9;
    const hand:Point=field?[-.359,.899,.292]:[-.327,1.109,.402];
    const [x,y,z]=hand;
    f.shaft([x,y-.128,z-.047],[x,y+.093,z+.046],.048,field?0x713720:PALE,.052,GOLD,4,TOP);
    f.loft("z",[[x,y+.084,z-.048,.033,.044,INK],[x,y+.08,z+.173,field?.062:.044,.058,field?l.metal:0x4f5659],
      [x,y+(field?.029:.111),z+(field?.522:.423),.031,.039,0x343338]],f.close?4:3,TOP,Surface.Helmet);
    return [hand,field?[.22,.964,.234]:[.33,.751,.09]];
  }
  if(p===10) {
    // A slim ebony marshal's baton with two enamelled end caps.
    const hand:Point=[-.278,1.109,.326];
    f.shaft([-.104,.965,.298],[-.611,1.384,.379],.038,GOLD,.046,INK,4);
    f.shaft([-.578,1.354,.376],[-.683,1.445,.386],.054,l.metal,.071,GOLD,f.close?5:3);
    return [hand,[.214,.833,.196]];
  }
  if(p===12) {
    // Green-black field glasses in an open, supported pose.
    const hand:Point=[-.163,1.031,.351];
    for(const s of SIDES) {
      f.loft("z",[[s*.063,1.156,.289,.067,.067,INK],[s*.101,1.075,.395,.098,.079,0x51583d],
        [s*.094,.971,.501,.074,.083,INK]],f.close?5:3,TOP,Surface.Gaiter);
      if(f.close)f.loft("z",[[s*.094,.971,.507,.064,.067,0x174358],[s*.094,.977,.526,0,0,0x71d2cd]],4,OPEN);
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
