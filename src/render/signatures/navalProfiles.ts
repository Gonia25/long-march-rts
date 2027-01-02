/** Authored V2 local presentation recipes only. No native rules, geometry,
 * gameplay state, mechanisms or control behavior. These rows are candidates,
 * not claims of rendered quality/acceptance. Every motif and pose coefficient
 * is individually authored and requires actual rig/event/render qualification. */
import type {LocalSignatureRecipe} from "./signatureRecipe";

export const NAVAL_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({
  "river_galley": {
    "id": "river_galley",
    "visual": {
      "name": "Copper Foam",
      "description": "a thin orange-copper reflection breaks across a small patch of visible water at the event response and fades into the hull’s wake.",
      "shapeId": "water_reflection",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.1,
            0.1
          ],
          "scale": [
            0.43,
            0.09
          ],
          "rotation": -0.18,
          "start": 3.2,
          "span": 1.8,
          "width": 0.032,
          "opacity": 0.56,
          "palette": "warmMetal"
        },
        {
          "kind": "bar",
          "offset": [
            0.18,
            0.04
          ],
          "scale": [
            0.23,
            0.045
          ],
          "rotation": 0.24,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.33,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "River Bow Dip",
      "description": "the slim hull gives a modest asymmetric bow-side settling gesture, restores its level and resumes the authentic water movement.",
      "gestureId": "bow_dip",
      "bodyFamily": "vessel",
      "prepare": [
        0.029,
        0.073,
        0.0,
        -0.105
      ],
      "release": [
        0.05,
        -0.09,
        0.0,
        0.12
      ],
      "settle": [
        0.024,
        0.045,
        0.0,
        -0.065
      ],
      "settleFraction": 0.84,
      "travelAttenuation": 0.75,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "heavy_quadrireme": {
    "id": "heavy_quadrireme",
    "visual": {
      "name": "Marble Wake Accent",
      "description": "a bright pale silver ripple momentarily borders the broad hull at authorized event and dissolves into dark water.",
      "shapeId": "pale_ripple",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.06,
            0.16
          ],
          "scale": [
            0.51,
            0.1
          ],
          "rotation": 0.07,
          "start": 3.0,
          "span": 2.2,
          "width": 0.039,
          "opacity": 0.64,
          "palette": "steel"
        },
        {
          "kind": "arc",
          "offset": [
            0.17,
            0.06
          ],
          "scale": [
            0.32,
            0.065
          ],
          "rotation": -0.16,
          "start": 3.2,
          "span": 1.3,
          "width": 0.027,
          "opacity": 0.34,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Capital Roll",
      "description": "the deep hull makes a slow composed side-to-center body settle, the existing deck follows the mass rather than visibly snapping.",
      "gestureId": "capital_roll",
      "bodyFamily": "vessel",
      "prepare": [
        0.04,
        0.065,
        0.0,
        -0.11
      ],
      "release": [
        0.065,
        -0.085,
        0.0,
        0.125
      ],
      "settle": [
        0.042,
        0.05,
        0.0,
        -0.088
      ],
      "settleFraction": 0.98,
      "travelAttenuation": 0.81,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "war_trireme": {
    "id": "war_trireme",
    "visual": {
      "name": "Sea Bronze Spark",
      "description": "a very short cool-bronze glimmer at the existing hull-side event and a tiny teal ripple on confirmed water response.",
      "shapeId": "sea_spark",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.14,
            0.13
          ],
          "scale": [
            0.11,
            0.09
          ],
          "rotation": 0.37,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.56,
          "palette": "warmMetal"
        },
        {
          "kind": "arc",
          "offset": [
            0.16,
            0.06
          ],
          "scale": [
            0.27,
            0.075
          ],
          "rotation": -0.24,
          "start": 3.25,
          "span": 1.3,
          "width": 0.024,
          "opacity": 0.35,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Oar Rhythm Pause",
      "description": "the hull makes one crisp asymmetric body accent before returning to the existing quick rowing/gliding cadence, no additional launch.",
      "gestureId": "rhythm_pause",
      "bodyFamily": "vessel",
      "prepare": [
        0.02,
        0.095,
        0.0,
        -0.065
      ],
      "release": [
        0.032,
        -0.12,
        0.0,
        0.085
      ],
      "settle": [
        0.015,
        0.06,
        0.0,
        -0.04
      ],
      "settleFraction": 0.63,
      "travelAttenuation": 0.72,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "war_galleon": {
    "id": "war_galleon",
    "visual": {
      "name": "Salt Cinder",
      "description": "a muted amber-gray flash curls briefly into a sea-salt haze at actual visible event, matched by a short foam accent only if justified.",
      "shapeId": "salt_cinder",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.1,
            0.16
          ],
          "scale": [
            0.35,
            0.12
          ],
          "rotation": -0.25,
          "start": 0.7,
          "span": 1.8,
          "width": 0.04,
          "opacity": 0.48,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.18,
            0.09
          ],
          "scale": [
            0.12,
            0.065
          ],
          "rotation": 0.17,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.29,
          "palette": "cloth"
        }
      ]
    },
    "movement": {
      "name": "Sailcloth Roll",
      "description": "the large ship’s broad shape sways into a dignified one-sided visual accent before returning to level; authored sail cloth settles secondarily.",
      "gestureId": "sailcloth_roll",
      "bodyFamily": "vessel",
      "prepare": [
        0.035,
        0.073,
        0.0,
        -0.13
      ],
      "release": [
        0.055,
        -0.09,
        0.0,
        0.145
      ],
      "settle": [
        0.04,
        0.055,
        0.0,
        -0.095
      ],
      "settleFraction": 0.98,
      "travelAttenuation": 0.8,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "frigate": {
    "id": "frigate",
    "visual": {
      "name": "Whitecap Stitch",
      "description": "a tiny blue-white visual accent crosses a short section of existing hull-side silhouette and disappears into verified water response.",
      "shapeId": "whitecap_stitch",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.13,
            0.14
          ],
          "scale": [
            0.35,
            0.055
          ],
          "rotation": -0.15,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.61,
          "palette": "cloth"
        },
        {
          "kind": "arc",
          "offset": [
            0.18,
            0.05
          ],
          "scale": [
            0.26,
            0.065
          ],
          "rotation": 0.2,
          "start": 3.3,
          "span": 1.55,
          "width": 0.023,
          "opacity": 0.39,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Keel Courtesy",
      "description": "a slim graceful hull lean straightens through a smooth quick leveling sway, matching the escort’s lively actual travel without extra displacement.",
      "gestureId": "keel_courtesy",
      "bodyFamily": "vessel",
      "prepare": [
        0.02,
        0.105,
        0.0,
        -0.065
      ],
      "release": [
        0.038,
        -0.125,
        0.0,
        0.09
      ],
      "settle": [
        0.015,
        0.071,
        0.0,
        -0.043
      ],
      "settleFraction": 0.67,
      "travelAttenuation": 0.72,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "ironclad": {
    "id": "ironclad",
    "visual": {
      "name": "Rivet Glimmer",
      "description": "a restrained strip of reflected copper-gray light briefly dances across the existing armored hull surface, disappears into a confirmed water ripple.",
      "shapeId": "rivet_glimmer",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.04,
            0.13
          ],
          "scale": [
            0.47,
            0.06
          ],
          "rotation": 0.08,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.48,
          "palette": "warmMetal"
        },
        {
          "kind": "arc",
          "offset": [
            0.15,
            0.06
          ],
          "scale": [
            0.23,
            0.065
          ],
          "rotation": -0.18,
          "start": 3.1,
          "span": 1.4,
          "width": 0.025,
          "opacity": 0.33,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Iron Hull Nod",
      "description": "the low massive hull makes one compact bow-centered visual jolt, followed by slow steady leveling and native water motion.",
      "gestureId": "iron_hull_nod",
      "bodyFamily": "vessel",
      "prepare": [
        0.055,
        0.045,
        0.0,
        -0.135
      ],
      "release": [
        0.075,
        -0.053,
        0.0,
        0.15
      ],
      "settle": [
        0.052,
        0.03,
        0.0,
        -0.105
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.83,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "attack_sub": {
    "id": "attack_sub",
    "visual": {
      "name": "Midnight Ripple",
      "description": "a tiny dark-blue water shimmer appears only around confirmed visible event; it is absent when native concealment blocks visibility.",
      "shapeId": "midnight_ripple",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.07,
            0.09
          ],
          "scale": [
            0.3,
            0.075
          ],
          "rotation": -0.2,
          "start": 3.2,
          "span": 1.5,
          "width": 0.025,
          "opacity": 0.26,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.12,
            0.05
          ],
          "scale": [
            0.1,
            0.06
          ],
          "rotation": 0.16,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.17,
          "palette": "stone"
        }
      ]
    },
    "movement": {
      "name": "Deep Hull Breathe",
      "description": "a suave low-amplitude whole-hull rise-and-level impression follows the authorized accent, preserving actual native depth and route.",
      "gestureId": "deep_hull_breathe",
      "bodyFamily": "vessel",
      "prepare": [
        0.014,
        0.045,
        0.0,
        -0.055
      ],
      "release": [
        0.022,
        -0.06,
        0.0,
        0.065
      ],
      "settle": [
        0.018,
        0.035,
        0.0,
        -0.045
      ],
      "settleFraction": 0.92,
      "travelAttenuation": 0.82,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "gunboat_destroyer": {
    "id": "gunboat_destroyer",
    "visual": {
      "name": "Pale Wake Notch",
      "description": "one narrow off-white sea reflection accent briefly appears at the existing hull event and resolves into actual water response.",
      "shapeId": "wake_notch",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.1,
            0.11
          ],
          "scale": [
            0.34,
            0.055
          ],
          "rotation": -0.17,
          "start": 0.0,
          "span": 0.0,
          "width": 0.022,
          "opacity": 0.55,
          "palette": "cloth"
        },
        {
          "kind": "arc",
          "offset": [
            0.15,
            0.05
          ],
          "scale": [
            0.22,
            0.055
          ],
          "rotation": 0.25,
          "start": 3.3,
          "span": 1.1,
          "width": 0.024,
          "opacity": 0.31,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Escort Bow Stitch",
      "description": "a fast compact bow-side settling gesture follows an authorized event, then hull straightens in a smooth naval cadence.",
      "gestureId": "escort_bow_stitch",
      "bodyFamily": "vessel",
      "prepare": [
        0.021,
        0.11,
        0.0,
        -0.077
      ],
      "release": [
        0.035,
        -0.13,
        0.0,
        0.096
      ],
      "settle": [
        0.018,
        0.06,
        0.0,
        -0.049
      ],
      "settleFraction": 0.65,
      "travelAttenuation": 0.76,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "dreadnought_bb": {
    "id": "dreadnought_bb",
    "visual": {
      "name": "Admiral’s Smoke Pearl",
      "description": "a limited cool-gray puff highlights one small existing hull area at confirmed event and fades into the actual water response.",
      "shapeId": "smoke_pearl",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.13,
            0.19
          ],
          "scale": [
            0.25,
            0.15
          ],
          "rotation": 0.08,
          "start": 0.0,
          "span": 0.0,
          "width": 0.034,
          "opacity": 0.44,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.11,
            0.12
          ],
          "scale": [
            0.19,
            0.12
          ],
          "rotation": -0.13,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.29,
          "palette": "cloth"
        }
      ],
      "particle": "soot"
    },
    "movement": {
      "name": "Harbor Monument",
      "description": "the large ship’s mass visibly bows in a long contained side-to-center gesture, returning to a dignified stable hull instead of mechanical shaking.",
      "gestureId": "harbor_monument",
      "bodyFamily": "vessel",
      "prepare": [
        0.058,
        0.055,
        0.0,
        -0.145
      ],
      "release": [
        0.085,
        -0.065,
        0.0,
        0.17
      ],
      "settle": [
        0.068,
        0.045,
        0.0,
        -0.12
      ],
      "settleFraction": 1.0,
      "travelAttenuation": 0.85,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "fleet_carrier": {
    "id": "fleet_carrier",
    "visual": {
      "name": "Deck Signal Flare",
      "description": "a single small warm-white signal-like accent highlights a legitimate existing carrier/deployment event, with no invented aircraft or launch.",
      "shapeId": "deck_signal",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.19,
            0.15
          ],
          "scale": [
            0.17,
            0.075
          ],
          "rotation": 0.02,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.52,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0.04,
            0.15
          ],
          "scale": [
            0.14,
            0.065
          ],
          "rotation": 0.0,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.36,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            0.22,
            0.15
          ],
          "scale": [
            0.12,
            0.055
          ],
          "rotation": -0.04,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.24,
          "palette": "cloth"
        }
      ]
    },
    "movement": {
      "name": "Floating Platform Settle",
      "description": "the broad deck takes an understated, slow-looking load-like visual tilt and restores precisely horizontal composure after the true action.",
      "gestureId": "platform_settle",
      "bodyFamily": "vessel",
      "prepare": [
        0.041,
        0.055,
        0.0,
        -0.095
      ],
      "release": [
        0.06,
        -0.069,
        0.0,
        0.105
      ],
      "settle": [
        0.038,
        0.047,
        0.0,
        -0.067
      ],
      "settleFraction": 0.97,
      "travelAttenuation": 0.84,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "missile_destroyer": {
    "id": "missile_destroyer",
    "visual": {
      "name": "Sea Glass Accent",
      "description": "a brief cool aqua-white luminous reflection appears close to the existing naval outline at actual event, fades into real receiver/water response.",
      "shapeId": "sea_glass",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.11,
            0.15
          ],
          "scale": [
            0.28,
            0.095
          ],
          "rotation": -0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.027,
          "opacity": 0.55,
          "palette": "cyan"
        },
        {
          "kind": "bar",
          "offset": [
            0.15,
            0.07
          ],
          "scale": [
            0.2,
            0.06
          ],
          "rotation": 0.22,
          "start": 0.0,
          "span": 0.0,
          "width": 0.022,
          "opacity": 0.38,
          "palette": "steel"
        }
      ]
    },
    "movement": {
      "name": "Sea-Glass Level",
      "description": "a long angular hull takes one controlled sideward compositional accent, visibly rights itself and blends back to native travel; no real system operations.",
      "gestureId": "sea_glass_level",
      "bodyFamily": "vessel",
      "prepare": [
        0.028,
        0.105,
        0.0,
        -0.086
      ],
      "release": [
        0.045,
        -0.12,
        0.0,
        0.105
      ],
      "settle": [
        0.022,
        0.071,
        0.0,
        -0.055
      ],
      "settleFraction": 0.8,
      "travelAttenuation": 0.79,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "nuclear_sub": {
    "id": "nuclear_sub",
    "visual": {
      "name": "Abyssal Satin",
      "description": "one almost-black blue-white shimmer appears only at a genuinely visible authorized event, evaporating before it forms a trail.",
      "shapeId": "abyssal_satin",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.1,
            0.095
          ],
          "scale": [
            0.39,
            0.065
          ],
          "rotation": -0.08,
          "start": 3.2,
          "span": 1.7,
          "width": 0.025,
          "opacity": 0.24,
          "palette": "stone"
        },
        {
          "kind": "bar",
          "offset": [
            0.13,
            0.06
          ],
          "scale": [
            0.17,
            0.04
          ],
          "rotation": 0.06,
          "start": 0.0,
          "span": 0.0,
          "width": 0.016,
          "opacity": 0.22,
          "palette": "cloth"
        }
      ]
    },
    "movement": {
      "name": "Abyssal Leveling",
      "description": "the sleek hull gives a slow subtle horizontal silhouette compression impression and returns quietly to level, preserving native visibility and movement.",
      "gestureId": "abyssal_leveling",
      "bodyFamily": "vessel",
      "prepare": [
        0.023,
        0.03,
        0.0,
        -0.065
      ],
      "release": [
        0.032,
        -0.035,
        0.0,
        0.08
      ],
      "settle": [
        0.026,
        0.023,
        0.0,
        -0.056
      ],
      "settleFraction": 0.99,
      "travelAttenuation": 0.87,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "supercarrier": {
    "id": "supercarrier",
    "visual": {
      "name": "Pearl Deck Slats",
      "description": "a small succession of subdued ivory-blue rectangular reflections briefly traces existing deck geometry at genuine carrier activity, never creates aircraft or fake occupancy.",
      "shapeId": "pearl_deck_slats",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.19,
            0.18
          ],
          "scale": [
            0.23,
            0.074
          ],
          "rotation": -0.07,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.63,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0.08,
            0.16
          ],
          "scale": [
            0.21,
            0.065
          ],
          "rotation": 0.06,
          "start": 0.0,
          "span": 0.0,
          "width": 0.022,
          "opacity": 0.45,
          "palette": "cyan"
        },
        {
          "kind": "bar",
          "offset": [
            0.26,
            0.11
          ],
          "scale": [
            0.13,
            0.044
          ],
          "rotation": 0.11,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.28,
          "palette": "steel"
        }
      ]
    },
    "movement": {
      "name": "Afloat Plate Courtesy",
      "description": "the massive broad deck gives a restrained slow asymmetric settling impression, then levels along its existing hull geometry as native travel continues.",
      "gestureId": "afloat_plate_courtesy",
      "bodyFamily": "vessel",
      "prepare": [
        0.049,
        0.06,
        0.0,
        -0.115
      ],
      "release": [
        0.075,
        -0.072,
        0.0,
        0.124
      ],
      "settle": [
        0.052,
        0.05,
        0.0,
        -0.085
      ],
      "settleFraction": 1.0,
      "travelAttenuation": 0.86,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "railgun_cruiser": {
    "id": "railgun_cruiser",
    "visual": {
      "name": "Sapphire Quay Reflections",
      "description": "Three stepped bright blue-white material flashes walk across the existing visible source plating at native action, not an emitted event.",
      "shapeId": "sapphire_quay_reflection",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.21,
            0.07
          ],
          "scale": [
            0.28,
            0.055
          ],
          "rotation": -0.15,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "cyan"
        },
        {
          "kind": "bar",
          "offset": [
            0,
            0.12
          ],
          "scale": [
            0.31,
            0.1
          ],
          "rotation": -0.15,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            0.2,
            0.19
          ],
          "scale": [
            0.32,
            0.075
          ],
          "rotation": -0.15,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "cloth"
        }
      ],
      "fadeFraction": 0.85
    },
    "movement": {
      "name": "Cruiser’s Deep Level",
      "description": "the large hull performs a long quiet side-to-center weighted silhouette bend, steadies in a visibly ordered segment-like return without changing actual route.",
      "gestureId": "cruiser_deep_level",
      "bodyFamily": "vessel",
      "prepare": [
        0.065,
        0.07,
        0,
        -0.12
      ],
      "release": [
        0.095,
        -0.11,
        0,
        0.15
      ],
      "settle": [
        0.055,
        0.07,
        0,
        -0.08
      ],
      "settleFraction": 0.97,
      "travelAttenuation": 0.83,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "drone_sub": {
    "id": "drone_sub",
    "visual": {
      "name": "Abyssal Pearl Comb",
      "description": "Three visible local pearl inlays form a narrow layered glint on an already observable release; no concealed target, depth or new contact.",
      "shapeId": "abyssal_comb_reflection",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.17,
            0.085
          ],
          "scale": [
            0.06,
            0.22
          ],
          "rotation": -0.48,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.67,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0,
            0.16
          ],
          "scale": [
            0.09,
            0.29
          ],
          "rotation": -0.38,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.83,
          "palette": "cyan"
        },
        {
          "kind": "bar",
          "offset": [
            0.15,
            0.095
          ],
          "scale": [
            0.055,
            0.18
          ],
          "rotation": -0.25,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.58,
          "palette": "steel"
        }
      ],
      "fadeFraction": 0.85
    },
    "movement": {
      "name": "Underwater Leaf",
      "description": "the compact automated hull briefly bends its visible silhouette impression into a soft lengthwise sway and glides back to level, no fictitious depth/route.",
      "gestureId": "underwater_leaf",
      "bodyFamily": "vessel",
      "prepare": [
        0.045,
        0.09,
        0,
        -0.08
      ],
      "release": [
        0.08,
        -0.14,
        0,
        0.135
      ],
      "settle": [
        0.03,
        0.06,
        0,
        -0.055
      ],
      "settleFraction": 0.91,
      "travelAttenuation": 0.84,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "drone_carrier": {
    "id": "drone_carrier",
    "visual": {
      "name": "Orbital Deck Carousel",
      "description": "A compact trio of icy facets around the original deck assembly during visible native release, no extra drone entities.",
      "shapeId": "orbital_deck_carousel",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.23,
            0.14
          ],
          "scale": [
            0.2,
            0.12
          ],
          "rotation": -0.45,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0,
            0.26
          ],
          "scale": [
            0.18,
            0.17
          ],
          "rotation": 0.18,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.85,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            0.22,
            0.13
          ],
          "scale": [
            0.19,
            0.1
          ],
          "rotation": 0.51,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "steel"
        }
      ],
      "fadeFraction": 0.85
    },
    "movement": {
      "name": "Carrier’s Quiet Hinge",
      "description": "a broad deck silhouette gives a restrained slow tilt and counter-settle in response to true native activity, leaving all deployed entities and path unchanged.",
      "gestureId": "carrier_quiet_hinge",
      "bodyFamily": "vessel",
      "prepare": [
        0.065,
        0.09,
        0,
        -0.135
      ],
      "release": [
        0.09,
        -0.13,
        0,
        0.17
      ],
      "settle": [
        0.065,
        0.055,
        0,
        -0.085
      ],
      "settleFraction": 0.98,
      "travelAttenuation": 0.85,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "orbital_corvette": {
    "id": "orbital_corvette",
    "visual": {
      "name": "Corvette Guilloche Reflection",
      "description": "Two interlaced pearl and violet curves cross on the existing hull at visible native action, not new contact.",
      "shapeId": "corvette_guilloche_reflection",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.1,
            0.14
          ],
          "scale": [
            0.33,
            0.16
          ],
          "rotation": 0.48,
          "start": 0.3,
          "span": 2.4,
          "width": 0.075,
          "opacity": 0.72,
          "palette": "violet"
        },
        {
          "kind": "arc",
          "offset": [
            0.1,
            0.16
          ],
          "scale": [
            0.32,
            0.2
          ],
          "rotation": -0.56,
          "start": 0.5,
          "span": 2.55,
          "width": 0.075,
          "opacity": 0.8,
          "palette": "cloth"
        }
      ],
      "fadeFraction": 0.85
    },
    "movement": {
      "name": "Corvette Counterline",
      "description": "the sleek hull makes a precise small asymmetric body angle and elongated flowing leveling wave, preserving native water travel and no actual system movement.",
      "gestureId": "corvette_counterline",
      "bodyFamily": "vessel",
      "prepare": [
        0.03,
        0.13,
        0,
        -0.09
      ],
      "release": [
        0.06,
        -0.19,
        0,
        0.13
      ],
      "settle": [
        0.03,
        0.09,
        0,
        -0.07
      ],
      "settleFraction": 0.86,
      "travelAttenuation": 0.81,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "plasma_sea_fortress": {
    "id": "plasma_sea_fortress",
    "visual": {
      "name": "Fortress Mosaic Curtain",
      "description": "a small patch of restrained deep-blue and amber facets across existing hull surface brightens as a staggered vertical pattern and immediately dims, localized receiver accent only.",
      "shapeId": "fortress_mosaic_curtain",
      "anchor": "both",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.18,
            0.19
          ],
          "scale": [
            0.25,
            0.15
          ],
          "rotation": -0.12,
          "start": 0.0,
          "span": 0.0,
          "width": 0.034,
          "opacity": 0.42,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.05,
            0.23
          ],
          "scale": [
            0.22,
            0.15
          ],
          "rotation": 0.04,
          "start": 0.0,
          "span": 0.0,
          "width": 0.033,
          "opacity": 0.54,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.24,
            0.14
          ],
          "scale": [
            0.17,
            0.1
          ],
          "rotation": 0.17,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.36,
          "palette": "steel"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Sea Monument Settle",
      "description": "the giant hull gives a slow architectural side-to-center weighted silhouette accent, gracefully re-levels in delayed-looking sections while actual path responds immediately.",
      "gestureId": "sea_monument_settle",
      "bodyFamily": "vessel",
      "prepare": [
        0.065,
        0.055,
        0.0,
        -0.15
      ],
      "release": [
        0.093,
        -0.07,
        0.0,
        0.18
      ],
      "settle": [
        0.075,
        0.045,
        0.0,
        -0.135
      ],
      "settleFraction": 1.0,
      "travelAttenuation": 0.89,
      "alternateTwist": false
    },
    "signal": "release"
  }
});

