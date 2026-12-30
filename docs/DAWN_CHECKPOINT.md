# The Hearth Age · Village and movement checkpoint

The private release builds on the Hearth character checkpoint. The original source was Gonia25/long-march-rts at 6373c029d8983767d996fac96af237e81e9f2ea6. The earlier character report describes the previous build. This document describes the build that supersedes it.

## What appears in a skirmish

Start a Tiny River Valley skirmish. The default opening shows the new lodge, its fire, villagers, the surrounding huts, grazing animals and the river. Build additional structures and train other roles through the normal game. The cover image places reinforcements on the path to show their scale. No additional soldiers spawn for real players.

### Architecture and terrain

- The lodge has a recessed entrance, stone footing, roof vent, timbers and pegged ridge beams. The two embroidered banners move at their lower edges. The fire, sparks, glow and plume run in the renderer. The baked reed sheet comes from an original Blender scene. Reeds at the edges break the roof silhouette.
- The five decorative houses use the new dwelling mesh. They inherit the owner's color, make no contribution to population and still have no collision or production. Some can be omitted near water or other buildings. The placement data stays available to the path renderer even when a house is culled.
- The other nine completed Age 1 structures have dedicated construction details. Together they cost 13,237 triangles up close and 2,024 at combat distance. The previous costs were 7,018 and 5,300. New detail is concentrated where the player can see it. Foundation and scaffolding models retain the earlier design. Damaged buildings use the existing damage treatment on the revised models.
- Paths connect to doors and soften into the ground. Grass, tree cover, riverbank stones, reeds, foam, broken reflections and ground contact use map data. Resource art includes water pails, food baskets, ore and lumber. These shared environmental changes can remain visible after an age transition.
- Deer, boar and wolves keep their original rigs. The renderer adjusts fur, shape and distance detail. The boar uses an idle action when there is no grazing clip. Herds use eligible ground away from buildings and move by elapsed time. The simulation owns the harvest sites.

## Character geometry

| Subject | Previous | Current | Distant |
|---|---:|---:|---:|
| Clubman | 1,481 | 1,739 | 420 |
| Civilian I | 1,976 | 1,986 | 420 |
| Civilian II | 1,991 | 1,987 | 420 |
| Rock Slinger | 1,973 | 1,988 | 419 |
| Trail Scout | 1,898 | 1,960 | 419 |
| Hearth Shaman | 2,820 | 1,979 | 417 |
| Scorpion II | 1,898 | 1,973 | 420 |
| Spiked Ram Cart | 226 | 1,840 | 376 |

These are measured mesh triangles per instance, excluding carried resources and ground effects. Distance counts assume mesh simplification is available. If simplification fails the renderer retains the detailed mesh. If a model fails to load, its procedural fallback remains available. The two civilian appearances share one simulation definition.

The seven human GLBs share a 19-joint hierarchy and include 53 animation clips across the set. The cart uses five mechanical actions with independently rolling wheels, moving ram, recoil and breakaway roof. The runtime samples poses and normals once into GPU animation textures. Reusing the bone transforms in every sampled frame keeps this preparation step efficient. An isolated paired Chromium test on the seven loaded models measured a median 499 ms before this optimization and 214 ms after, with identical sampled position and normal data.

The game loads two kits concurrently. High quality uses 1,024-pixel square sheets, medium and automatic iPad use 768, and low uses 512. Across eight RGBA sheets with mipmaps, reducing the edge from 1,024 to 768 saves about 18.7 MiB. Animation samples remain unchanged. The on-screen texture estimate covers unit textures, building sheets and the shadow depth map. It omits other allocations including terrain, post-processing and driver overhead.

## Motion and play

- Foot travel drives stride and wheel phase. Short turns and pose blending reduce snapping between work, movement and attack. Opening villagers lose their display offsets after receiving an order.
- A spatial grid separates displayed fighters by up to 0.56 tile per actor. Picking and health bars use those displayed positions. Attacks, pathing, targeting, collision and ownership still use simulation coordinates. Some overlaps remain during dense battles. Scenery and work targets remain visual approximations.
- A controlled 20 vs 20 Clubman exercise counted every pair less than half a tile apart in each of 256 snapshots after damage began. The count fell from 5,703 before display spacing to 586 with it. These are repeated pair observations. This measures the spacing algorithm on one fight, separately from the timed benchmark.
- Workers face nearby sites, show six cargo types and trigger work details. The Shaman gestures near wounded allies. The movement code infers visible targets from snapshots. The Slinger releases its stone when the simulation applies damage. The visible flight and spark follow that instant. Genuine delayed damage would require a gameplay decision.
- Clubman cooldown remains 1.4 seconds in the data. The air and combat systems each decrement the same cooldown. The resulting roughly 0.7-second cadence persists. Changing it would alter match outcomes and deterministic replays. No simulation source, balance tables, research, player input rules or starting armies changed.

## Review and scope

The companion Armory allows inspection of current and previous units, clip phases and distance meshes. It uses a neutral stage and studio lighting to make differences visible. The film uses offline frame export. Timed runs and mobile touch checks are separate. A real iPad Safari session remains necessary to report device frame rate, memory pressure and sustained performance.

The nine workshop models, hero units, ram, woodland and fire were designed for this project. The playable version keeps the original interface and other ages. The service worker uses a fresh shell version so returning players can load the revised model files.
