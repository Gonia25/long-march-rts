/** DORMANT fitted-Primal animation authoring data. Do not register as active.
 * The three named V2 concepts are adapted only after the actual fitted Primal
 * pose rig and visible native event observers are qualified. Rock Slinger:
 * preserve original authoritative separate release/arrival; additional
 * decorative mark can only follow the one existing visible stone/confirmed
 * receiver event, never a new stone, release, hit or trajectory. Trail Scout:
 * only actual existing visible defensive release in this release schema;
 * native detection-status visual remains dormant until its genuine observer
 * is qualified, never reveal hidden actors. No game/graphic/model changes. */
import type { LocalSignatureRecipe } from "./signatureRecipe";
export const PRIMAL_DORMANT_PROFILES:Readonly<Record<string,LocalSignatureRecipe>> = {
  "clubman": {
    "id": "clubman",
    "visual": {
      "name": "Ochre Half-Moon",
      "description": "one earthy muted crescent on the moving club silhouette and a small ochre contact fleck, disappearing before ready stance.",
      "shapeId": "earth_crescent",
      "anchor": "both",
      "elements": [
        {
          "kind": "arc",
          "offset": [
            0.13,
            0.14
          ],
          "scale": [
            0.77,
            0.57
          ],
          "rotation": -0.32,
          "start": -0.96,
          "span": 1.42,
          "width": 0.057,
          "opacity": 0.59,
          "palette": "earth"
        },
        {
          "kind": "facet",
          "offset": [
            0.31,
            -0.06
          ],
          "scale": [
            0.2,
            0.17
          ],
          "rotation": 0.51,
          "start": 0,
          "span": 0.8,
          "width": 0.025,
          "opacity": 0.46,
          "palette": "wood"
        }
      ],
      "particle": "grit",
      "fadeFraction": 0.39
    },
    "movement": {
      "name": "Granite Swing",
      "description": "exaggerate the weight of the club through a broad theatrical torso curl, powerful sculpted extension and a slightly uneven arm-and-hip return.",
      "gestureId": "weighted_arc",
      "bodyFamily": "foot",
      "prepare": [
        0.085,
        -0.23,
        0.085,
        -0.06
      ],
      "release": [
        -0.045,
        0.31,
        0.25,
        0.115
      ],
      "settle": [
        0.065,
        -0.145,
        -0.095,
        -0.044
      ],
      "settleFraction": 0.79,
      "travelAttenuation": 0.75,
      "alternateTwist": true
    }
  },
  "trail_scout": {
    "id": "trail_scout",
    "visual": {
      "name": "Fern Flick",
      "description": "a tiny green-brown cloth-like glint briefly accents existing defensive or detection status, deliberately quieter than frontline effects.",
      "shapeId": "cloth_flick",
      "anchor": "source",
      "elements": [
        {
          "kind": "facet",
          "offset": [
            -0.22,
            0.14
          ],
          "scale": [
            0.3,
            0.16
          ],
          "rotation": 0.49,
          "start": 0,
          "span": 0.98,
          "width": 0.019,
          "opacity": 0.44,
          "palette": "cloth"
        },
        {
          "kind": "bar",
          "offset": [
            0.14,
            0.2
          ],
          "scale": [
            0.29,
            0.12
          ],
          "rotation": -0.59,
          "start": 0,
          "span": 0.77,
          "width": 0.013,
          "opacity": 0.32,
          "palette": "earth"
        }
      ],
      "particle": "grit",
      "fadeFraction": 0.24
    },
    "movement": {
      "name": "Fox Pause",
      "description": "an alert torso inclination and quick curved silhouette response end in a nimble upright reset that flows naturally into reconnaissance travel.",
      "gestureId": "alert_curve",
      "bodyFamily": "foot",
      "prepare": [
        0.035,
        -0.09,
        0.043,
        -0.021
      ],
      "release": [
        -0.025,
        0.17,
        0.13,
        0.061
      ],
      "settle": [
        0.022,
        -0.072,
        -0.048,
        -0.02
      ],
      "settleFraction": 0.42,
      "travelAttenuation": 0.86,
      "alternateTwist": true
    }
  },
  "rock_slinger": {
    "id": "rock_slinger",
    "visual": {
      "name": "Pebble Wake",
      "description": "the existing authorized stone receives a tiny cool-gray visual tail and a discrete chalk-colored contact fleck, never an extra stone.",
      "shapeId": "pebble_tail",
      "anchor": "both",
      "elements": [
        {
          "kind": "bar",
          "offset": [
            0.18,
            0.08
          ],
          "scale": [
            0.43,
            0.13
          ],
          "rotation": -0.41,
          "start": 0,
          "span": 0.76,
          "width": 0.019,
          "opacity": 0.53,
          "palette": "stone"
        },
        {
          "kind": "facet",
          "offset": [
            0.31,
            0.04
          ],
          "scale": [
            0.18,
            0.14
          ],
          "rotation": 0.37,
          "start": 0,
          "span": 0.92,
          "width": 0.018,
          "opacity": 0.51,
          "palette": "stone"
        }
      ],
      "particle": "chalk",
      "fadeFraction": 0.31
    },
    "movement": {
      "name": "Cord Rebound",
      "description": "a tall loose-shouldered silhouette rhythm closes into the established release and continues through a smooth elastic-looking torso and wrist return.",
      "gestureId": "elastic_return",
      "bodyFamily": "foot",
      "prepare": [
        0.045,
        -0.18,
        0.1,
        -0.033
      ],
      "release": [
        -0.02,
        0.27,
        0.21,
        0.095
      ],
      "settle": [
        0.031,
        -0.102,
        -0.125,
        -0.025
      ],
      "settleFraction": 0.65,
      "travelAttenuation": 0.78,
      "alternateTwist": true
    }
  }
};
