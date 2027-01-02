import type { GraphicsQualityPreset } from "../render/types";
import type { OptionsValues } from "./screens/types";

export interface GraphicsDisplaySettings {
  dynamicShadows:boolean;
  treeShadows:boolean;
  cinematicColorGrade:boolean;
}

export interface PlayerSettings extends GraphicsDisplaySettings {
  quality?:GraphicsQualityPreset;
  leftHanded:boolean;
  lasso:boolean;
  showPerformance:boolean;
}
const KEY="lm-player-settings-1";
const defaults: PlayerSettings={leftHanded:false,lasso:false,showPerformance:false,
  dynamicShadows:true,treeShadows:true,cinematicColorGrade:true};

function quality(id:unknown):GraphicsQualityPreset|undefined {
  return id==="auto_ipad" || id==="medium" || id==="low" || id==="high" ? id : undefined;
}

function read():PlayerSettings {
  try {
    const value=JSON.parse(localStorage.getItem(KEY)??"null") as PlayerSettings|null;
    if(!value) return defaults;
    const preset=quality(value.quality);
    return {
      leftHanded:value.leftHanded===true,lasso:value.lasso===true,
      showPerformance:value.showPerformance===true,...(preset?{quality:preset}:{}),
      dynamicShadows:value.dynamicShadows!==false,treeShadows:value.treeShadows!==false,
      cinematicColorGrade:value.cinematicColorGrade!==false,
    };
  } catch {return defaults;}
}

let active=read();
export function playerSettings():PlayerSettings {return active;}

export function storePlayerSettings(values: OptionsValues):PlayerSettings {
  const preset=quality(values.graphicsPreset);
  active={
    leftHanded:values.leftHandedHud,lasso:values.lassoDefault,
    showPerformance:values.showPerformance??active.showPerformance,...(preset?{quality:preset}:{}),
    dynamicShadows:values.dynamicShadows??active.dynamicShadows,treeShadows:values.treeShadows??active.treeShadows,
    cinematicColorGrade:values.cinematicColorGrade??active.cinematicColorGrade,
  };
  try {localStorage.setItem(KEY,JSON.stringify(active));} catch { /* Session-only when storage is disabled. */ }
  return active;
}

/** Display preferences are local to the renderer, never simulation or save rules. */
export function applyGraphicsDisplaySettings(renderer:{
  setDynamicShadows(enabled:boolean):void;
  setTreeShadows(enabled:boolean):void;
  setCinematicColorGrade(enabled:boolean):void;
}, settings:GraphicsDisplaySettings=playerSettings()):void {
  renderer.setDynamicShadows(settings.dynamicShadows);
  renderer.setTreeShadows(settings.treeShadows);
  renderer.setCinematicColorGrade(settings.cinematicColorGrade);
}
