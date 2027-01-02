/** Authored V2 local presentation only; no native rules, game state,
 * gameplay movement/targeting, mechanics, geometry or visibility changes.
 * These individually authored motifs/poses require runtime qualification. */
import type {LocalSignatureRecipe} from "./signatureRecipe";

export const MOUNTED_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({
  "scout_rider": {
    "id": "scout_rider",
    "visual": {
      "name": "Saffron Dust",
      "description": "a brief gold-brown accent brushes the mounted silhouette with a close ground fleck at actual contact, not a modified wake or path.",
      "shapeId": "dust_streak",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.12,
            0.1
          ],
          "scale": [
            0.41,
            0.13
          ],
          "rotation": -0.3,
          "start": 2.4,
          "span": 1.55,
          "width": 0.032,
          "opacity": 0.58,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.16,
            -0.04
          ],
          "scale": [
            0.1,
            0.07
          ],
          "rotation": 0.45,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.35,
          "palette": "earth"
        }
      ],
      "fadeFraction": 0.65,
      "particle": "grit"
    },
    "movement": {
      "name": "Saddle Ripple",
      "description": "rider silhouette rotates and returns with a gentle torso wave while the mount’s existing cadence stays independently stable and weight-bearing.",
      "gestureId": "saddle_wave",
      "bodyFamily": "horse",
      "prepare": [
        0.075,
        0.18,
        0.11,
        -0.085
      ],
      "release": [
        0.105,
        -0.24,
        0.2,
        0.095
      ],
      "settle": [
        0.038,
        0.115,
        -0.06,
        -0.045
      ],
      "settleFraction": 0.84,
      "travelAttenuation": 0.91,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "horse_archer": {
    "id": "horse_archer",
    "visual": {
      "name": "Steppe Feather",
      "description": "a pale sand-colored hairline accent accompanies the existing authorized arrow visual; at arrival it collapses into a pinpoint fragment.",
      "shapeId": "feather_line",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.08,
            0.22
          ],
          "scale": [
            0.46,
            0.045
          ],
          "rotation": -0.38,
          "start": 0.0,
          "span": 0.0,
          "width": 0.015,
          "opacity": 0.61,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            0.17,
            0.1
          ],
          "scale": [
            0.07,
            0.07
          ],
          "rotation": 0.48,
          "start": 0.0,
          "span": 0.0,
          "width": 0.013,
          "opacity": 0.35,
          "palette": "steel"
        }
      ],
      "fadeFraction": 0.48
    },
    "movement": {
      "name": "Windborne Poise",
      "description": "an expressive rider-only upper-body wave grows tall and narrows again while the mount’s existing gait carries uninterrupted weight beneath.",
      "gestureId": "rider_wave",
      "bodyFamily": "horse",
      "prepare": [
        0.035,
        0.13,
        0.23,
        -0.055
      ],
      "release": [
        0.055,
        -0.19,
        0.28,
        0.075
      ],
      "settle": [
        0.021,
        0.088,
        -0.09,
        -0.03
      ],
      "settleFraction": 0.7,
      "travelAttenuation": 0.85,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "cataphract": {
    "id": "cataphract",
    "visual": {
      "name": "Mail Sheen",
      "description": "an ultra-brief desaturated metallic wave travels across the existing armor silhouette, ending in a tiny silver contact glow.",
      "shapeId": "armor_sheen",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.06,
            0.18
          ],
          "scale": [
            0.44,
            0.17
          ],
          "rotation": 0.18,
          "start": 2.65,
          "span": 2.15,
          "width": 0.036,
          "opacity": 0.51,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.19,
            0.05
          ],
          "scale": [
            0.12,
            0.08
          ],
          "rotation": -0.28,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.37,
          "palette": "warmMetal"
        }
      ],
      "fadeFraction": 0.56,
      "particle": "alloy"
    },
    "movement": {
      "name": "Armored Wave",
      "description": "rider and mount form a strong collected silhouette, the upper body opens broadly, then regains center as the mount’s cadence remains authentic.",
      "gestureId": "armored_wave",
      "bodyFamily": "horse",
      "prepare": [
        0.13,
        0.14,
        0.18,
        -0.12
      ],
      "release": [
        0.17,
        -0.22,
        0.31,
        0.14
      ],
      "settle": [
        0.067,
        0.095,
        -0.1,
        -0.071
      ],
      "settleFraction": 0.93,
      "travelAttenuation": 0.92,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "merc_desert_raider": {
    "id": "merc_desert_raider",
    "visual": {
      "name": "Dune Silk",
      "description": "a brief ochre streak brushes the existing cloth and mount outline, with a fine sand-colored response only on actual contact.",
      "shapeId": "cloth_streak",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.15,
            0.18
          ],
          "scale": [
            0.36,
            0.078
          ],
          "rotation": -0.36,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.53,
          "palette": "earth"
        },
        {
          "kind": "arc",
          "offset": [
            0.17,
            0.1
          ],
          "scale": [
            0.24,
            0.085
          ],
          "rotation": 0.38,
          "start": 3.0,
          "span": 1.25,
          "width": 0.025,
          "opacity": 0.32,
          "palette": "warmMetal"
        }
      ],
      "fadeFraction": 0.68,
      "particle": "grit"
    },
    "movement": {
      "name": "Nomad Sway",
      "description": "an informal rider sway opens into a flowing asymmetrical theatrical gesture, then eases lightly back into saddle balance without modifying movement.",
      "gestureId": "nomad_sway",
      "bodyFamily": "horse",
      "prepare": [
        0.065,
        0.22,
        0.16,
        -0.065
      ],
      "release": [
        0.082,
        -0.3,
        0.26,
        0.085
      ],
      "settle": [
        0.025,
        0.14,
        -0.095,
        -0.037
      ],
      "settleFraction": 0.72,
      "travelAttenuation": 0.83,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "bastion_knight": {
    "id": "bastion_knight",
    "visual": {
      "name": "Ivory Pennant",
      "description": "an understated pale-gold flash accents the long carried silhouette and existing cloth, fading near the confirmed event contact.",
      "shapeId": "pennant_edge",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.05,
            0.23
          ],
          "scale": [
            0.49,
            0.15
          ],
          "rotation": -0.2,
          "start": 0.7,
          "span": 1.8,
          "width": 0.035,
          "opacity": 0.61,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0.16,
            0.07
          ],
          "scale": [
            0.2,
            0.052
          ],
          "rotation": 0.25,
          "start": 0.0,
          "span": 0.0,
          "width": 0.022,
          "opacity": 0.39,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            -0.2,
            0.11
          ],
          "scale": [
            0.08,
            0.08
          ],
          "rotation": -0.35,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.28,
          "palette": "steel"
        }
      ],
      "fadeFraction": 0.78
    },
    "movement": {
      "name": "Tournament Sculpture",
      "description": "the mounted figure rises into an imposing lengthened theatrical shape, then returns gradually through weighty shoulders while the mount remains firmly grounded.",
      "gestureId": "tournament_open",
      "bodyFamily": "horse",
      "prepare": [
        0.045,
        0.16,
        0.24,
        -0.095
      ],
      "release": [
        0.075,
        -0.25,
        0.35,
        0.125
      ],
      "settle": [
        0.035,
        0.12,
        -0.115,
        -0.074
      ],
      "settleFraction": 0.97,
      "travelAttenuation": 0.92,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "cuirassier": {
    "id": "cuirassier",
    "visual": {
      "name": "Polished Cuirass Glow",
      "description": "a quick muted steel reflection sweeps across the rider’s existing armor silhouette and finishes as one fine warm contact glint.",
      "shapeId": "polished_sheen",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.06,
            0.19
          ],
          "scale": [
            0.38,
            0.16
          ],
          "rotation": -0.1,
          "start": 3.3,
          "span": 1.85,
          "width": 0.039,
          "opacity": 0.64,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.19,
            0.04
          ],
          "scale": [
            0.11,
            0.08
          ],
          "rotation": 0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.36,
          "palette": "warmMetal"
        }
      ],
      "fadeFraction": 0.54
    },
    "movement": {
      "name": "Imperial Saddle Rise",
      "description": "the rider’s dramatic vertical torso expansion flows into a composed broader shape, then settles in a graceful wave above authentic mount movement.",
      "gestureId": "imperial_rise",
      "bodyFamily": "horse",
      "prepare": [
        0.06,
        0.13,
        0.22,
        -0.08
      ],
      "release": [
        0.09,
        -0.18,
        0.27,
        0.11
      ],
      "settle": [
        0.045,
        0.08,
        -0.1,
        -0.067
      ],
      "settleFraction": 0.87,
      "travelAttenuation": 0.89,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "dragoon": {
    "id": "dragoon",
    "visual": {
      "name": "Saddle Smoke Ribbon",
      "description": "a tiny pale amber wisp briefly floats near the existing visible event, narrowing into a subtle silver point before fading.",
      "shapeId": "smoke_ribbon",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.1,
            0.19
          ],
          "scale": [
            0.31,
            0.095
          ],
          "rotation": 0.34,
          "start": 0.5,
          "span": 1.4,
          "width": 0.032,
          "opacity": 0.49,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.16,
            0.12
          ],
          "scale": [
            0.08,
            0.065
          ],
          "rotation": -0.25,
          "start": 0.0,
          "span": 0.0,
          "width": 0.015,
          "opacity": 0.38,
          "palette": "steel"
        }
      ],
      "fadeFraction": 0.6,
      "particle": "soot"
    },
    "movement": {
      "name": "Mounted Comma",
      "description": "the rider makes a rounded compact torso accent that returns through a delicate collarbone and shoulder settle while the mount maintains balance.",
      "gestureId": "mounted_comma",
      "bodyFamily": "horse",
      "prepare": [
        0.085,
        0.15,
        0.09,
        -0.105
      ],
      "release": [
        0.11,
        -0.2,
        0.15,
        0.125
      ],
      "settle": [
        0.052,
        0.09,
        -0.055,
        -0.075
      ],
      "settleFraction": 0.79,
      "travelAttenuation": 0.91,
      "alternateTwist": true
    },
    "signal": "release"
  }
});
