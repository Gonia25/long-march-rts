import { InstancedBufferAttribute } from "three";
import { describe, expect, it } from "vitest";
import { TEAM_COLOR_COUNT, TEAM_COLORS_HEX, teamColorRgb } from "./teamColors";
import { writeInstanceTeamColors } from "./shaders";

describe("owner pigment identity", () => {
  it("keeps all eight owner slots distinct and writes the actual slot to the GPU", () => {
    expect(TEAM_COLORS_HEX).toHaveLength(TEAM_COLOR_COUNT);
    expect(new Set(TEAM_COLORS_HEX).size).toBe(TEAM_COLOR_COUNT);
    const owners = [5, 0, 7, 1, 4, 3, 6, 2];
    const attr = new InstancedBufferAttribute(new Float32Array(owners.length*4),4);
    for(let i=0;i<owners.length;i++)attr.setW(i, i/8);
    writeInstanceTeamColors(attr, owners);
    for(let i=0;i<owners.length;i++) {
      const {r,g,b}=teamColorRgb(owners[i]!);
      expect([r,g,b].every(v=>v>=0&&v<=1)).toBe(true);
      expect([attr.getX(i),attr.getY(i),attr.getZ(i)]).toEqual([r,g,b].map(Math.fround));
      expect(attr.getW(i)).toEqual(i/8);
    }
  });
  it("keeps the first two factions strongly opposed even under severe red/green confusion", () => {
    // Deuteranopic and protanopic display projections (linear-light).
    // We assert the cool/warm pair remains visually distinct rather than
    // claiming every eight-player combination is distinguishable by hue alone.
    const blues=teamColorRgb(0), reds=teamColorRgb(1);
    const project=(rgb:ReturnType<typeof teamColorRgb>,m:number[][])=>{
      const x=[rgb.r**2.2,rgb.g**2.2,rgb.b**2.2];
      return m.map(row=>row.reduce((sum,c,i)=>sum+c*x[i]!,0));
    };
    for(const matrix of [
      [[.367322,.860646,-.227968],[.280085,.672501,.047413],[-.01182,.04294,.968881]],
      [[.152286,1.052583,-.204868],[.114503,.786281,.099216],[-.003882,-.048116,1.051998]],
    ]) {
      const a=project(blues,matrix), b=project(reds,matrix);
      expect(Math.abs(a[2]!-b[2]!)).toBeGreaterThan(.70);
    }
  });
});
