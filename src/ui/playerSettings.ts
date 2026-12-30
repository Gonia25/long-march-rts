import type { GraphicsQualityPreset } from "../render/types";
import type { OptionsValues } from "./screens/types";

export interface PlayerSettings {
  quality?:GraphicsQualityPreset;
  leftHanded:boolean;
  lasso:boolean;
}
const KEY="lm-player-settings-1";
const defaults: PlayerSettings={leftHanded:false,lasso:false};

function quality(id:unknown):GraphicsQualityPreset|undefined {
  return id==="auto_ipad" || id==="medium" || id==="low" || id==="high" ? id : undefined;
}

function read():PlayerSettings {
  try {
    const value=JSON.parse(localStorage.getItem(KEY)??"null") as PlayerSettings|null;
    if(!value) return defaults;
    const preset=quality(value.quality);
    return {leftHanded:value.leftHanded===true,lasso:value.lasso===true,...(preset?{quality:preset}:{})};
  } catch {return defaults;}
}

let active=read();
export function playerSettings():PlayerSettings {return active;}

export function storePlayerSettings(values: OptionsValues):PlayerSettings {
  const preset=quality(values.graphicsPreset);
  active={leftHanded:values.leftHandedHud,lasso:values.lassoDefault,...(preset?{quality:preset}:{})};
  try {localStorage.setItem(KEY,JSON.stringify(active));} catch { /* Session-only when storage is disabled. */ }
  return active;
}
