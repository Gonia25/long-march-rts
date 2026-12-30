/** Wave 1D input surface: touch + PC controller bound to `/data/controls.json`. */

export { InputController } from "./InputController";
export { MapPlacementValidator } from "./placement";
export { loadControlsConfig, clampZoomTiles } from "./controlsConfig";
export type { ControlsConfig } from "./controlsConfig";
export {
  OrthoPickStub,
  CameraStub,
  PlacementStub,
  stubTraceWallSegment,
  emptyWorldView,
} from "./stubs";
export type {
  SelectionFilter,
  PointerSample,
  KeySample,
  PickAdapter,
  CameraAdapter,
  PlacementValidator,
  InputWorldView,
  InputHudState,
  HudAction,
  InputControllerOptions,
  CameraIntent,
} from "./types";
