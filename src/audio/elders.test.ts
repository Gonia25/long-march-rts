import { describe, expect, it } from "vitest";
import { readFileSync, statSync } from "node:fs";
import { ElderCalls, regionOf } from "./elders";
import { REGIONAL_LINES } from "./regionalClips";

describe("Hearth elders", () => {
  it("covers the whole roster, with one small bank per region and disjoint speech", () => {
    const roster = JSON.parse(readFileSync("data/civilizations.json","utf8")) as {id:string}[];
    const greetings:string[] = [];
    let count=0;
    for(const [region,bank] of Object.entries(REGIONAL_LINES)) {
      expect(statSync("public/assets/age1/audio/elders/"+region+".mp3").size).toBeLessThan(120000);
      let end=0;
      for(const [name,[start,length]] of Object.entries(bank)) {
        if(name.startsWith("civ_")) {
          greetings.push(name);
          expect(regionOf(name)).toBe(region);
        }
        expect(start).toBeGreaterThan(end+.1);
        expect(length).toBeGreaterThan(1);
        end=start+length;
        count++;
      }
    }
    expect(greetings.sort()).toEqual(roster.map(c=>c.id).sort());
    expect(count).toBe(49);
    expect(regionOf("toString")).toBeUndefined();
  });
  it("waits for the opening signal and acknowledgement, and never repeats the greeting", () => {
    const elder=new ElderCalls("civ_valen","timber");
    elder.offer("opening",0);
    elder.visit(true,.1);
    expect(elder.take(.8,0)).toBeUndefined();
    expect(elder.take(1.5,1.8)).toBeUndefined();
    expect(elder.take(2,1.8)?.slice).toEqual(REGIONAL_LINES.timber.civ_valen);
    elder.offer("opening",100);
    expect(elder.take(102,1.8)).toBeUndefined();
  });
  it("calls out new problems, suppresses old save events and cancels resolved complaints", () => {
    const elder=new ElderCalls("civ_solari","sun");
    const report={pop:10,popCap:10,report:{learned:["tools"]}};
    elder.observe(report,0);
    expect(elder.take(.5,0)).toBeUndefined();
    elder.observe({...report,pop:9},1);
    elder.observe(report,1.1);
    elder.observe({...report,popCap:12},1.2);
    expect(elder.take(2,0)).toBeUndefined();
    elder.observe(report,3);
    expect(elder.take(3.5,0)?.kind).toBe("housing");
    elder.observe({...report,report:{learned:["tools","stone"]}},11);
    expect(elder.take(11.5,0)?.kind).toBe("insight");
  });
  it("replaces a pending line on danger, then discards stale and repeated calls", () => {
    const elder=new ElderCalls("civ_solari","sun");
    elder.visit(true,5);
    elder.offer("warning",5.2);
    elder.offer("fire",5.3);
    elder.offer("help",5.32);
    expect(elder.take(6,0)?.kind).toBe("fire");
    elder.offer("fire",13);
    expect(elder.take(14,0)).toBeUndefined();
    elder.offer("help",23);
    expect(elder.take(29,0)).toBeUndefined();
    elder.offer("help",30);
    expect(elder.take(31,0)?.kind).toBe("help");
  });
});
