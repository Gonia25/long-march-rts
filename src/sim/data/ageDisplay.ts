import currentAges from "../../../data/ages.json" with { type: "json" };

// The previous service worker can still supply an older ages.json during
// the first navigation after a deployment. Source display labels from this
// build, but leave all validated fetched IDs, costs and rules untouched.
const labels=new Map(currentAges.map(age=>[age.id,age.name]));

export function ageDisplayName(id:number,fallback:string):string {
  return labels.get(id)??fallback;
}
