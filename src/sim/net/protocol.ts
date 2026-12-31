/**
 * Lockstep / WebRTC protocol constants from BUILD_PLAN §3.1 and §3.3.
 * These are engine contracts, not gameplay stats from `/data/*.json`.
 */

import { SIM_TICK_HZ } from "../world/clock";

export { SIM_TICK_HZ };

/** Milliseconds per simulation tick (`1000 / SIM_TICK_HZ`). */
export const SIM_TICK_MS = 50;

/**
 * Command-buffer depth from BUILD_PLAN: 2 ticks = 100 ms jitter tolerance.
 * Local orders execute on `issueTick + LOCKSTEP_COMMAND_DELAY_TICKS`.
 */
export const LOCKSTEP_COMMAND_DELAY_TICKS = 2;

/** BUILD_PLAN: compare 64-bit SimStateHash every 20 ticks. */
export const LOCKSTEP_HASH_INTERVAL_TICKS = 20;

/** Packet magic `'LM'` little-endian. */
export const NET_MAGIC = 0x4d4c;

/** Wire protocol version. */
export const NET_PROTOCOL_VERSION = 1;

/** Maximum players supported by SimWorld / maps.json Gigantic. */
export const NET_MAX_PLAYERS = 8;

/** How many executed turns to retain for reconnect replay. */
export const LOCKSTEP_TURN_HISTORY = 256;

export const PacketKind = {
  Hello: 1,
  Turn: 2,
  Hash: 3,
  Pause: 4,
  Resume: 5,
  ReconnectRequest: 6,
  ReconnectState: 7,
  Desync: 8,
  Heartbeat: 9,
} as const;

export type PacketKindId = (typeof PacketKind)[keyof typeof PacketKind];

export const CommandTypeCode = {
  move: 1,
  attack: 2,
  attackMove: 3,
  gather: 4,
  build: 5,
  repair: 6,
  populate: 7,
  stop: 8,
  holdPosition: 9,
  train: 10,
  research: 11,
  ageUp: 12,
  rally: 13,
  stance: 14,
  cancelLast: 15,
  deliver: 16,
  ability: 17,
  embark: 18,
  land: 19,
} as const;

export const EntityKindCode = {
  unit: 1,
  building: 2,
  resourceSite: 3,
} as const;

export const StanceCode = {
  aggressive: 1,
  defensive: 2,
  standGround: 3,
  hold: 4,
} as const;

export type LockstepPhase =
  | "idle"
  | "handshaking"
  | "running"
  | "waiting"
  | "paused"
  | "desync"
  | "disconnected"
  | "reconnecting";

export type PauseReason = "user" | "desync" | "disconnect" | "reconnect" | "waiting";

/** Public STUN used only for ICE candidate gathering. Zero paid game servers. */
export const DEFAULT_STUN_URLS = ["stun:stun.l.google.com:19302"] as const;

/** Free PeerJS cloud broker host. Optional signaling relay; copy-paste SDP always works. */
export const PEERJS_CLOUD_HOST = "0.peerjs.com";
export const PEERJS_CLOUD_PATH = "/peerjs";
export const PEERJS_CLOUD_KEY = "peerjs";

/** DataChannel label shared by both peers. */
export const LOCKSTEP_DATACHANNEL_LABEL = "long-march-lockstep";
