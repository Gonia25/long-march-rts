/** Walker sizes and gestures are visual properties. The signed foot-travel
 * byte after Form.fit is also the source of the strategic step and of the
 * locomotion clock. A larger model needs longer between foot plants. */
export const WALKER_STEP = 1.79;

interface WalkerProfile {
  variant:number;
  scale:number;
  step:number;
  recovery:number;
}

const profiles:Record<string,WalkerProfile>={
  combat_walker:        {variant:0,scale:1,    step:13,recovery:13},
  stellar_siege_titan:  {variant:1,scale:1.236,step:16,recovery:17},
  singularity_colossus: {variant:2,scale:1.329,step:18,recovery:19},
  swarm_titan:          {variant:3,scale:1.113,step:15,recovery:16},
  siege_walker:         {variant:4,scale:1,    step:15,recovery:15},
  laser_aa_walker:      {variant:5,scale:1,    step:15,recovery:7},
  aa_mech:              {variant:6,scale:.793, step:11,recovery:8},
  plasma_suppressor:    {variant:7,scale:1,    step:10,recovery:10},
};

export function walkerProfile(id:string):WalkerProfile {
  const profile=profiles[id];
  if (!profile) throw Error("Missing walker profile for "+id);
  return profile;
}
