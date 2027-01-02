/** Authored V2 local presentation recipes only. No native rules, geometry,
 * gameplay state, mechanisms or control behavior. These rows are candidates,
 * not claims of rendered quality/acceptance. Every motif and pose coefficient
 * is individually authored and requires actual rig/event/render qualification. */
import type {LocalSignatureRecipe} from "./signatureRecipe";

export const MACHINE_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({
  "spiked_ram_cart": {
    "id": "spiked_ram_cart",
    "visual": {
      "name": "Splinter Stamp",
      "description": "a narrow ochre dust crease briefly frames the wooden front at confirmed contact; the edge dissolves in a handful of pooled flecks.",
      "shapeId": "wood_crease",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.0,
            -0.12
          ],
          "scale": [
            0.62,
            0.11
          ],
          "rotation": 0.0,
          "start": 0.0,
          "span": 0.0,
          "width": 0.045,
          "opacity": 0.58,
          "palette": "wood"
        },
        {
          "kind": "facet",
          "offset": [
            0.16,
            -0.17
          ],
          "scale": [
            0.13,
            0.09
          ],
          "rotation": 0.18,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.43,
          "palette": "earth"
        }
      ],
      "particle": "wood"
    },
    "movement": {
      "name": "Timber Accordion",
      "description": "the authored wooden assembly appears to compress as a complete mass, rebound in a single controlled wave and settle without extra position change.",
      "gestureId": "mass_compress",
      "bodyFamily": "rolling",
      "prepare": [
        0.1,
        0.018,
        0.0,
        -0.13
      ],
      "release": [
        0.16,
        -0.025,
        0.0,
        0.15
      ],
      "settle": [
        0.055,
        0.019,
        0.0,
        -0.072
      ],
      "settleFraction": 0.83,
      "travelAttenuation": 0.88,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "copper_war_cart": {
    "id": "copper_war_cart",
    "visual": {
      "name": "Oxide Ripple",
      "description": "small copper-toned reflections flutter over existing chassis surfaces at the event and resolve into a brief dry dust accent.",
      "shapeId": "oxide_ripple",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0.05,
            0.1
          ],
          "scale": [
            0.44,
            0.17
          ],
          "rotation": 0.24,
          "start": 2.4,
          "span": 1.4,
          "width": 0.035,
          "opacity": 0.61,
          "palette": "warmMetal"
        },
        {
          "kind": "bar",
          "offset": [
            -0.2,
            0.03
          ],
          "scale": [
            0.19,
            0.075
          ],
          "rotation": -0.3,
          "start": 0.0,
          "span": 0.0,
          "width": 0.023,
          "opacity": 0.34,
          "palette": "earth"
        }
      ],
      "particle": "grit"
    },
    "movement": {
      "name": "Axle Bow",
      "description": "the vehicle frame appears to flex and settle diagonally as a single compositional gesture, then gently corrects into a square ready silhouette.",
      "gestureId": "diagonal_bow",
      "bodyFamily": "rolling",
      "prepare": [
        0.075,
        0.115,
        0.0,
        -0.11
      ],
      "release": [
        0.11,
        -0.14,
        0.0,
        0.095
      ],
      "settle": [
        0.033,
        0.07,
        0.0,
        -0.038
      ],
      "settleFraction": 0.76,
      "travelAttenuation": 0.9,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "torsion_catapult": {
    "id": "torsion_catapult",
    "visual": {
      "name": "Chalk Pebble Ring",
      "description": "a tiny chalk-white pulse accents the existing authorized stone or confirmed surface contact, with subdued dry fragments.",
      "shapeId": "chalk_pulse",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0.0,
            0.18
          ],
          "scale": [
            0.26,
            0.18
          ],
          "rotation": -0.34,
          "start": 0.4,
          "span": 2.8,
          "width": 0.04,
          "opacity": 0.68,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.22,
            0.07
          ],
          "scale": [
            0.07,
            0.07
          ],
          "rotation": 0.44,
          "start": 0.0,
          "span": 0.0,
          "width": 0.016,
          "opacity": 0.32,
          "palette": "steel"
        }
      ],
      "particle": "chalk"
    },
    "movement": {
      "name": "Cedar Elastic",
      "description": "the authored tall/long frame silhouette briefly arches as a stylized weighted whole, then visibly eases back through a gentle continuing settle.",
      "gestureId": "frame_arch",
      "bodyFamily": "rolling",
      "prepare": [
        0.11,
        -0.025,
        0.0,
        -0.155
      ],
      "release": [
        0.065,
        0.047,
        0.0,
        0.13
      ],
      "settle": [
        0.044,
        -0.035,
        0.0,
        -0.085
      ],
      "settleFraction": 0.91,
      "travelAttenuation": 0.87,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "battering_ram": {
    "id": "battering_ram",
    "visual": {
      "name": "Ironwood Stamp",
      "description": "a short rectangular dust impression at the existing front silhouette and a muted steel-brown fleck at confirmed contact.",
      "shapeId": "dust_stamp",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.0,
            -0.14
          ],
          "scale": [
            0.55,
            0.13
          ],
          "rotation": 0.03,
          "start": 0.0,
          "span": 0.0,
          "width": 0.05,
          "opacity": 0.54,
          "palette": "earth"
        },
        {
          "kind": "facet",
          "offset": [
            -0.21,
            0.03
          ],
          "scale": [
            0.125,
            0.09
          ],
          "rotation": -0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.39,
          "palette": "steel"
        }
      ],
      "particle": "grit"
    },
    "movement": {
      "name": "Low Pendulum",
      "description": "the broad assembly dips in a slow-looking visual compression and follows with a deliberate centered rocking return, without moving beyond its native position.",
      "gestureId": "low_pendulum",
      "bodyFamily": "rolling",
      "prepare": [
        0.15,
        0.016,
        0.0,
        -0.16
      ],
      "release": [
        0.19,
        -0.02,
        0.0,
        0.17
      ],
      "settle": [
        0.065,
        0.018,
        0.0,
        -0.085
      ],
      "settleFraction": 0.94,
      "travelAttenuation": 0.9,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "field_cannon": {
    "id": "field_cannon",
    "visual": {
      "name": "Soot Pearl",
      "description": "a small warm-white instant event accent turns into a dark gray pearl-like puff near the existing carriage, disappearing promptly.",
      "shapeId": "soot_pearl",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            0.1,
            0.13
          ],
          "scale": [
            0.19,
            0.18
          ],
          "rotation": 0.13,
          "start": 0.0,
          "span": 0.0,
          "width": 0.027,
          "opacity": 0.56,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            -0.07,
            0.15
          ],
          "scale": [
            0.11,
            0.08
          ],
          "rotation": -0.24,
          "start": 0.0,
          "span": 0.0,
          "width": 0.023,
          "opacity": 0.38,
          "palette": "stone"
        }
      ],
      "particle": "soot"
    },
    "movement": {
      "name": "Foundry Tilt",
      "description": "the heavy frame performs a compositional diagonal bob and settles slowly in a single grounded wave; no depiction of mechanical operation.",
      "gestureId": "diagonal_tilt",
      "bodyFamily": "rolling",
      "prepare": [
        0.065,
        0.085,
        0.0,
        -0.1
      ],
      "release": [
        0.13,
        -0.11,
        0.0,
        0.115
      ],
      "settle": [
        0.06,
        0.062,
        0.0,
        -0.075
      ],
      "settleFraction": 0.88,
      "travelAttenuation": 0.9,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "siege_breacher_wagon": {
    "id": "siege_breacher_wagon",
    "visual": {
      "name": "Powderwood Dust",
      "description": "a dark tan frame-edge accent breaks into a tiny short-lived settled dust patch on the actual receiver, no separate detonation.",
      "shapeId": "powderwood_dust",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.13,
            -0.02
          ],
          "scale": [
            0.37,
            0.1
          ],
          "rotation": -0.18,
          "start": 0.0,
          "span": 0.0,
          "width": 0.032,
          "opacity": 0.53,
          "palette": "wood"
        },
        {
          "kind": "facet",
          "offset": [
            0.19,
            -0.14
          ],
          "scale": [
            0.28,
            0.1
          ],
          "rotation": 0.12,
          "start": 0.0,
          "span": 0.0,
          "width": 0.026,
          "opacity": 0.29,
          "palette": "earth"
        }
      ],
      "particle": "wood"
    },
    "movement": {
      "name": "Oak Hull Wave",
      "description": "the entire rolling silhouette performs one broad wave of weight transfer, returns to its square shape and resumes native movement without delay.",
      "gestureId": "oak_wave",
      "bodyFamily": "rolling",
      "prepare": [
        0.12,
        -0.06,
        0.0,
        -0.115
      ],
      "release": [
        0.145,
        0.093,
        0.0,
        0.12
      ],
      "settle": [
        0.055,
        -0.05,
        0.0,
        -0.075
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.87,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "gatling_team": {
    "id": "gatling_team",
    "visual": {
      "name": "Iron Grain",
      "description": "a single concentrated grainy silver-brown accent forms along the existing group silhouette, then dissolves into a tiny authorized receiver cue.",
      "shapeId": "iron_grain",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.08,
            0.08
          ],
          "scale": [
            0.28,
            0.052
          ],
          "rotation": 0.39,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.54,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            -0.13,
            0.14
          ],
          "scale": [
            0.08,
            0.09
          ],
          "rotation": 0.57,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.42,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.22,
            0.02
          ],
          "scale": [
            0.06,
            0.05
          ],
          "rotation": -0.28,
          "start": 0.0,
          "span": 0.0,
          "width": 0.016,
          "opacity": 0.26,
          "palette": "stone"
        }
      ],
      "particle": "alloy"
    },
    "movement": {
      "name": "Workshop Weight",
      "description": "the supported existing team assembly leans in a bold shared compositional shape and levels again, preserving attachment and no practical mechanism depiction.",
      "gestureId": "workshop_weight",
      "bodyFamily": "rolling",
      "prepare": [
        0.085,
        0.095,
        0.0,
        -0.07
      ],
      "release": [
        0.1,
        -0.13,
        0.0,
        0.1
      ],
      "settle": [
        0.034,
        0.052,
        0.0,
        -0.042
      ],
      "settleFraction": 0.74,
      "travelAttenuation": 0.91,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "heavy_howitzer": {
    "id": "heavy_howitzer",
    "visual": {
      "name": "Charcoal Crown",
      "description": "a muted warm-gray puff forms close to existing heavy frame silhouette and collapses into a narrow dark dust accent, real event only.",
      "shapeId": "charcoal_crown",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0.01,
            0.16
          ],
          "scale": [
            0.31,
            0.15
          ],
          "rotation": 0.0,
          "start": 3.35,
          "span": 2.8,
          "width": 0.055,
          "opacity": 0.51,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.02,
            0.02
          ],
          "scale": [
            0.23,
            0.09
          ],
          "rotation": 0.1,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.32,
          "palette": "earth"
        }
      ],
      "particle": "soot"
    },
    "movement": {
      "name": "Anvil Carriage Dip",
      "description": "the broad chassis makes a strong, deliberately slow-looking compositional compression and returns in a continuous weighty leveling wave, no operational mechanism details.",
      "gestureId": "anvil_carriage_dip",
      "bodyFamily": "rolling",
      "prepare": [
        0.17,
        -0.018,
        0.0,
        -0.17
      ],
      "release": [
        0.225,
        0.02,
        0.0,
        0.19
      ],
      "settle": [
        0.08,
        -0.025,
        0.0,
        -0.1
      ],
      "settleFraction": 0.98,
      "travelAttenuation": 0.92,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "armored_car": {
    "id": "armored_car",
    "visual": {
      "name": "Wheel-Arch Glint",
      "description": "momentary muted silver reflection on existing front contour and a close-ground gray dust accent on actual event.",
      "shapeId": "wheel_arch_glint",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.17,
            0.02
          ],
          "scale": [
            0.25,
            0.13
          ],
          "rotation": -0.18,
          "start": 3.3,
          "span": 1.25,
          "width": 0.028,
          "opacity": 0.61,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.16,
            -0.1
          ],
          "scale": [
            0.1,
            0.08
          ],
          "rotation": 0.22,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.3,
          "palette": "stone"
        }
      ],
      "particle": "grit"
    },
    "movement": {
      "name": "Scout Chassis Twitch",
      "description": "one compact playful-looking but weighted suspension compression rolls diagonally across the chassis and quickly re-centers without sliding location.",
      "gestureId": "scout_twitch",
      "bodyFamily": "rolling",
      "prepare": [
        0.055,
        0.12,
        0.0,
        -0.065
      ],
      "release": [
        0.085,
        -0.15,
        0.0,
        0.08
      ],
      "settle": [
        0.025,
        0.07,
        0.0,
        -0.035
      ],
      "settleFraction": 0.55,
      "travelAttenuation": 0.92,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "landship_tank": {
    "id": "landship_tank",
    "visual": {
      "name": "Rivet Furnace",
      "description": "a dull iron-red reflection appears in existing panel seams at real event, contracts to short local dust, never a sustained glow.",
      "shapeId": "rivet_furnace",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.13,
            0.12
          ],
          "scale": [
            0.43,
            0.075
          ],
          "rotation": 0.05,
          "start": 0.0,
          "span": 0.0,
          "width": 0.035,
          "opacity": 0.59,
          "palette": "warmMetal"
        },
        {
          "kind": "bar",
          "offset": [
            0.11,
            0.04
          ],
          "scale": [
            0.33,
            0.06
          ],
          "rotation": -0.07,
          "start": 0.0,
          "span": 0.0,
          "width": 0.026,
          "opacity": 0.39,
          "palette": "earth"
        },
        {
          "kind": "facet",
          "offset": [
            0.27,
            -0.02
          ],
          "scale": [
            0.09,
            0.09
          ],
          "rotation": 0.3,
          "start": 0.0,
          "span": 0.0,
          "width": 0.015,
          "opacity": 0.29,
          "palette": "warmMetal"
        }
      ],
      "particle": "soot"
    },
    "movement": {
      "name": "Foundry Crawl Settle",
      "description": "the huge boxy silhouette sinks visibly into its apparent suspension and gradually recovers section by section, native tracks/position unchanged.",
      "gestureId": "foundry_crawl_settle",
      "bodyFamily": "rolling",
      "prepare": [
        0.175,
        -0.06,
        0.0,
        -0.13
      ],
      "release": [
        0.21,
        0.065,
        0.0,
        0.15
      ],
      "settle": [
        0.105,
        -0.04,
        0.0,
        -0.08
      ],
      "settleFraction": 0.98,
      "travelAttenuation": 0.9,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "mobile_flak": {
    "id": "mobile_flak",
    "visual": {
      "name": "Gunmetal Chip",
      "description": "a small white-silver glimmer briefly breaks at an existing metal contour on authorized event, fading into one dark pinprick.",
      "shapeId": "gunmetal_chip",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            0.08,
            0.18
          ],
          "scale": [
            0.16,
            0.095
          ],
          "rotation": 0.55,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.57,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            -0.12,
            0.05
          ],
          "scale": [
            0.22,
            0.065
          ],
          "rotation": -0.25,
          "start": 0.0,
          "span": 0.0,
          "width": 0.022,
          "opacity": 0.34,
          "palette": "stone"
        }
      ],
      "particle": "alloy"
    },
    "movement": {
      "name": "Halftrack Spring",
      "description": "the vehicle shifts from a compact spring-like chassis compression into a briskly leveling return; no real targeting or operation movement.",
      "gestureId": "halftrack_spring",
      "bodyFamily": "rolling",
      "prepare": [
        0.065,
        0.055,
        0.0,
        -0.09
      ],
      "release": [
        0.105,
        -0.09,
        0.0,
        0.135
      ],
      "settle": [
        0.03,
        0.04,
        0.0,
        -0.06
      ],
      "settleFraction": 0.64,
      "travelAttenuation": 0.92,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "recon_gun_truck": {
    "id": "recon_gun_truck",
    "visual": {
      "name": "Dusty Chrome",
      "description": "a tiny warm-silver accent hugs the visible truck contour at native event, leaving a gritty tan speck near the verified receiver.",
      "shapeId": "dusty_chrome",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.02,
            0.08
          ],
          "scale": [
            0.26,
            0.063
          ],
          "rotation": 0.17,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.56,
          "palette": "warmMetal"
        },
        {
          "kind": "arc",
          "offset": [
            -0.18,
            -0.08
          ],
          "scale": [
            0.32,
            0.11
          ],
          "rotation": -0.25,
          "start": 3.0,
          "span": 1.7,
          "width": 0.03,
          "opacity": 0.28,
          "palette": "earth"
        }
      ],
      "particle": "grit"
    },
    "movement": {
      "name": "Roadster Bounce",
      "description": "a short lively whole-frame response rolls through the chassis and springs back into stable orientation, preserving actual path completely.",
      "gestureId": "roadster_bounce",
      "bodyFamily": "rolling",
      "prepare": [
        0.065,
        0.11,
        0.0,
        -0.06
      ],
      "release": [
        0.095,
        -0.125,
        0.0,
        0.105
      ],
      "settle": [
        0.028,
        0.055,
        0.0,
        -0.045
      ],
      "settleFraction": 0.61,
      "travelAttenuation": 0.9,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "recon_jeep": {
    "id": "recon_jeep",
    "visual": {
      "name": "Khaki Mirror",
      "description": "a very brief desaturated olive reflection flashes across the existing compact car outline, without invented detector data.",
      "shapeId": "khaki_mirror",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.06,
            0.11
          ],
          "scale": [
            0.18,
            0.11
          ],
          "rotation": -0.39,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.46,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0.13,
            0.04
          ],
          "scale": [
            0.2,
            0.045
          ],
          "rotation": 0.33,
          "start": 0.0,
          "span": 0.0,
          "width": 0.015,
          "opacity": 0.28,
          "palette": "earth"
        }
      ],
      "particle": "grit"
    },
    "movement": {
      "name": "Pocket Suspension",
      "description": "the tiny vehicle body gives an agile one-corner dip and quick smooth leveling accent, visually lighter than larger tracked chassis.",
      "gestureId": "pocket_suspension",
      "bodyFamily": "rolling",
      "prepare": [
        0.045,
        0.14,
        0.0,
        -0.065
      ],
      "release": [
        0.075,
        -0.16,
        0.0,
        0.055
      ],
      "settle": [
        0.024,
        0.08,
        0.0,
        -0.025
      ],
      "settleFraction": 0.5,
      "travelAttenuation": 0.94,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "medium_ap_tank": {
    "id": "medium_ap_tank",
    "visual": {
      "name": "Pewter Panel Pulse",
      "description": "a crisp narrow silver-gray glint crosses an existing hull panel at verified event and disappears into a tiny material-contact cue.",
      "shapeId": "pewter_panel",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.11,
            0.1
          ],
          "scale": [
            0.4,
            0.08
          ],
          "rotation": -0.18,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.61,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.2,
            0.04
          ],
          "scale": [
            0.12,
            0.07
          ],
          "rotation": 0.25,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.38,
          "palette": "stone"
        }
      ],
      "particle": "alloy"
    },
    "movement": {
      "name": "Compact Tread Settle",
      "description": "a brisk squared body compression and controlled diagonal suspension return emphasize the medium chassis’ responsive mass.",
      "gestureId": "compact_tread_settle",
      "bodyFamily": "rolling",
      "prepare": [
        0.11,
        0.095,
        0.0,
        -0.1
      ],
      "release": [
        0.14,
        -0.105,
        0.0,
        0.13
      ],
      "settle": [
        0.052,
        0.065,
        0.0,
        -0.056
      ],
      "settleFraction": 0.81,
      "travelAttenuation": 0.89,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "heavy_he_tank": {
    "id": "heavy_he_tank",
    "visual": {
      "name": "Basalt Heat",
      "description": "a concise terracotta-and-charcoal decorative edge light warms and dims along existing heavy armor at authorized event, without real flame behavior.",
      "shapeId": "basalt_heat",
      "anchor": "both",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.1,
            0.08
          ],
          "scale": [
            0.35,
            0.15
          ],
          "rotation": 0.19,
          "start": 0.0,
          "span": 0.0,
          "width": 0.045,
          "opacity": 0.49,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.19,
            0.03
          ],
          "scale": [
            0.16,
            0.12
          ],
          "rotation": -0.16,
          "start": 0.0,
          "span": 0.0,
          "width": 0.023,
          "opacity": 0.32,
          "palette": "earth"
        }
      ],
      "particle": "soot"
    },
    "movement": {
      "name": "Basalt Compression",
      "description": "the massive chassis bows into a broad low weight impression and recovers gradually through an uneven but controlled full-body settle.",
      "gestureId": "basalt_compression",
      "bodyFamily": "rolling",
      "prepare": [
        0.18,
        0.025,
        0.0,
        -0.15
      ],
      "release": [
        0.22,
        -0.035,
        0.0,
        0.165
      ],
      "settle": [
        0.085,
        0.025,
        0.0,
        -0.09
      ],
      "settleFraction": 0.94,
      "travelAttenuation": 0.91,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "main_battle_tank": {
    "id": "main_battle_tank",
    "visual": {
      "name": "Ceramic Steel Flash",
      "description": "a fine silver-white decorative panel reflection briefly flickers across the existing hull at verified event, followed by a restrained receiver highlight.",
      "shapeId": "ceramic_flash",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.12,
            0.11
          ],
          "scale": [
            0.36,
            0.076
          ],
          "rotation": 0.0,
          "start": 0.0,
          "span": 0.0,
          "width": 0.022,
          "opacity": 0.72,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            0.16,
            0.02
          ],
          "scale": [
            0.23,
            0.05
          ],
          "rotation": 0.08,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.42,
          "palette": "cloth"
        }
      ],
      "particle": "alloy"
    },
    "movement": {
      "name": "Steel Rectitude",
      "description": "a compact confident whole-chassis accent compresses and recenters with measured suspension-like motion, no practical mechanism changes.",
      "gestureId": "steel_rectitude",
      "bodyFamily": "rolling",
      "prepare": [
        0.12,
        0.023,
        0.0,
        -0.1
      ],
      "release": [
        0.16,
        -0.02,
        0.0,
        0.12
      ],
      "settle": [
        0.05,
        0.015,
        0.0,
        -0.062
      ],
      "settleFraction": 0.79,
      "travelAttenuation": 0.91,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "mobile_sam": {
    "id": "mobile_sam",
    "visual": {
      "name": "Graphite Panel Glint",
      "description": "a small blue-white reflected facet flickers across existing body contour only on native event, no tracking, firing or technical information.",
      "shapeId": "graphite_panel",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.07,
            0.19
          ],
          "scale": [
            0.19,
            0.095
          ],
          "rotation": -0.3,
          "start": 0.0,
          "span": 0.0,
          "width": 0.021,
          "opacity": 0.64,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            -0.14,
            0.09
          ],
          "scale": [
            0.1,
            0.14
          ],
          "rotation": 0.18,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.35,
          "palette": "steel"
        }
      ],
      "particle": "alloy"
    },
    "movement": {
      "name": "Tall Chassis Bow",
      "description": "the large vehicle silhouette gives a weighty front-to-center settling wave, then restores stable orientation while actual travel remains unrestricted.",
      "gestureId": "tall_chassis_bow",
      "bodyFamily": "rolling",
      "prepare": [
        0.08,
        0.03,
        0.0,
        -0.15
      ],
      "release": [
        0.12,
        -0.045,
        0.0,
        0.18
      ],
      "settle": [
        0.04,
        0.018,
        0.0,
        -0.085
      ],
      "settleFraction": 0.89,
      "travelAttenuation": 0.9,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "rocket_artillery": {
    "id": "rocket_artillery",
    "visual": {
      "name": "Ceramic Ember Scatter",
      "description": "a small abstract ochre-white light cluster briefly gleams around the existing body on real event, no separate launches or mechanisms.",
      "shapeId": "ceramic_ember_scatter",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.21,
            0.12
          ],
          "scale": [
            0.11,
            0.075
          ],
          "rotation": 0.22,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.51,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.02,
            0.19
          ],
          "scale": [
            0.14,
            0.095
          ],
          "rotation": -0.15,
          "start": 0.0,
          "span": 0.0,
          "width": 0.023,
          "opacity": 0.43,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            0.24,
            0.095
          ],
          "scale": [
            0.085,
            0.06
          ],
          "rotation": 0.35,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.35,
          "palette": "earth"
        }
      ],
      "particle": "grit"
    },
    "movement": {
      "name": "Wide Chassis Ripple",
      "description": "the authored machine silhouette transfers apparent mass across its broad body in one controlled wave and settles to ready, no change to position.",
      "gestureId": "wide_chassis_ripple",
      "bodyFamily": "rolling",
      "prepare": [
        0.12,
        0.055,
        0.0,
        -0.12
      ],
      "release": [
        0.17,
        -0.075,
        0.0,
        0.15
      ],
      "settle": [
        0.075,
        0.052,
        0.0,
        -0.07
      ],
      "settleFraction": 0.92,
      "travelAttenuation": 0.9,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "railgun_tank": {
    "id": "railgun_tank",
    "visual": {
      "name": "Pressed Titanium Stripe",
      "description": "a narrow matte silver-blue rectangular reflection travels over an existing armored facet, collapses into a single verified hard-surface glint, not a weapon trail.",
      "shapeId": "titanium_stripe",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.04,
            0.12
          ],
          "scale": [
            0.48,
            0.06
          ],
          "rotation": -0.12,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.67,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.23,
            0.07
          ],
          "scale": [
            0.11,
            0.075
          ],
          "rotation": 0.16,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.4,
          "palette": "cyan"
        }
      ],
      "particle": "alloy"
    },
    "movement": {
      "name": "Rail Chassis Caliper",
      "description": "the hard geometric vehicle form compresses into a disciplined slightly asymmetric silhouette and returns with a precise diagonal weight settle, maintaining real track/wheel motion.",
      "gestureId": "rail_caliper",
      "bodyFamily": "rolling",
      "prepare": [
        0.15,
        0.075,
        0.0,
        -0.11
      ],
      "release": [
        0.17,
        -0.09,
        0.0,
        0.14
      ],
      "settle": [
        0.045,
        0.055,
        0.0,
        -0.07
      ],
      "settleFraction": 0.78,
      "travelAttenuation": 0.9,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "plasma_artillery": {
    "id": "plasma_artillery",
    "visual": {
      "name": "Ceramic Pool",
      "description": "a short compact violet-white translucent facet pool gathers close to existing chassis on authorized action, then shrinks in interlocking shapes; tiny confirmed material accent, no persistent field.",
      "shapeId": "ceramic_pool",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.12,
            0.095
          ],
          "scale": [
            0.24,
            0.15
          ],
          "rotation": 0.17,
          "start": 0.0,
          "span": 0.0,
          "width": 0.035,
          "opacity": 0.56,
          "palette": "violet"
        },
        {
          "kind": "facet",
          "offset": [
            0.13,
            0.13
          ],
          "scale": [
            0.22,
            0.13
          ],
          "rotation": -0.18,
          "start": 0.0,
          "span": 0.0,
          "width": 0.028,
          "opacity": 0.48,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            0.04,
            0.02
          ],
          "scale": [
            0.12,
            0.09
          ],
          "rotation": 0.42,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.3,
          "palette": "cyan"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Lattice Bell",
      "description": "the machine appears to gather inward into a rounded compact geometry, opens into a broad contained event accent, then returns in a deliberate settling wave without mechanical procedure.",
      "gestureId": "lattice_bell",
      "bodyFamily": "rolling",
      "prepare": [
        0.16,
        -0.045,
        0.0,
        -0.15
      ],
      "release": [
        0.2,
        0.055,
        0.0,
        0.16
      ],
      "settle": [
        0.084,
        -0.035,
        0.0,
        -0.075
      ],
      "settleFraction": 0.94,
      "travelAttenuation": 0.86,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "relativistic_cannon": {
    "id": "relativistic_cannon",
    "visual": {
      "name": "Mercury Glass Compression",
      "description": "a polished silvery violet group of interlocking facets briefly compresses visually around existing geometry at actual event, then disappears into a single local material response, no physical theory.",
      "shapeId": "mercury_glass_compression",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.18,
            0.12
          ],
          "scale": [
            0.27,
            0.15
          ],
          "rotation": -0.15,
          "start": 0.0,
          "span": 0.0,
          "width": 0.035,
          "opacity": 0.67,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.1,
            0.18
          ],
          "scale": [
            0.24,
            0.12
          ],
          "rotation": 0.26,
          "start": 0.0,
          "span": 0.0,
          "width": 0.028,
          "opacity": 0.55,
          "palette": "violet"
        },
        {
          "kind": "facet",
          "offset": [
            0.21,
            0.03
          ],
          "scale": [
            0.1,
            0.1
          ],
          "rotation": -0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.36,
          "palette": "cloth"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Mercury Vault",
      "description": "the huge futuristic machine visibly gathers its whole supported mass into a broad architectural compression and continuously reopens to calm centered readiness; no depiction of operational systems.",
      "gestureId": "mercury_vault",
      "bodyFamily": "rolling",
      "prepare": [
        0.185,
        0.045,
        0.0,
        -0.18
      ],
      "release": [
        0.235,
        -0.055,
        0.0,
        0.19
      ],
      "settle": [
        0.105,
        0.038,
        0.0,
        -0.12
      ],
      "settleFraction": 0.99,
      "travelAttenuation": 0.93,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "aa_mech": {
    "id": "aa_mech",
    "visual": {
      "name": "Orchard Three-Point Glint",
      "description": "A concise warm brass and ivory three-point contact or source accent, paired with the Clockwork Orchard’s fitted chest petals.",
      "shapeId": "orchard_three_point",
      "anchor": "both",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            0,
            0.12
          ],
          "scale": [
            0.19,
            0.25
          ],
          "rotation": 0.14,
          "start": 0,
          "span": 0,
          "width": 0.026,
          "opacity": 0.81,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            -0.16,
            -0.03
          ],
          "scale": [
            0.12,
            0.15
          ],
          "rotation": -0.52,
          "start": 0,
          "span": 0,
          "width": 0.022,
          "opacity": 0.58,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.17,
            -0.08
          ],
          "scale": [
            0.11,
            0.16
          ],
          "rotation": 0.64,
          "start": 0,
          "span": 0,
          "width": 0.019,
          "opacity": 0.54,
          "palette": "warmMetal"
        }
      ],
      "particle": "alloy",
      "fadeFraction": 0.32
    },
    "movement": {
      "name": "Orchard Quickstep",
      "description": "Individually authored sculptural body response to the existing native observed source cue only; staggered local pose and recovery preserve actor position and timing.",
      "gestureId": "orchard_quickstep",
      "bodyFamily": "walker",
      "prepare": [
        0.092,
        0.085,
        0.078,
        -0.061
      ],
      "release": [
        0.068,
        -0.142,
        0.042,
        0.083
      ],
      "settle": [
        0.028,
        0.065,
        -0.031,
        -0.032
      ],
      "settleFraction": 0.68,
      "travelAttenuation": 0.9,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "laser_aa_walker": {
    "id": "laser_aa_walker",
    "visual": {
      "name": "Blueglass Diagonal Shiver",
      "description": "Three thin icy strands decorate existing visible action or contact; this is a local light impression, never another beam or impact.",
      "shapeId": "blueglass_diagonal_shiver",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0,
            0.02
          ],
          "scale": [
            0.49,
            0.18
          ],
          "rotation": 0.49,
          "start": 0,
          "span": 0,
          "width": 0.022,
          "opacity": 0.84,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            -0.095,
            0.12
          ],
          "scale": [
            0.25,
            0.12
          ],
          "rotation": 0.82,
          "start": 0,
          "span": 0,
          "width": 0.017,
          "opacity": 0.56,
          "palette": "cyan"
        },
        {
          "kind": "bar",
          "offset": [
            0.135,
            -0.08
          ],
          "scale": [
            0.23,
            0.11
          ],
          "rotation": -0.65,
          "start": 0,
          "span": 0,
          "width": 0.016,
          "opacity": 0.48,
          "palette": "steel"
        }
      ],
      "particle": "ion",
      "fadeFraction": 0.41
    },
    "movement": {
      "name": "Blueglass Offset Return",
      "description": "Individually authored sculptural body response to the existing native observed source cue only; staggered local pose and recovery preserve actor position and timing.",
      "gestureId": "blueglass_offset_return",
      "bodyFamily": "walker",
      "prepare": [
        0.098,
        0.131,
        0.098,
        -0.066
      ],
      "release": [
        0.093,
        -0.163,
        0.044,
        0.077
      ],
      "settle": [
        0.042,
        0.084,
        -0.027,
        -0.039
      ],
      "settleFraction": 0.82,
      "travelAttenuation": 0.91,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "siege_walker": {
    "id": "siege_walker",
    "visual": {
      "name": "Bellows Copper Curtain",
      "description": "A broad compressed copper-white accent and two angular ceramic flecks at the already visible event or contact, with material dust decor only.",
      "shapeId": "bellows_copper_curtain",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0,
            -0.08
          ],
          "scale": [
            0.64,
            0.23
          ],
          "rotation": 0.04,
          "start": 0,
          "span": 0,
          "width": 0.086,
          "opacity": 0.78,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            -0.235,
            0.035
          ],
          "scale": [
            0.21,
            0.19
          ],
          "rotation": -0.43,
          "start": 0,
          "span": 0,
          "width": 0.04,
          "opacity": 0.62,
          "palette": "earth"
        },
        {
          "kind": "facet",
          "offset": [
            0.235,
            0.075
          ],
          "scale": [
            0.17,
            0.23
          ],
          "rotation": 0.53,
          "start": 0,
          "span": 0,
          "width": 0.036,
          "opacity": 0.58,
          "palette": "steel"
        }
      ],
      "particle": "grit",
      "fadeFraction": 0.82
    },
    "movement": {
      "name": "Bellows Weighted Compression",
      "description": "Individually authored sculptural body response to the existing native observed source cue only; staggered local pose and recovery preserve actor position and timing.",
      "gestureId": "bellows_weighted_compression",
      "bodyFamily": "walker",
      "prepare": [
        0.225,
        0.046,
        0.16,
        -0.165
      ],
      "release": [
        0.16,
        -0.064,
        0.26,
        0.146
      ],
      "settle": [
        0.105,
        0.037,
        -0.09,
        -0.09
      ],
      "settleFraction": 0.97,
      "travelAttenuation": 0.94,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "plasma_suppressor": {
    "id": "plasma_suppressor",
    "visual": {
      "name": "Sundial Violet Fan",
      "description": "A short three-splayed violet-white local fan momentarily decorates the existing visible event, with no persistent markers or added range.",
      "shapeId": "sundial_violet_fan",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.17,
            0.05
          ],
          "scale": [
            0.31,
            0.15
          ],
          "rotation": 0.79,
          "start": 0,
          "span": 0,
          "width": 0.019,
          "opacity": 0.67,
          "palette": "violet"
        },
        {
          "kind": "bar",
          "offset": [
            0,
            0.12
          ],
          "scale": [
            0.36,
            0.18
          ],
          "rotation": 0.0,
          "start": 0,
          "span": 0,
          "width": 0.026,
          "opacity": 0.81,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            0.17,
            0.05
          ],
          "scale": [
            0.28,
            0.14
          ],
          "rotation": -0.64,
          "start": 0,
          "span": 0,
          "width": 0.017,
          "opacity": 0.58,
          "palette": "violet"
        }
      ],
      "particle": "ion",
      "fadeFraction": 0.29
    },
    "movement": {
      "name": "Sundial Three-Leg Return",
      "description": "Individually authored sculptural body response to the existing native observed source cue only; staggered local pose and recovery preserve actor position and timing.",
      "gestureId": "sundial_three_leg_return",
      "bodyFamily": "walker",
      "prepare": [
        0.083,
        0.112,
        0.129,
        -0.097
      ],
      "release": [
        0.087,
        -0.134,
        0.183,
        0.106
      ],
      "settle": [
        0.037,
        0.075,
        -0.033,
        -0.048
      ],
      "settleFraction": 0.74,
      "travelAttenuation": 0.91,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "swarm_titan": {
    "id": "swarm_titan",
    "visual": {
      "name": "Hive Pearl Echoes",
      "description": "Three irregular violet, warm pearl and muted gold echoes of a single genuine visible event, not additional native contacts or actor instances.",
      "shapeId": "hive_pearl_echoes",
      "anchor": "both",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.18,
            0.13
          ],
          "scale": [
            0.19,
            0.21
          ],
          "rotation": 0.31,
          "start": 0,
          "span": 0,
          "width": 0.032,
          "opacity": 0.68,
          "palette": "violet"
        },
        {
          "kind": "facet",
          "offset": [
            0.05,
            -0.09
          ],
          "scale": [
            0.24,
            0.15
          ],
          "rotation": -0.43,
          "start": 0,
          "span": 0,
          "width": 0.027,
          "opacity": 0.79,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.22,
            0.1
          ],
          "scale": [
            0.13,
            0.19
          ],
          "rotation": 0.74,
          "start": 0,
          "span": 0,
          "width": 0.026,
          "opacity": 0.57,
          "palette": "steel"
        }
      ],
      "particle": "ion",
      "fadeFraction": 0.71
    },
    "movement": {
      "name": "Hive Staggered Reclosure",
      "description": "Individually authored sculptural body response to the existing native observed source cue only; staggered local pose and recovery preserve actor position and timing.",
      "gestureId": "hive_staggered_reclosure",
      "bodyFamily": "walker",
      "prepare": [
        0.217,
        0.057,
        0.225,
        -0.141
      ],
      "release": [
        0.172,
        -0.046,
        0.34,
        0.137
      ],
      "settle": [
        0.098,
        0.046,
        -0.105,
        -0.095
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.94,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "stellar_siege_titan": {
    "id": "stellar_siege_titan",
    "visual": {
      "name": "Cathedral Pearl Curtain",
      "description": "An imposing pearl-blue fan and a pair of angular crystalline flecks at the already visible source or native contact, matching its fitted cathedral window.",
      "shapeId": "cathedral_pearl_curtain",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0,
            0.07
          ],
          "scale": [
            0.68,
            0.37
          ],
          "rotation": 0.02,
          "start": 0.36,
          "span": 2.38,
          "width": 0.087,
          "opacity": 0.83,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            -0.2,
            -0.11
          ],
          "scale": [
            0.22,
            0.19
          ],
          "rotation": -0.24,
          "start": 0,
          "span": 0,
          "width": 0.038,
          "opacity": 0.63,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.25,
            -0.06
          ],
          "scale": [
            0.2,
            0.24
          ],
          "rotation": 0.42,
          "start": 0,
          "span": 0,
          "width": 0.032,
          "opacity": 0.58,
          "palette": "cyan"
        }
      ],
      "particle": "alloy",
      "fadeFraction": 0.89
    },
    "movement": {
      "name": "Cathedral Measured Weight",
      "description": "Individually authored sculptural body response to the existing native observed source cue only; staggered local pose and recovery preserve actor position and timing.",
      "gestureId": "cathedral_measured_weight",
      "bodyFamily": "walker",
      "prepare": [
        0.243,
        0.031,
        0.234,
        -0.175
      ],
      "release": [
        0.195,
        -0.046,
        0.349,
        0.183
      ],
      "settle": [
        0.132,
        0.026,
        -0.132,
        -0.118
      ],
      "settleFraction": 0.99,
      "travelAttenuation": 0.95,
      "alternateTwist": false
    },
    "signal": "release"
  }
});
