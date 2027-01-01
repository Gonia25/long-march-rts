import {describe,expect,it} from "vitest";
import {placementRiskCopy} from "../../src/ui/placementRiskCopy";
describe("authoritative placement warning display",()=>{
  it("preserves old worker-only and producer-only warnings and override",()=>{
    expect(placementRiskCopy(1)).toEqual({title:"Keep the supply route open?",text:"This placement may cut off 1 working civilian from their resources or drop-off. Choose a different site, or build anyway."});
    expect(placementRiskCopy(0,1)).toEqual({title:"Keep routes and exits open?",text:"This placement may block the last exit for new units at 1 production building. Choose a different site, or build anyway."});
  });
  it("explains an unreachable site without asserting a placement prohibition",()=>{
    const copy=placementRiskCopy(0,0,2);
    expect(copy.title).toBe("Can your builders reach this site?");
    expect(copy.text).toBe("No selected civilian can reach 2 proposed foundations from their current positions. Choose a different site, or build anyway.");
    const combined=placementRiskCopy(2,1,1);
    expect(combined.text).toContain("2 working civilians");
    expect(combined.text).toContain("1 production building");
    expect(combined.text).toContain("1 proposed foundation");
    expect(combined.text).toContain("build anyway");
  });
});
