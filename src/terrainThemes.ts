/** A terrain art identity is presentation metadata, not map generation,
 * pathing or simulation. Old saves and unknown values retain original art. */
export const TERRAIN_THEMES = [
  {id:"original",name:"Classic landscape",description:"The existing natural terrain and material palette."},
  {id:"primal",name:"Primal · living plains",description:"Lush grasses, fertile earth and vibrant natural land."},
  {id:"classical",name:"Classical · sunlit countryside",description:"Warm soils and weathered stone around ancient towns."},
  {id:"medieval",name:"Medieval · old kingdoms",description:"Rich, mottled field soils and worn countryside."},
  {id:"wartime",name:"Industrial · weathered land",description:"Gray earth, stony texture and traces of disrupted ground."},
  {id:"modern",name:"Modern · maintained landscape",description:"Brighter managed vegetation, patterned ground and clean surfaces."},
  {id:"lunar",name:"Lunar · silver regolith",description:"Cool mineral surfaces and dusty, crater-like terrain detail."},
  {id:"mars",name:"Mars · rust frontier",description:"Oxide-red sand, rocky mineral textures and dusty ridges."},
  {id:"singularity",name:"Singularity · engineered world",description:"A futuristic landscape with controlled, technologically advanced surface textures."},
] as const;
export type TerrainThemeId=typeof TERRAIN_THEMES[number]["id"];
export type TerrainThemeChoice=TerrainThemeId|"auto_age";
export const TERRAIN_CHOICES=[{id:"auto_age",name:"Match starting age",description:"Choose the landscape art from the starting age; it stays consistent throughout the match."},...TERRAIN_THEMES] as const;
export function isTerrainThemeChoice(value:unknown):value is TerrainThemeChoice {return TERRAIN_CHOICES.some(x=>x.id===value);}
export function resolveTerrainTheme(choice:unknown,startAge:number):TerrainThemeId {
  if(!isTerrainThemeChoice(choice))return "original";
  if(choice!=="auto_age")return choice;
  if(startAge<=3)return "primal";
  if(startAge<=5)return "classical";
  if(startAge<=8)return "medieval";
  if(startAge<=11)return "wartime";
  if(startAge<=15)return "modern";
  if(startAge===16)return "mars";
  if(startAge===17)return "lunar";
  return "singularity";
}