/** Work-only recipes are dormant until verified native work/transfer adapter.
 * Do not include in release lookup or trigger on decorative wake. */
export const NAVAL_WORK_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({
  "fishing_raft": {
    "id": "fishing_raft",
    "visual": {
      "name": "Silver Scoop",
      "description": "a short silver water crescent and one restrained floating droplet at confirmed harvest, differentiated from the longer wake.",
      "shapeId": "water_crescent",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.08,
            0.08
          ],
          "scale": [
            0.27,
            0.1
          ],
          "rotation": -0.15,
          "start": 3.2,
          "span": 1.55,
          "width": 0.025,
          "opacity": 0.47,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.14,
            0.09
          ],
          "scale": [
            0.07,
            0.065
          ],
          "rotation": 0.3,
          "start": 0.0,
          "span": 0.0,
          "width": 0.014,
          "opacity": 0.28,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Reed Lift",
      "description": "the raft body rocks gently beneath an existing work movement, which rises through a graceful high-low silhouette and resets close to deck.",
      "gestureId": "buoyant_lift",
      "bodyFamily": "vessel",
      "prepare": [
        0.021,
        0.03,
        0.0,
        -0.07
      ],
      "release": [
        0.024,
        -0.045,
        0.0,
        0.085
      ],
      "settle": [
        0.018,
        0.027,
        0.0,
        -0.054
      ],
      "settleFraction": 0.8,
      "travelAttenuation": 0.78,
      "alternateTwist": false
    },
    "signal": "work"
  },
  "fishing_boat": {
    "id": "fishing_boat",
    "visual": {
      "name": "Net Glitter",
      "description": "an actual harvest receives a handful of short silver-blue specks arranged in a small net-like shimmer, never persistent cargo FX.",
      "shapeId": "net_specks",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.16,
            0.12
          ],
          "scale": [
            0.075,
            0.055
          ],
          "rotation": -0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.016,
          "opacity": 0.5,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.01,
            0.19
          ],
          "scale": [
            0.09,
            0.06
          ],
          "rotation": 0.21,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.43,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.18,
            0.11
          ],
          "scale": [
            0.07,
            0.06
          ],
          "rotation": -0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.015,
          "opacity": 0.3,
          "palette": "cloth"
        }
      ]
    },
    "movement": {
      "name": "Harbor Scoop",
      "description": "the existing crew/tool silhouette moves in a deliberate broad lift and smaller settling return while hull buoyancy remains coherent.",
      "gestureId": "work_lift",
      "bodyFamily": "vessel",
      "prepare": [
        0.025,
        0.052,
        0.0,
        -0.08
      ],
      "release": [
        0.04,
        -0.063,
        0.0,
        0.095
      ],
      "settle": [
        0.021,
        0.033,
        0.0,
        -0.058
      ],
      "settleFraction": 0.85,
      "travelAttenuation": 0.8,
      "alternateTwist": false
    },
    "signal": "work"
  },
  "steam_trawler": {
    "id": "steam_trawler",
    "visual": {
      "name": "Foam Ledger",
      "description": "one tiny cream-blue foam accent accompanies actual harvest or deposit, leaving a visible but nonpersistent work-result marker.",
      "shapeId": "foam_ledger",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0.04,
            0.09
          ],
          "scale": [
            0.31,
            0.085
          ],
          "rotation": 0.07,
          "start": 3.2,
          "span": 1.5,
          "width": 0.026,
          "opacity": 0.55,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0.16,
            0.12
          ],
          "scale": [
            0.12,
            0.055
          ],
          "rotation": 0.22,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.34,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Deck Work Dip",
      "description": "the existing fishing silhouette lowers and rises in a broad coordinated work-like bend while the boat absorbs a small corresponding buoyant sway.",
      "gestureId": "deck_work_dip",
      "bodyFamily": "vessel",
      "prepare": [
        0.04,
        0.04,
        0.0,
        -0.115
      ],
      "release": [
        0.061,
        -0.053,
        0.0,
        0.12
      ],
      "settle": [
        0.038,
        0.032,
        0.0,
        -0.075
      ],
      "settleFraction": 0.9,
      "travelAttenuation": 0.84,
      "alternateTwist": false
    },
    "signal": "work"
  },
  "auto_harvester_ship": {
    "id": "auto_harvester_ship",
    "visual": {
      "name": "Harvest Loom Reflections",
      "description": "Three jade and pale linen strands on the existing source hull briefly weave together during observed native work, not new cargo.",
      "shapeId": "harvest_loom_reflections",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.18,
            0.08
          ],
          "scale": [
            0.39,
            0.12
          ],
          "rotation": -0.17,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "cyan"
        },
        {
          "kind": "bar",
          "offset": [
            0,
            0.2
          ],
          "scale": [
            0.44,
            0.085
          ],
          "rotation": 0.18,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0.16,
            0.11
          ],
          "scale": [
            0.31,
            0.1
          ],
          "rotation": -0.25,
          "start": 0.15,
          "span": 1.8,
          "width": 0.075,
          "opacity": 0.7,
          "palette": "cyan"
        }
      ],
      "fadeFraction": 0.85
    },
    "movement": {
      "name": "Trawler’s Smoothing Wave",
      "description": "the automated hull takes one controlled load-like visual bow along its length, the existing work form settles and the hull levels in an efficient, quiet return.",
      "gestureId": "trawler_smoothing_wave",
      "bodyFamily": "vessel",
      "prepare": [
        0.07,
        0.1,
        0,
        -0.11
      ],
      "release": [
        0.1,
        -0.13,
        0,
        0.13
      ],
      "settle": [
        0.045,
        0.055,
        0,
        -0.08
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.86,
      "alternateTwist": false
    },
    "signal": "work"
  }
});

export const NAVAL_DORMANT_IDS=Object.freeze(["log_ferry","troop_galley","steam_transport"] as const);
