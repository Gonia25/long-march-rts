/** Wave 4C public surface: lockstep session, WebRTC transport, free signaling. */

export {
  SIM_TICK_HZ,
  SIM_TICK_MS,
  LOCKSTEP_COMMAND_DELAY_TICKS,
  LOCKSTEP_HASH_INTERVAL_TICKS,
  NET_MAX_PLAYERS,
  LOCKSTEP_DATACHANNEL_LABEL,
  DEFAULT_STUN_URLS,
  PEERJS_CLOUD_HOST,
} from "./protocol";
export type { LockstepPhase, PauseReason } from "./protocol";

export type { PacketChannel, PacketHandler } from "./transport";
export { createMockChannelPair } from "./mockChannel";
export type { MockChannelPair, MockChannelOptions } from "./mockChannel";

export {
  encodePacket,
  decodePacket,
  encodeCommand,
  decodeCommand,
  encodeCommandBatch,
  decodeCommandBatch,
} from "./codec";
export type { NetPacket, TurnPacket, HashPacket } from "./codec";

export { LockstepSession, drainLockstepIntoQueue } from "./lockstepSession";
export type {
  LockstepSessionOptions,
  LockstepDriver,
  DesyncDiagnostics,
  ReadyTurn,
} from "./lockstepSession";

export { WebRTCTransport } from "./webrtcTransport";
export type { WebRTCTransportOptions, HostedTransport } from "./webrtcTransport";

export {
  generateRoomCode,
  encodeSignalBlob,
  decodeSignalBlob,
  extractSignalFromPaste,
  parseSdpToSignal,
  signalToSdp,
} from "./signaling";
export type { SessionSignal, SignalRole } from "./signaling";

export { PeerJsRelay } from "./peerjsRelay";
export type { PeerJsRelayOptions } from "./peerjsRelay";

export { encodeQr, qrModule } from "./qr";
export type { QrMatrix } from "./qr";

export {
  registerLockstepNet,
  type LockstepNetApi,
} from "./register";
