/** Authored V2 local presentation recipes only. No native rules, geometry,
 * gameplay state, mechanisms or control behavior. These rows are candidates,
 * not claims of rendered quality/acceptance. Every motif and pose coefficient
 * is individually authored and requires actual rig/event/render qualification. */
import type {LocalSignatureRecipe} from "./signatureRecipe";

export const AIR_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({
  "biplane_bomber": {
    "id": "biplane_bomber",
    "visual": {
      "name": "Canvas Flicker",
      "description": "a short warm-gray reflection appears across a small existing wing edge at actual visible action, then evaporates in air.",
      "shapeId": "canvas_flicker",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.13,
            0.19
          ],
          "scale": [
            0.39,
            0.075
          ],
          "rotation": 0.24,
          "start": 0.0,
          "span": 0.0,
          "width": 0.03,
          "opacity": 0.47,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            0.16,
            0.1
          ],
          "scale": [
            0.15,
            0.08
          ],
          "rotation": -0.22,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.27,
          "palette": "earth"
        }
      ]
    },
    "movement": {
      "name": "Canvas Wing Sigh",
      "description": "the broader airframe briefly rocks into a weighted visual pitch accent and returns gradually to its actual facing, no new flight behavior.",
      "gestureId": "canvas_wing_sigh",
      "bodyFamily": "air",
      "prepare": [
        0.018,
        0.085,
        0.0,
        -0.125
      ],
      "release": [
        0.035,
        -0.1,
        0.0,
        0.15
      ],
      "settle": [
        0.015,
        0.043,
        0.0,
        -0.085
      ],
      "settleFraction": 0.91,
      "travelAttenuation": 0.72,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "biplane_fighter": {
    "id": "biplane_fighter",
    "visual": {
      "name": "Propeller Pearl",
      "description": "a tiny cool-silver pinpoint reflects against the existing nose/wing contour at native event, no fabricated trail or real mechanisms.",
      "shapeId": "propeller_pearl",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            0.13,
            0.18
          ],
          "scale": [
            0.075,
            0.075
          ],
          "rotation": 0.3,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.74,
          "palette": "steel"
        },
        {
          "kind": "arc",
          "offset": [
            -0.07,
            0.12
          ],
          "scale": [
            0.24,
            0.08
          ],
          "rotation": -0.3,
          "start": 2.7,
          "span": 1.1,
          "width": 0.024,
          "opacity": 0.32,
          "palette": "cloth"
        }
      ]
    },
    "movement": {
      "name": "Paper Wing Snap",
      "description": "a crisp restrained airframe roll impression briefly punctuates action, then levels through a lively smooth return tied to actual movement.",
      "gestureId": "paper_wing_snap",
      "bodyFamily": "air",
      "prepare": [
        0.013,
        0.115,
        0.0,
        -0.055
      ],
      "release": [
        0.018,
        -0.15,
        0.0,
        0.078
      ],
      "settle": [
        0.005,
        0.087,
        0.0,
        -0.034
      ],
      "settleFraction": 0.58,
      "travelAttenuation": 0.66,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "dive_bomber": {
    "id": "dive_bomber",
    "visual": {
      "name": "Oxide Wing Wash",
      "description": "a compact slate-red reflection pulses along the existing airframe contour at authorized visible event, then disappears.",
      "shapeId": "oxide_wash",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.15,
            0.15
          ],
          "scale": [
            0.33,
            0.1
          ],
          "rotation": -0.25,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.48,
          "palette": "earth"
        },
        {
          "kind": "bar",
          "offset": [
            0.15,
            0.18
          ],
          "scale": [
            0.22,
            0.065
          ],
          "rotation": 0.25,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.29,
          "palette": "stone"
        }
      ]
    },
    "movement": {
      "name": "Broad-Wing Settle",
      "description": "the wide silhouette gives a heavy compositional bank impression and smoothly restores level facing without modifying the native path or flight behavior.",
      "gestureId": "broad_wing_settle",
      "bodyFamily": "air",
      "prepare": [
        0.025,
        0.09,
        0.0,
        -0.15
      ],
      "release": [
        0.04,
        -0.115,
        0.0,
        0.16
      ],
      "settle": [
        0.015,
        0.056,
        0.0,
        -0.087
      ],
      "settleFraction": 0.89,
      "travelAttenuation": 0.75,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "prop_interceptor": {
    "id": "prop_interceptor",
    "visual": {
      "name": "Aluminum Flick",
      "description": "a sharply defined silver-blue reflection briefly hugs the existing airframe silhouette at authorized event and vanishes.",
      "shapeId": "aluminum_flick",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.14,
            0.18
          ],
          "scale": [
            0.31,
            0.055
          ],
          "rotation": -0.33,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.61,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.13,
            0.09
          ],
          "scale": [
            0.12,
            0.08
          ],
          "rotation": 0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.32,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Prop-Wing Rebound",
      "description": "a quick expressive bank-like visual accent punctuates action, then restores native facing in a fluid smaller counter-tilt without new flight path.",
      "gestureId": "prop_wing_rebound",
      "bodyFamily": "air",
      "prepare": [
        0.015,
        0.14,
        0.0,
        -0.075
      ],
      "release": [
        0.022,
        -0.175,
        0.0,
        0.095
      ],
      "settle": [
        0.007,
        0.106,
        0.0,
        -0.048
      ],
      "settleFraction": 0.65,
      "travelAttenuation": 0.69,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "attack_heli": {
    "id": "attack_heli",
    "visual": {
      "name": "Rotor Shadow Sheen",
      "description": "a tiny blue-gray highlight briefly glances across the existing airframe contour at real event, no proxy trajectory or targeting cue.",
      "shapeId": "rotor_shadow_sheen",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.12,
            0.19
          ],
          "scale": [
            0.35,
            0.105
          ],
          "rotation": 0.13,
          "start": 2.25,
          "span": 1.6,
          "width": 0.032,
          "opacity": 0.41,
          "palette": "stone"
        },
        {
          "kind": "bar",
          "offset": [
            0.17,
            0.1
          ],
          "scale": [
            0.22,
            0.06
          ],
          "rotation": -0.26,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.28,
          "palette": "steel"
        }
      ]
    },
    "movement": {
      "name": "Hover Counter-Sway",
      "description": "the authored flight body shifts into a compact asymmetric body accent then clearly levels in a gentler counter-wave, actual native path untouched.",
      "gestureId": "hover_counter_sway",
      "bodyFamily": "air",
      "prepare": [
        0.03,
        0.1,
        0.0,
        -0.12
      ],
      "release": [
        0.033,
        -0.14,
        0.0,
        0.13
      ],
      "settle": [
        0.02,
        0.065,
        0.0,
        -0.078
      ],
      "settleFraction": 0.92,
      "travelAttenuation": 0.78,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "supersonic_jet": {
    "id": "supersonic_jet",
    "visual": {
      "name": "Blue Steel Shard",
      "description": "a restrained cool-silver triangular reflection momentarily accents the existing sleek silhouette on authorized event, then disappears.",
      "shapeId": "blue_steel_shard",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            0.06,
            0.21
          ],
          "scale": [
            0.24,
            0.09
          ],
          "rotation": 0.44,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.62,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            -0.18,
            0.11
          ],
          "scale": [
            0.12,
            0.07
          ],
          "rotation": -0.48,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.39,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Mach Silhouette Wave",
      "description": "the airframe makes an elegant precise roll-like visual accent followed by an even leveling return, no flight engineering, tactics or path alteration.",
      "gestureId": "mach_wave",
      "bodyFamily": "air",
      "prepare": [
        0.012,
        0.135,
        0.0,
        -0.055
      ],
      "release": [
        0.014,
        -0.195,
        0.0,
        0.075
      ],
      "settle": [
        0.006,
        0.095,
        0.0,
        -0.037
      ],
      "settleFraction": 0.54,
      "travelAttenuation": 0.63,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "stealth_bomber": {
    "id": "stealth_bomber",
    "visual": {
      "name": "Matte Eclipse",
      "description": "highlight a thin neutral charcoal wing-edge sheen for only the authorized visible event, then let it dissolve toward matte darkness; no trailing marker.",
      "shapeId": "matte_eclipse",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.1,
            0.17
          ],
          "scale": [
            0.42,
            0.12
          ],
          "rotation": -0.08,
          "start": 0.0,
          "span": 0.0,
          "width": 0.032,
          "opacity": 0.29,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.22,
            0.07
          ],
          "scale": [
            0.15,
            0.055
          ],
          "rotation": 0.14,
          "start": 0.0,
          "span": 0.0,
          "width": 0.021,
          "opacity": 0.22,
          "palette": "cloth"
        }
      ]
    },
    "movement": {
      "name": "Eclipse Glide",
      "description": "the broad aircraft makes a slow graceful shallow silhouette bank impression, restores its original balanced geometry, and continues the authoritative native flight without attack maneuvers.",
      "gestureId": "eclipse_glide",
      "bodyFamily": "air",
      "prepare": [
        0.017,
        0.055,
        0.0,
        -0.072
      ],
      "release": [
        0.025,
        -0.07,
        0.0,
        0.082
      ],
      "settle": [
        0.011,
        0.033,
        0.0,
        -0.048
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.78,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "stealth_fighter": {
    "id": "stealth_fighter",
    "visual": {
      "name": "Black Prism Edge",
      "description": "an understated violet-charcoal thin polygon highlight appears only on actual visible event, then folds into its own edge immediately, no revealed hidden path.",
      "shapeId": "black_prism_edge",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.05,
            0.2
          ],
          "scale": [
            0.26,
            0.062
          ],
          "rotation": -0.35,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.42,
          "palette": "violet"
        },
        {
          "kind": "bar",
          "offset": [
            0.18,
            0.09
          ],
          "scale": [
            0.15,
            0.045
          ],
          "rotation": 0.42,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.27,
          "palette": "stone"
        }
      ]
    },
    "movement": {
      "name": "Folding Delta",
      "description": "the authored sharp aircraft silhouette briefly inclines into a crisp folded-looking visual angle and re-levels with a smooth low-amplitude counter-bank, no actual maneuvers changed.",
      "gestureId": "folding_delta",
      "bodyFamily": "air",
      "prepare": [
        0.013,
        0.15,
        0.0,
        -0.07
      ],
      "release": [
        0.017,
        -0.175,
        0.0,
        0.085
      ],
      "settle": [
        0.006,
        0.085,
        0.0,
        -0.038
      ],
      "settleFraction": 0.73,
      "travelAttenuation": 0.7,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "stealth_gunship": {
    "id": "stealth_gunship",
    "visual": {
      "name": "Obscura Panel Wash",
      "description": "a soft neutral blue-gray reflection sweeps a small existing visible flank, then fades from center outward; no hidden reveal or persistent trail.",
      "shapeId": "obscura_panel_wash",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.2,
            0.13
          ],
          "scale": [
            0.34,
            0.11
          ],
          "rotation": 0.08,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.36,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.13,
            0.17
          ],
          "scale": [
            0.23,
            0.07
          ],
          "rotation": -0.18,
          "start": 0.0,
          "span": 0.0,
          "width": 0.02,
          "opacity": 0.38,
          "palette": "steel"
        }
      ]
    },
    "movement": {
      "name": "Obscura Hover Weight",
      "description": "the wide hover silhouette makes a deliberate asymmetric whole-body accent and returns through a slow damped counter-sway, existing rotor or hover motion coherent.",
      "gestureId": "obscura_hover_weight",
      "bodyFamily": "air",
      "prepare": [
        0.035,
        0.115,
        0.0,
        -0.1
      ],
      "release": [
        0.045,
        -0.145,
        0.0,
        0.12
      ],
      "settle": [
        0.026,
        0.082,
        0.0,
        -0.075
      ],
      "settleFraction": 0.95,
      "travelAttenuation": 0.83,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "orbital_bomber": {
    "id": "orbital_bomber",
    "visual": {
      "name": "Moonlit Wing Mosaic",
      "description": "a short group of silver-darkblue luminous facets travels along a small existing wing surface on real event and fades in a graceful sequence, no projectile or flight engineering.",
      "shapeId": "moonlit_wing_mosaic",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.22,
            0.18
          ],
          "scale": [
            0.23,
            0.095
          ],
          "rotation": -0.28,
          "start": 0.0,
          "span": 0.0,
          "width": 0.027,
          "opacity": 0.52,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.02,
            0.24
          ],
          "scale": [
            0.2,
            0.09
          ],
          "rotation": 0.03,
          "start": 0.0,
          "span": 0.0,
          "width": 0.026,
          "opacity": 0.45,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.2,
            0.14
          ],
          "scale": [
            0.17,
            0.08
          ],
          "rotation": 0.31,
          "start": 0.0,
          "span": 0.0,
          "width": 0.021,
          "opacity": 0.34,
          "palette": "stone"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Lunar Airframe Weight",
      "description": "the large craft gives a dignified broad body bend impression and measured counter-leveling, emphasizing wide mass without inventing an orbital path.",
      "gestureId": "lunar_airframe_weight",
      "bodyFamily": "air",
      "prepare": [
        0.03,
        0.082,
        0.0,
        -0.13
      ],
      "release": [
        0.044,
        -0.11,
        0.0,
        0.15
      ],
      "settle": [
        0.026,
        0.053,
        0.0,
        -0.095
      ],
      "settleFraction": 0.98,
      "travelAttenuation": 0.82,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "orbital_gunship": {
    "id": "orbital_gunship",
    "visual": {
      "name": "Aurora Flank Facet",
      "description": "two subdued cool green-white broad faceted reflections briefly bloom close to the existing hull contour on real event and then close, no targeting trail.",
      "shapeId": "aurora_flank_facet",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.19,
            0.17
          ],
          "scale": [
            0.29,
            0.12
          ],
          "rotation": -0.22,
          "start": 0.0,
          "span": 0.0,
          "width": 0.031,
          "opacity": 0.54,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.17,
            0.2
          ],
          "scale": [
            0.23,
            0.11
          ],
          "rotation": 0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.026,
          "opacity": 0.41,
          "palette": "cloth"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Flank Counterweight",
      "description": "the broad hovering form gives a prominent but bounded side-to-center accent, then levels in a graceful damped arc without actual altitude or path changes.",
      "gestureId": "flank_counterweight",
      "bodyFamily": "air",
      "prepare": [
        0.035,
        0.125,
        0.0,
        -0.11
      ],
      "release": [
        0.047,
        -0.16,
        0.0,
        0.13
      ],
      "settle": [
        0.03,
        0.09,
        0.0,
        -0.085
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.84,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "void_interceptor": {
    "id": "void_interceptor",
    "visual": {
      "name": "Midnight Prism",
      "description": "a single thin cool-indigo polygonal reflection briefly splits across a small section of existing flight silhouette and recombines to darkness, native visible event only.",
      "shapeId": "midnight_prism",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.1,
            0.2
          ],
          "scale": [
            0.28,
            0.055
          ],
          "rotation": -0.4,
          "start": 0.0,
          "span": 0.0,
          "width": 0.022,
          "opacity": 0.49,
          "palette": "violet"
        },
        {
          "kind": "facet",
          "offset": [
            0.13,
            0.11
          ],
          "scale": [
            0.15,
            0.075
          ],
          "rotation": 0.38,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.35,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Void Ribbon",
      "description": "the sleek body makes a concise fluid curved silhouette accent followed by a graceful narrow counter-bank, leaving all actual native flight movement unchanged.",
      "gestureId": "void_ribbon",
      "bodyFamily": "air",
      "prepare": [
        0.012,
        0.16,
        0.0,
        -0.06
      ],
      "release": [
        0.019,
        -0.2,
        0.0,
        0.075
      ],
      "settle": [
        0.008,
        0.11,
        0.0,
        -0.041
      ],
      "settleFraction": 0.75,
      "travelAttenuation": 0.69,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "fast_hover_skimmer": {
    "id": "fast_hover_skimmer",
    "visual": {
      "name": "Mercury Chevron",
      "description": "a short polished teal-gray chevron reflection glides across the existing low body contour at actual event and splits into two disappearing local facets, not a trailing attack.",
      "shapeId": "mercury_chevron",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.1,
            0.13
          ],
          "scale": [
            0.28,
            0.09
          ],
          "rotation": -0.42,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.52,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.17,
            0.09
          ],
          "scale": [
            0.16,
            0.06
          ],
          "rotation": 0.4,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.39,
          "palette": "cyan"
        }
      ]
    },
    "movement": {
      "name": "Skimming S-Curve",
      "description": "the low hover form briefly inclines into an elegant asymmetric body curve and returns in a smooth shallow counter-sway without actual extra displacement or height.",
      "gestureId": "skimming_s_curve",
      "bodyFamily": "hover",
      "prepare": [
        0.025,
        0.12,
        0.0,
        -0.075
      ],
      "release": [
        0.032,
        -0.155,
        0.0,
        0.095
      ],
      "settle": [
        0.013,
        0.08,
        0.0,
        -0.038
      ],
      "settleFraction": 0.64,
      "travelAttenuation": 0.77,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "grav_skimmer": {
    "id": "grav_skimmer",
    "visual": {
      "name": "Iridium Fold",
      "description": "a small polished silver-violet curved surface reflection wraps one edge on authorized event, contracts inward as a quiet metallic seam, no field effect.",
      "shapeId": "iridium_fold",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.12,
            0.17
          ],
          "scale": [
            0.34,
            0.14
          ],
          "rotation": -0.28,
          "start": 2.6,
          "span": 1.7,
          "width": 0.038,
          "opacity": 0.61,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.19,
            0.08
          ],
          "scale": [
            0.13,
            0.08
          ],
          "rotation": 0.25,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.38,
          "palette": "violet"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Iridium Arc",
      "description": "the apex hover form softly rotates into a smooth curved sculptural body accent and flows back to level in a long elegant counter-sway without actual height change.",
      "gestureId": "iridium_arc",
      "bodyFamily": "hover",
      "prepare": [
        0.022,
        0.11,
        0.0,
        -0.085
      ],
      "release": [
        0.035,
        -0.14,
        0.0,
        0.1
      ],
      "settle": [
        0.022,
        0.077,
        0.0,
        -0.07
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.81,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "merc_void_corsair": {
    "id": "merc_void_corsair",
    "visual": {
      "name": "Void Sail Facet",
      "description": "a single cool-violet reflective wedge along the existing airframe contour appears only on authorized event and briefly splits into tiny disappearing facets.",
      "shapeId": "void_sail_facet",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.13,
            0.18
          ],
          "scale": [
            0.29,
            0.11
          ],
          "rotation": -0.34,
          "start": 0.0,
          "span": 0.0,
          "width": 0.028,
          "opacity": 0.49,
          "palette": "violet"
        },
        {
          "kind": "facet",
          "offset": [
            0.12,
            0.08
          ],
          "scale": [
            0.12,
            0.06
          ],
          "rotation": 0.38,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.3,
          "palette": "stone"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Corsair Veer Impression",
      "description": "the aircraft shape performs a loose graceful asymmetric body tilt and returns with an expressive counter-sway, solely visual and tied to native travel.",
      "gestureId": "corsair_veer",
      "bodyFamily": "hover",
      "prepare": [
        0.025,
        0.14,
        0.0,
        -0.085
      ],
      "release": [
        0.04,
        -0.16,
        0.0,
        0.11
      ],
      "settle": [
        0.019,
        0.098,
        0.0,
        -0.053
      ],
      "settleFraction": 0.82,
      "travelAttenuation": 0.78,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "hover_dreadnought": {
    "id": "hover_dreadnought",
    "visual": {
      "name": "Basalt Prism Shadow",
      "description": "two charcoal-violet broad reflective facets briefly compress into a narrow ridge along existing massive hull at real event and dissolve horizontally, no generic beam.",
      "shapeId": "basalt_prism_shadow",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.19,
            0.18
          ],
          "scale": [
            0.32,
            0.14
          ],
          "rotation": -0.15,
          "start": 0.0,
          "span": 0.0,
          "width": 0.035,
          "opacity": 0.43,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.16,
            0.14
          ],
          "scale": [
            0.27,
            0.13
          ],
          "rotation": 0.14,
          "start": 0.0,
          "span": 0.0,
          "width": 0.031,
          "opacity": 0.48,
          "palette": "violet"
        },
        {
          "kind": "facet",
          "offset": [
            0.05,
            0.03
          ],
          "scale": [
            0.21,
            0.08
          ],
          "rotation": 0.0,
          "start": 0.0,
          "span": 0.0,
          "width": 0.023,
          "opacity": 0.28,
          "palette": "steel"
        }
      ]
    },
    "movement": {
      "name": "Basalt Mass Bow",
      "description": "the enormous hover silhouette gently depresses in a broad composed whole-body impression, then returns through a long layered leveling wave, maintaining native hover position.",
      "gestureId": "basalt_mass_bow",
      "bodyFamily": "hover",
      "prepare": [
        0.06,
        0.075,
        0.0,
        -0.16
      ],
      "release": [
        0.085,
        -0.1,
        0.0,
        0.17
      ],
      "settle": [
        0.062,
        0.055,
        0.0,
        -0.12
      ],
      "settleFraction": 1.0,
      "travelAttenuation": 0.86,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "orbital_pd_skimmer": {
    "id": "orbital_pd_skimmer",
    "visual": {
      "name": "Silver Mantle Tessellation",
      "description": "a short ivory-blue hex-like local surface reflection spreads across one small existing body segment then closes in a checker-like sequence on actual event; not a shield or field.",
      "shapeId": "silver_mantle_tessellation",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.17,
            0.17
          ],
          "scale": [
            0.2,
            0.12
          ],
          "rotation": 0.27,
          "start": 0.0,
          "span": 0.0,
          "width": 0.031,
          "opacity": 0.52,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            0.09,
            0.2
          ],
          "scale": [
            0.2,
            0.12
          ],
          "rotation": -0.27,
          "start": 0.0,
          "span": 0.0,
          "width": 0.028,
          "opacity": 0.59,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.23,
            0.09
          ],
          "scale": [
            0.12,
            0.08
          ],
          "rotation": 0.33,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.36,
          "palette": "steel"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Mantle Counterform",
      "description": "the heavy hovering geometry opens into a stable low wide visual shape, returns through a balanced progressive recenter with a slightly staggered side-to-side settle.",
      "gestureId": "mantle_counterform",
      "bodyFamily": "hover",
      "prepare": [
        0.04,
        0.09,
        0.0,
        -0.12
      ],
      "release": [
        0.055,
        -0.105,
        0.0,
        0.14
      ],
      "settle": [
        0.035,
        0.065,
        0.0,
        -0.085
      ],
      "settleFraction": 0.96,
      "travelAttenuation": 0.85,
      "alternateTwist": false
    },
    "signal": "release"
  },
  "singularity_avatar": {
    "id": "singularity_avatar",
    "visual": {
      "name": "Iridial Möbius",
      "description": "a short mirrored, asymmetric two-faced light ribbon appears tightly on existing geometric body facets at authorized event and dissolves inward in a folding sequence, no beam or imaginary projectile.",
      "shapeId": "iridial_mobius",
      "anchor": "source",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.09,
            0.18
          ],
          "scale": [
            0.31,
            0.18
          ],
          "rotation": -0.4,
          "start": 0.5,
          "span": 2.2,
          "width": 0.043,
          "opacity": 0.68,
          "palette": "violet"
        },
        {
          "kind": "arc",
          "offset": [
            0.12,
            0.12
          ],
          "scale": [
            0.24,
            0.13
          ],
          "rotation": 0.5,
          "start": 3.55,
          "span": 1.8,
          "width": 0.036,
          "opacity": 0.53,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.04,
            0.22
          ],
          "scale": [
            0.09,
            0.1
          ],
          "rotation": 0.15,
          "start": 0.0,
          "span": 0.0,
          "width": 0.021,
          "opacity": 0.4,
          "palette": "cloth"
        }
      ],
      "particle": "ion"
    },
    "movement": {
      "name": "Avatar Reformation",
      "description": "the existing abstract-supported silhouette makes a beautiful fluid asymmetric unfurl, rotates into a compact centered sculpture and restores stable geometric balance across the recovery, no actual teleport or model rewrite.",
      "gestureId": "avatar_reformation",
      "bodyFamily": "hover",
      "prepare": [
        0.028,
        0.17,
        0.0,
        -0.09
      ],
      "release": [
        0.05,
        -0.19,
        0.0,
        0.16
      ],
      "settle": [
        0.027,
        0.12,
        0.0,
        -0.08
      ],
      "settleFraction": 0.97,
      "travelAttenuation": 0.82,
      "alternateTwist": true
    },
    "signal": "release"
  }
});

/** No verified recon/occupant event adapter: never activate via attack fallback. */
export const AIR_DORMANT_IDS=Object.freeze(["obs_balloon","sensor_drone","recon_satellite","hover_carrier"] as const);
