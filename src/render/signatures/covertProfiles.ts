/** Authored V2 local presentation only; no native rules, game state,
 * gameplay movement/targeting, mechanics, geometry or visibility changes.
 * These individually authored motifs/poses require runtime qualification. */
import type {LocalSignatureRecipe} from "./signatureRecipe";

export const COVERT_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({
  "merc_veiled_blade": {
    "id": "merc_veiled_blade",
    "visual": {
      "name": "Charcoal Blink",
      "description": "a tiny smoky edge glint emerges only when native visibility allows and disappears almost immediately, leaving no hidden trail.",
      "shapeId": "charcoal_glint",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.055,
            0.16
          ],
          "scale": [
            0.13,
            0.08
          ],
          "rotation": -0.24,
          "start": 0.0,
          "span": 0.0,
          "width": 0.019,
          "opacity": 0.36,
          "palette": "stone"
        },
        {
          "kind": "arc",
          "offset": [
            0.07,
            0.1
          ],
          "scale": [
            0.12,
            0.065
          ],
          "rotation": 0.3,
          "start": 2.0,
          "span": 0.95,
          "width": 0.016,
          "opacity": 0.25,
          "palette": "steel"
        }
      ],
      "fadeFraction": 0.3
    },
    "movement": {
      "name": "Curtain Fold",
      "description": "the guarded shape briefly opens into a compact asymmetric dramatic pose, then smoothly folds back toward the center in quiet composed recovery.",
      "gestureId": "curtain_fold",
      "bodyFamily": "foot",
      "prepare": [
        0.055,
        0.24,
        0.085,
        -0.055
      ],
      "release": [
        0.083,
        -0.315,
        0.17,
        0.08
      ],
      "settle": [
        0.035,
        0.145,
        -0.07,
        -0.04
      ],
      "settleFraction": 0.59,
      "travelAttenuation": 0.91,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "merc_apothecary_hitman": {
    "id": "merc_apothecary_hitman",
    "visual": {
      "name": "Moss Stain",
      "description": "a subdued olive-gold translucent speck accents only the legitimate visible event; no substance application, hazard or extra status represented.",
      "shapeId": "moss_speck",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.07,
            0.15
          ],
          "scale": [
            0.12,
            0.095
          ],
          "rotation": 0.27,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.39,
          "palette": "earth"
        },
        {
          "kind": "facet",
          "offset": [
            0.1,
            0.09
          ],
          "scale": [
            0.075,
            0.05
          ],
          "rotation": -0.36,
          "start": 0.0,
          "span": 0.0,
          "width": 0.014,
          "opacity": 0.28,
          "palette": "warmMetal"
        }
      ],
      "fadeFraction": 0.48
    },
    "movement": {
      "name": "Apothecary Fold",
      "description": "the guarded upper shape briefly unfolds in an expressive small asymmetry, then returns via a controlled curving shoulder settle.",
      "gestureId": "apothecary_fold",
      "bodyFamily": "foot",
      "prepare": [
        0.061,
        0.17,
        0.12,
        -0.04
      ],
      "release": [
        0.09,
        -0.245,
        0.19,
        0.067
      ],
      "settle": [
        0.04,
        0.11,
        -0.075,
        -0.038
      ],
      "settleFraction": 0.78,
      "travelAttenuation": 0.91,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "merc_venom_hitman": {
    "id": "merc_venom_hitman",
    "visual": {
      "name": "Jade Shadow",
      "description": "a restrained dark jade reflection briefly accents the legitimate visible event, with no poison procedure, effect or invented status.",
      "shapeId": "jade_shadow",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.09,
            0.12
          ],
          "scale": [
            0.16,
            0.075
          ],
          "rotation": -0.42,
          "start": 0.0,
          "span": 0.0,
          "width": 0.024,
          "opacity": 0.34,
          "palette": "cyan"
        },
        {
          "kind": "arc",
          "offset": [
            0.1,
            0.16
          ],
          "scale": [
            0.13,
            0.075
          ],
          "rotation": 0.31,
          "start": 3.2,
          "span": 1.1,
          "width": 0.018,
          "opacity": 0.25,
          "palette": "stone"
        }
      ],
      "fadeFraction": 0.42
    },
    "movement": {
      "name": "Viper Fold",
      "description": "an asymmetric narrow shape briefly unfolds in an expressive curve, then rolls through the shoulders into its quiet guarded silhouette.",
      "gestureId": "viper_fold",
      "bodyFamily": "foot",
      "prepare": [
        0.047,
        0.25,
        0.1,
        -0.06
      ],
      "release": [
        0.075,
        -0.3,
        0.18,
        0.09
      ],
      "settle": [
        0.035,
        0.155,
        -0.07,
        -0.044
      ],
      "settleFraction": 0.73,
      "travelAttenuation": 0.9,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "merc_bionanite_saboteur": {
    "id": "merc_bionanite_saboteur",
    "visual": {
      "name": "Patina Bloom",
      "description": "a tiny dark emerald-and-copper iridescence briefly resembles a surface stain on an authorized visible event, then dissolves; no chemical effect or procedure.",
      "shapeId": "patina_bloom",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.09,
            0.15
          ],
          "scale": [
            0.11,
            0.09
          ],
          "rotation": -0.2,
          "start": 0.0,
          "span": 0.0,
          "width": 0.021,
          "opacity": 0.43,
          "palette": "warmMetal"
        },
        {
          "kind": "facet",
          "offset": [
            0.1,
            0.19
          ],
          "scale": [
            0.13,
            0.1
          ],
          "rotation": 0.32,
          "start": 0.0,
          "span": 0.0,
          "width": 0.025,
          "opacity": 0.36,
          "palette": "cyan"
        },
        {
          "kind": "facet",
          "offset": [
            0.03,
            0.075
          ],
          "scale": [
            0.08,
            0.06
          ],
          "rotation": -0.3,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.24,
          "palette": "earth"
        }
      ],
      "fadeFraction": 0.63
    },
    "movement": {
      "name": "Quiet Asymmetry",
      "description": "the body shifts into a soft offset sculptural gesture, the upper silhouette opens on one side and gradually closes in a smooth controlled exhale.",
      "gestureId": "quiet_asymmetry",
      "bodyFamily": "foot",
      "prepare": [
        0.065,
        0.18,
        0.145,
        -0.075
      ],
      "release": [
        0.085,
        -0.26,
        0.24,
        0.095
      ],
      "settle": [
        0.042,
        0.125,
        -0.1,
        -0.05
      ],
      "settleFraction": 0.89,
      "travelAttenuation": 0.87,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "merc_singularity_saboteur": {
    "id": "merc_singularity_saboteur",
    "visual": {
      "name": "Darkglass Pollen",
      "description": "a tiny deep-pearl grain-like reflection softly flashes once on the native visible event and folds into darkness, no hidden reveal or fabricated status.",
      "shapeId": "darkglass_pollen",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.08,
            0.15
          ],
          "scale": [
            0.085,
            0.075
          ],
          "rotation": 0.42,
          "start": 0.0,
          "span": 0.0,
          "width": 0.018,
          "opacity": 0.36,
          "palette": "violet"
        },
        {
          "kind": "facet",
          "offset": [
            0.08,
            0.11
          ],
          "scale": [
            0.09,
            0.06
          ],
          "rotation": -0.22,
          "start": 0.0,
          "span": 0.0,
          "width": 0.017,
          "opacity": 0.28,
          "palette": "cloth"
        }
      ],
      "fadeFraction": 0.4
    },
    "movement": {
      "name": "Darkglass Slip",
      "description": "the humanlike silhouette briefly opens into a curved asymmetrical expressive pose, then fluidly folds back into a composed narrow guard without extra native movement.",
      "gestureId": "darkglass_slip",
      "bodyFamily": "foot",
      "prepare": [
        0.04,
        0.275,
        0.13,
        -0.06
      ],
      "release": [
        0.07,
        -0.32,
        0.23,
        0.08
      ],
      "settle": [
        0.038,
        0.18,
        -0.105,
        -0.045
      ],
      "settleFraction": 0.94,
      "travelAttenuation": 0.86,
      "alternateTwist": true
    },
    "signal": "release"
  },
  "merc_void_saboteur": {
    "id": "merc_void_saboteur",
    "visual": {
      "name": "Graphene Stitch",
      "description": "a thin discontinuous charcoal-silver glimmer briefly traces an existing visible costume edge, then erases in segments without a new stealth effect.",
      "shapeId": "graphene_stitch",
      "anchor": "source",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            -0.11,
            0.16
          ],
          "scale": [
            0.15,
            0.036
          ],
          "rotation": -0.32,
          "start": 0.0,
          "span": 0.0,
          "width": 0.015,
          "opacity": 0.38,
          "palette": "steel"
        },
        {
          "kind": "bar",
          "offset": [
            0.07,
            0.12
          ],
          "scale": [
            0.11,
            0.031
          ],
          "rotation": 0.45,
          "start": 0.0,
          "span": 0.0,
          "width": 0.016,
          "opacity": 0.26,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.16,
            0.075
          ],
          "scale": [
            0.065,
            0.055
          ],
          "rotation": -0.26,
          "start": 0.0,
          "span": 0.0,
          "width": 0.012,
          "opacity": 0.2,
          "palette": "steel"
        }
      ],
      "fadeFraction": 0.36
    },
    "movement": {
      "name": "Graphene Fold",
      "description": "the compact figure makes an angular offset shoulder opening, follows through in a soft lateral curve, then recovers elegantly to quiet center without teleport.",
      "gestureId": "graphene_fold",
      "bodyFamily": "foot",
      "prepare": [
        0.05,
        0.2,
        0.16,
        -0.048
      ],
      "release": [
        0.072,
        -0.28,
        0.25,
        0.084
      ],
      "settle": [
        0.029,
        0.13,
        -0.13,
        -0.046
      ],
      "settleFraction": 0.76,
      "travelAttenuation": 0.89,
      "alternateTwist": true
    },
    "signal": "release"
  }
});

