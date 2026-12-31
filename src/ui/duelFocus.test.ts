import {it,expect} from "vitest";
import {BattleFocus} from "./duelFocus";

it("keeps the replay on the main fight through a scattered raid, then follows the new front",()=>{
  const lens=new BattleFocus();
  lens.hit({x:6,z:10},5);
  lens.hit({x:10,z:12},5);
  expect(lens.centre(5)).toEqual({x:8,z:11});
  lens.hit({x:70,z:54},14,3);
  expect(lens.centre(14)?.x).toBeCloseTo(8);
  lens.hit({x:70,z:56},44);
  expect(lens.centre(44)?.x).toBeCloseTo(70);
  lens.reset();
  expect(lens.centre(3)).toBeUndefined();
  expect(lens.point).toBeUndefined();
});
