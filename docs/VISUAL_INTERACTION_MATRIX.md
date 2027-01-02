# Observed contact presentation — interaction matrix, first qualified batch

This is **cosmetic game presentation only**. Native simulation determines whether an event is legal, which actor was contacted, actual HP change and whether an actor or building was removed. The renderer cannot grant a new attack, knockback, dismount, stun, area effect, trajectory, damage or outcome. No gore or wound art is added. A missing actor behind fog is not a confirmed removal.

## Audit

The renderer already has a broad material vocabulary in `combatArt.ts` (cloth, guarded, mounted, armor/machine, hull/water, timber, masonry/concrete, earth, energy and air), source families in `contactArt.ts`, native paired handles in `DirectContacts`, independent observed field events, and existing pose/fall/destruction systems. A contact uses the true visible source and recipient and is gated by a consecutive native tick, continuity, HP reduction or a confirmed visible removal. The existing generic material response and flight exposure remain unchanged.

The main weakness: a heavy thrown-stone contact, a short historical blade contact and a pole/shaft contact against the same cloth or guarded actor can read as very similar particle puffs. The same receiver can also look much the same on a surviving hit versus a confirmed removal. The existing outcome remains authoritative; this patch only adds a richer material-specific cosmetic accent when budget permits.

## First opt-in priorities

| Native visual source family | Actual observed receiving surface | Four authored contact gestures (mark, material, cloud, finish) |
|---|---|---|
| Torsion Catapult / Trebuchet | soft or guarded actor | Short split chipped-stone impression; stone flecks; compact neutral dust; faint settling grit, richer only when removed |
| Torsion Catapult / Trebuchet | mounted actor | Split stone impression; low grit; neutral dusty contact; hoof-level settling grit, richer only on confirmed removal (no invented dismount) |
| Torsion Catapult / Trebuchet | hard armor or machine | Brief angled spark impression; stone fragments; chalk dust; dark local settling soot |
| Torsion Catapult / Trebuchet | timber | Split stone impression; woody chips; wood dust; brief splinter settlement |
| Torsion Catapult / Trebuchet | masonry/concrete | Split gray stone impression; mortar fragments; chalk cloud; low grit finish |
| Torsion Catapult / Trebuchet | wet hull/water | Short waterline curl; splash droplets; neutral puff; spray settles |
| Historical blade / axe | soft, guarded, mounted or hard | Short diagonal blade glint; cloth or appropriate hard material flecks; muted material cloud; controlled local finish |
| Historical pole | soft, guarded, mounted or hard | Tight contact point mark; material flecks; compact neutral cloud; local settling finish |
| Historical bow / crossbow | soft, guarded, mounted, hard, timber or masonry | Small snapping mark, not a new flight; tiny receiving-material fleck; compact cloud; low settling finish |
| Historical mounted melee | soft, guarded, mounted or hard | Wider lateral contact sweep; receiving material accents; compact neutral cloud; low settling grit or material cue |
| Historical ram / war cart | soft, guarded, mounted, hard, timber, masonry or earth | Short pressure-side impression; receiving material fragments; compact cloud; settling finish |

The curated source-ID map and receiver-specific records in `interactionArt.ts` are the authoritative compact implementation, including supported less-common visible historical contact pairings. A recipe's existence does **not** mean that the game permits that unit to attack that receiver. Only an observed and validated game contact can invoke it. Unlisted pairs, utilities, support actors, future-exclusive Colossus/Avatar/synthetic effects, and energy/air receivers retain their existing visuals in this batch.

## Outcome matrix

| Native outcome | Added detail |
|---|---|
| No confirmed visible contact, unchanged HP, concealed or nonconsecutive packet | No accent |
| Surviving visible receiver with actual HP loss | Brief, material-specific contact + one small settling cue |
| Confirmed visible unit removal | Same genuine contact + richer localized material settlement; native fall/removal still owns body state |
| Confirmed visible structure destruction | Same genuine contact + richer localized material settlement; existing collapse/after-math remains authoritative |

Four gestures are kept within the existing particle capacity and reserve. No new mesh, texture, damage decal, projectile/trajectory, simulation state, geometry deformation, hidden information or independent gameplay event. This is first opt-in visual coverage; source families not selected here remain unchanged, not marked complete.

## Exact-ID wave 1 and fitted receiver face

The first contact-only atlas implementation wave replaces the new generic accent **only** for Trebuchet, Torsion Catapult, Banner Legionary, Bastion Greatsword, Heavy Crossbowman and Halberdier with their respective two named art motifs in `individualContactArt.ts`. All other historical matrix rows retain their fallback; machine/support exclusive presentation is untouched.

The visible source direction selects a coarse exterior of the already-rendered recipient's fitted body/hull envelope or structure footprint. That cosmetic position is shared by the existing renderer's contact/flight endpoint and the new marks for opted historical contacts. It is not a simulation collision, trajectory, targeting or damage change, and does not fabricate a head/limb hit. For observed model overlap, missing/degenerate geometry, or discontinuous receiver motion, keep the established generic visual fallback and skip the detailed embellishment. The underlying native actor position, health, event and outcome are unchanged.

## Exact-ID wave 2

Adds the frozen individually named two-contact-art compositions for Copper Axeman, Flint Spearman, Alloy Phalanx, Shortbowman, Composite Bowman, Mounted Archer, Banner Cataphract, Bastion Lancer, Ironclad Battering Ram and Copper-Axled War-Cart. Each keeps the small existing reserve, recipient material distinction and confirmed outcome gating.

When the separately registered shared display surface adapter is present for a visible animated kit, the historical contact path uses its actual current sampled model triangle surface point first. Missing/primal kit geometry retains the documented oriented receiving-envelope fallback, and structure footprints use the existing exterior estimate. No new gameplay collision or anatomical hit detail is asserted. The exact recipient point remains shared with the existing renderer's visual flight and mark, without changing simulation.