/** Dormant scout design: no supported recon event adapter. Never add to release lookup,
 * infer detection, expose a hidden actor, or manufacture a companion/pose. */
export const COVERT_DORMANT_RECON=Object.freeze({
  "id": "scout_hound",
  "visual": {
    "name": "Ochre Ear-Twitch Accent",
    "description": "an understated warm accent briefly traces the authored human-and-hound silhouette at legitimate detection status, never adding a separate entity.",
    "shapeId": "companion_edge",
    "anchor": "source",
    "elements": [
      {
        "kind": "arc",
        "offset": [
          -0.1,
          0.17
        ],
        "scale": [
          0.25,
          0.1
        ],
        "rotation": -0.28,
        "start": 0.6,
        "span": 1.4,
        "width": 0.024,
        "opacity": 0.34,
        "palette": "warmMetal"
      },
      {
        "kind": "facet",
        "offset": [
          0.09,
          0.13
        ],
        "scale": [
          0.085,
          0.055
        ],
        "rotation": 0.33,
        "start": 0.0,
        "span": 0.0,
        "width": 0.017,
        "opacity": 0.22,
        "palette": "earth"
      }
    ],
    "fadeFraction": 0.42
  },
  "movement": {
    "name": "Twin Attention",
    "description": "the scout’s upper-body glance and the existing hound’s alert pose, where modeled, form a small synchronized turn-and-soften rhythm before travel.",
    "gestureId": "paired_attention",
    "bodyFamily": "foot",
    "prepare": [
      0.02,
      0.105,
      0.065,
      -0.03
    ],
    "release": [
      0.025,
      -0.13,
      0.09,
      0.045
    ],
    "settle": [
      0.014,
      0.06,
      -0.03,
      -0.025
    ],
    "settleFraction": 0.65,
    "travelAttenuation": 0.92,
    "alternateTwist": true
  },
  "eventPolicy": "native_recon_only_no_adapter"
} as const);
