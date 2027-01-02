/** Individually authored V2 release cosmetics for ten actual supported foot rigs.
 * Local vertical-plane artwork and dimensionless pose offsets only. No sim,
 * gameplay, target, projectile, damage, cooldown or model changes. The engine
 * is responsible for native visible event confirmation and all budget gates.
 * synth_construct is the existing shield-foot rig, not an imaginary walker. */
import type { LocalSignatureRecipe } from "./signatureRecipe";
export const LAND_SIGNATURE_RECIPES:Readonly<Record<string,LocalSignatureRecipe>> = {
  "copper_axeman": {
    "id": "copper_axeman",
    "visual": {
      "name": "Copper Comet",
      "description": "an autumn copper edge-glimmer hugs the existing tool outline and collapses into a tiny reddish contact fleck.",
      "shapeId": "metal_edge",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0.13,
            0.14
          ],
          "scale": [
            0.82,
            0.64
          ],
          "rotation": -0.38,
          "start": -1.16,
          "span": 1.48,
          "width": 0.065,
          "opacity": 0.63,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.36,
            -0.03
          ],
          "scale": [
            0.24,
            0.17
          ],
          "rotation": 0.48,
          "start": 0,
          "span": 1.31,
          "width": 0.026,
          "opacity": 0.55,
          "palette": "earth"
        }
      ],
      "particle": "grit",
      "fadeFraction": 0.41
    },
    "movement": {
      "name": "Bronze Bellows",
      "description": "a deep broad shoulder expansion drives the aesthetic shape into an expressive curved silhouette, then the whole torso opens and settles under visible weight.",
      "gestureId": "shoulder_arc",
      "bodyFamily": "foot",
      "prepare": [
        0.1,
        -0.27,
        0.09,
        -0.07
      ],
      "release": [
        -0.055,
        0.35,
        0.29,
        0.12
      ],
      "settle": [
        0.065,
        -0.14,
        -0.095,
        -0.055
      ],
      "settleFraction": 0.78,
      "travelAttenuation": 0.62,
      "alternateTwist": true
    }
  },
  "legionary": {
    "id": "legionary",
    "visual": {
      "name": "Shield Ember",
      "description": "a restrained red-brown rim glint on existing shield edges plus one muted gold contact fleck, no airborne extra effect.",
      "shapeId": "shield_ember",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            -0.27,
            0.08
          ],
          "scale": [
            0.49,
            0.62
          ],
          "rotation": 0.21,
          "start": -0.85,
          "span": 1.31,
          "width": 0.046,
          "opacity": 0.68,
          "palette": "warmMetal"
        },
        {
          "kind": "bar",
          "offset": [
            -0.08,
            0.12
          ],
          "scale": [
            0.52,
            0.23
          ],
          "rotation": -0.73,
          "start": 0,
          "span": 0.66,
          "width": 0.035,
          "opacity": 0.43,
          "palette": "earth"
        },
        {
          "kind": "facet",
          "offset": [
            0.29,
            -0.06
          ],
          "scale": [
            0.2,
            0.2
          ],
          "rotation": 0.25,
          "start": 0,
          "span": 0.84,
          "width": 0.019,
          "opacity": 0.61,
          "palette": "steel"
        }
      ],
      "particle": "alloy",
      "fadeFraction": 0.33
    },
    "movement": {
      "name": "Legion Marble",
      "description": "the shield-side body gathers into a compact sculpted shape, opens into a decisive wide figure, then brings the torso back behind the held silhouette.",
      "gestureId": "shield_open",
      "bodyFamily": "foot",
      "prepare": [
        0.068,
        -0.16,
        -0.05,
        -0.045
      ],
      "release": [
        -0.035,
        0.27,
        0.15,
        0.085
      ],
      "settle": [
        0.055,
        -0.075,
        -0.12,
        -0.035
      ],
      "settleFraction": 0.64,
      "travelAttenuation": 0.68,
      "alternateTwist": false
    }
  },
  "merc_privateer_sapper": {
    "id": "merc_privateer_sapper",
    "visual": {
      "name": "Dockyard Grain",
      "description": "a short dull ochre grain-like accent follows an actual visible siege/material consequence, without a depiction of any device.",
      "shapeId": "grain_accent",
      "anchor": "receiver",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.13,
            0.08
          ],
          "scale": [
            0.29,
            0.21
          ],
          "rotation": -0.22,
          "start": 0,
          "span": 0.77,
          "width": 0.038,
          "opacity": 0.61,
          "palette": "earth"
        },
        {
          "kind": "bar",
          "offset": [
            0.02,
            -0.16
          ],
          "scale": [
            0.73,
            0.19
          ],
          "rotation": 0.08,
          "start": 0,
          "span": 0.92,
          "width": 0.032,
          "opacity": 0.42,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.28,
            0.03
          ],
          "scale": [
            0.24,
            0.18
          ],
          "rotation": 0.61,
          "start": 0,
          "span": 1.05,
          "width": 0.021,
          "opacity": 0.47,
          "palette": "earth"
        }
      ],
      "particle": "grit",
      "fadeFraction": 0.72
    },
    "movement": {
      "name": "Rope-Shoulder Bow",
      "description": "the existing character lowers under an apparent carried burden, opens into a strong exertion silhouette and relaxes into steady balance.",
      "gestureId": "rope_bow",
      "bodyFamily": "foot",
      "prepare": [
        0.13,
        -0.09,
        0.04,
        -0.083
      ],
      "release": [
        -0.045,
        0.19,
        0.25,
        0.14
      ],
      "settle": [
        0.085,
        -0.06,
        -0.055,
        -0.062
      ],
      "settleFraction": 0.83,
      "travelAttenuation": 0.77,
      "alternateTwist": false
    }
  },
  "singularity_vanguard": {
    "id": "singularity_vanguard",
    "visual": {
      "name": "Brushed Platinum Arc",
      "description": "a short muted platinum-cyan edge crescent follows an existing close-action silhouette, ending in a tiny confirmed receiver glint; restrained and no extra strike.",
      "shapeId": "brushed_platinum_arc",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0.03,
            0.22
          ],
          "scale": [
            1.08,
            0.72
          ],
          "rotation": -0.51,
          "start": -0.72,
          "span": 1.53,
          "width": 0.042,
          "opacity": 0.75,
          "palette": "steel"
        },
        {
          "kind": "arc",
          "offset": [
            0.15,
            0.22
          ],
          "scale": [
            0.91,
            0.54
          ],
          "rotation": -0.49,
          "start": -0.47,
          "span": 0.86,
          "width": 0.018,
          "opacity": 0.58,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.49,
            0.08
          ],
          "scale": [
            0.23,
            0.2
          ],
          "rotation": 0.42,
          "start": 0,
          "span": 0.81,
          "width": 0.018,
          "opacity": 0.61,
          "palette": "cyan"
        }
      ],
      "particle": "ion",
      "fadeFraction": 0.59
    },
    "movement": {
      "name": "Vanguard Sculpture",
      "description": "the full humanoid form gathers low, opens in a powerful graceful diagonal theatrical arc, then performs an extended fluid shoulder-to-hip return while native cooldown continues.",
      "gestureId": "vanguard_sculpture",
      "bodyFamily": "foot",
      "prepare": [
        0.12,
        -0.31,
        0.14,
        -0.07
      ],
      "release": [
        -0.06,
        0.42,
        0.33,
        0.15
      ],
      "settle": [
        0.048,
        -0.19,
        -0.08,
        -0.035
      ],
      "settleFraction": 0.88,
      "travelAttenuation": 0.55,
      "alternateTwist": true
    }
  },
  "flint_spearman": {
    "id": "flint_spearman",
    "visual": {
      "name": "Flint Glint",
      "description": "the long silhouette receives a thin ivory edge gleam with a tiny flint-colored contact chip, never a drawn-out trail.",
      "shapeId": "ivory_edge",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.12,
            0.02
          ],
          "scale": [
            0.84,
            0.18
          ],
          "rotation": 0.51,
          "start": 0,
          "span": 0.89,
          "width": 0.023,
          "opacity": 0.7,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.44,
            0.19
          ],
          "scale": [
            0.24,
            0.2
          ],
          "rotation": 0.51,
          "start": 0,
          "span": 1.11,
          "width": 0.019,
          "opacity": 0.57,
          "palette": "cloth"
        }
      ],
      "particle": "chalk",
      "fadeFraction": 0.24
    },
    "movement": {
      "name": "Willow Brace",
      "description": "a tall gathered posture gives way to a controlled elongated whole-body gesture, then the hips and shoulders return in a soft spring-like settle.",
      "gestureId": "willow_extend",
      "bodyFamily": "foot",
      "prepare": [
        0.048,
        -0.1,
        0.08,
        -0.032
      ],
      "release": [
        -0.025,
        0.19,
        0.23,
        0.135
      ],
      "settle": [
        0.041,
        -0.052,
        -0.08,
        -0.062
      ],
      "settleFraction": 0.53,
      "travelAttenuation": 0.71,
      "alternateTwist": false
    }
  },
  "alloy_phalanx": {
    "id": "alloy_phalanx",
    "visual": {
      "name": "Bronze Shieldline",
      "description": "a short low-saturation bronze glint traces the existing shield and carried shape, ending in tiny hard-material flecks.",
      "shapeId": "shield_line",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.31,
            0.1
          ],
          "scale": [
            0.41,
            0.63
          ],
          "rotation": 0.06,
          "start": 0,
          "span": 0.71,
          "width": 0.043,
          "opacity": 0.66,
          "palette": "warmMetal"
        },
        {
          "kind": "bar",
          "offset": [
            0.1,
            0.12
          ],
          "scale": [
            0.93,
            0.19
          ],
          "rotation": 0.18,
          "start": 0,
          "span": 0.87,
          "width": 0.032,
          "opacity": 0.59,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.43,
            -0.01
          ],
          "scale": [
            0.22,
            0.19
          ],
          "rotation": 0.48,
          "start": 0,
          "span": 0.85,
          "width": 0.021,
          "opacity": 0.55,
          "palette": "steel"
        }
      ],
      "particle": "alloy",
      "fadeFraction": 0.45
    },
    "movement": {
      "name": "Ranked Pillar",
      "description": "a strict tall silhouette compresses into a sculptural broad stance and returns in a measured two-stage torso-and-shield settle.",
      "gestureId": "pillar_compress",
      "bodyFamily": "foot",
      "prepare": [
        0.115,
        -0.06,
        -0.055,
        -0.04
      ],
      "release": [
        -0.025,
        0.12,
        0.19,
        0.105
      ],
      "settle": [
        0.08,
        -0.04,
        -0.11,
        -0.028
      ],
      "settleFraction": 0.71,
      "travelAttenuation": 0.72,
      "alternateTwist": false
    }
  },
  "merc_sellsword_pike": {
    "id": "merc_sellsword_pike",
    "visual": {
      "name": "Unpolished Brass",
      "description": "a scratchy gold-gray highlight briefly breaks along the existing pike silhouette, with a rough tiny event-confirmed glint.",
      "shapeId": "rough_edge",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.03,
            0.14
          ],
          "scale": [
            1.04,
            0.17
          ],
          "rotation": -0.47,
          "start": 0,
          "span": 0.97,
          "width": 0.031,
          "opacity": 0.61,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.34,
            -0.08
          ],
          "scale": [
            0.22,
            0.27
          ],
          "rotation": 0.78,
          "start": 0,
          "span": 0.81,
          "width": 0.028,
          "opacity": 0.44,
          "palette": "steel"
        }
      ],
      "particle": "alloy",
      "fadeFraction": 0.51
    },
    "movement": {
      "name": "Mercenary Hunch",
      "description": "a slightly uneven shoulder gather expands into a bold theatrical elongated figure, then settles one shoulder before the other.",
      "gestureId": "one_shoulder_open",
      "bodyFamily": "foot",
      "prepare": [
        0.076,
        -0.21,
        0.06,
        -0.055
      ],
      "release": [
        -0.015,
        0.28,
        0.22,
        0.115
      ],
      "settle": [
        0.061,
        -0.125,
        -0.075,
        -0.045
      ],
      "settleFraction": 0.69,
      "travelAttenuation": 0.65,
      "alternateTwist": true
    }
  },
  "halberdier": {
    "id": "halberdier",
    "visual": {
      "name": "Pewter Chevron",
      "description": "a short matte gray angular sparkle hugs the authored long silhouette; one tiny gold point appears on verified material contact.",
      "shapeId": "pewter_chevron",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.16,
            0.19
          ],
          "scale": [
            0.71,
            0.19
          ],
          "rotation": 0.74,
          "start": 0,
          "span": 0.83,
          "width": 0.025,
          "opacity": 0.67,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            0.28,
            0.23
          ],
          "scale": [
            0.52,
            0.17
          ],
          "rotation": -0.74,
          "start": 0,
          "span": 0.81,
          "width": 0.024,
          "opacity": 0.57,
          "palette": "steel"
        },
        {
          "kind": "facet",
          "offset": [
            0.09,
            0.46
          ],
          "scale": [
            0.18,
            0.21
          ],
          "rotation": 0.12,
          "start": 0,
          "span": 0.9,
          "width": 0.017,
          "opacity": 0.65,
          "palette": "warmMetal"
        }
      ],
      "particle": "alloy",
      "fadeFraction": 0.43
    },
    "movement": {
      "name": "Tower Gate",
      "description": "the tall body collects into a narrow upright stance, opens into an expressive wide architectural shape and folds back via a smooth shoulder-led return.",
      "gestureId": "tower_gate",
      "bodyFamily": "foot",
      "prepare": [
        0.086,
        -0.14,
        0.095,
        -0.075
      ],
      "release": [
        -0.043,
        0.31,
        0.26,
        0.11
      ],
      "settle": [
        0.072,
        -0.09,
        -0.12,
        -0.041
      ],
      "settleFraction": 0.74,
      "travelAttenuation": 0.64,
      "alternateTwist": false
    }
  },
  "exo_breacher": {
    "id": "exo_breacher",
    "visual": {
      "name": "Molten Seam Stamp",
      "description": "short copper-red heat-like reflection runs down an existing suit seam and compresses into a tiny verified material accent, not persistent damage.",
      "shapeId": "molten_seam_stamp",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.27,
            0.28
          ],
          "scale": [
            0.29,
            0.66
          ],
          "rotation": -0.26,
          "start": 0,
          "span": 0.84,
          "width": 0.051,
          "opacity": 0.77,
          "palette": "warmMetal"
        },
        {
          "kind": "bar",
          "offset": [
            0.21,
            0.2
          ],
          "scale": [
            0.29,
            0.72
          ],
          "rotation": 0.37,
          "start": 0,
          "span": 0.76,
          "width": 0.041,
          "opacity": 0.65,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.06,
            -0.1
          ],
          "scale": [
            0.38,
            0.22
          ],
          "rotation": 0.07,
          "start": 0,
          "span": 0.95,
          "width": 0.038,
          "opacity": 0.58,
          "palette": "earth"
        }
      ],
      "particle": "alloy",
      "fadeFraction": 0.67
    },
    "movement": {
      "name": "Powered Hammer Bell",
      "description": "the massive figure develops a low full-body sculptural compression, opens boldly into an expressive broad silhouette, then visibly redistributes apparent weight across supported feet and shoulders.",
      "gestureId": "powered_hammer_bell",
      "bodyFamily": "foot",
      "prepare": [
        0.185,
        -0.11,
        -0.08,
        -0.09
      ],
      "release": [
        -0.06,
        0.24,
        0.39,
        0.15
      ],
      "settle": [
        0.115,
        -0.09,
        -0.135,
        -0.065
      ],
      "settleFraction": 0.92,
      "travelAttenuation": 0.81,
      "alternateTwist": false
    }
  },
  "synth_construct": {
    "id": "synth_construct",
    "visual": {
      "name": "Whiteglass Origami",
      "description": "two asymmetric pale iridescent facets appear close to the existing construct’s body at native event and fold inward like paper glass; not a generic laser.",
      "shapeId": "whiteglass_origami",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.24,
            0.15
          ],
          "scale": [
            0.64,
            0.42
          ],
          "rotation": -0.35,
          "start": 0,
          "span": 1.57,
          "width": 0.026,
          "opacity": 0.73,
          "palette": "cloth"
        },
        {
          "kind": "facet",
          "offset": [
            0.28,
            0.25
          ],
          "scale": [
            0.47,
            0.53
          ],
          "rotation": 0.59,
          "start": 0,
          "span": 1.32,
          "width": 0.022,
          "opacity": 0.62,
          "palette": "violet"
        },
        {
          "kind": "bar",
          "offset": [
            0.05,
            0.01
          ],
          "scale": [
            0.38,
            0.16
          ],
          "rotation": 0.14,
          "start": 0,
          "span": 0.71,
          "width": 0.016,
          "opacity": 0.42,
          "palette": "cyan"
        }
      ],
      "particle": "ion",
      "fadeFraction": 0.81
    },
    "movement": {
      "name": "Origami Poise",
      "description": "the geometric nonhuman silhouette makes an expressive supported asymmetrical folding gesture, then gradually reforms into a balanced symmetric figure, no human mimic or model replacement.",
      "gestureId": "origami_poise",
      "bodyFamily": "foot",
      "prepare": [
        0.058,
        -0.29,
        -0.1,
        -0.055
      ],
      "release": [
        -0.02,
        0.34,
        0.34,
        0.072
      ],
      "settle": [
        0.075,
        -0.165,
        -0.18,
        0.024
      ],
      "settleFraction": 0.83,
      "travelAttenuation": 0.61,
      "alternateTwist": true
    }
  }
};
