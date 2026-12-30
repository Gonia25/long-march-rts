/**
 * Registration hook for later waves.
 * Integration owns `src/main.ts` / `simWorker.ts`; call this from those files
 * once Wave 4C is merged to obtain the lockstep + WebRTC constructors.
 */

import { LockstepSession, drainLockstepIntoQueue } from "./lockstepSession";
import { WebRTCTransport } from "./webrtcTransport";
import { createMockChannelPair } from "./mockChannel";
import { PeerJsRelay } from "./peerjsRelay";
import {
  LOCKSTEP_COMMAND_DELAY_TICKS,
  LOCKSTEP_HASH_INTERVAL_TICKS,
  SIM_TICK_HZ,
} from "./protocol";

export interface LockstepNetApi {
  LockstepSession: typeof LockstepSession;
  WebRTCTransport: typeof WebRTCTransport;
  createMockChannelPair: typeof createMockChannelPair;
  PeerJsRelay: typeof PeerJsRelay;
  drainLockstepIntoQueue: typeof drainLockstepIntoQueue;
  commandDelayTicks: number;
  hashIntervalTicks: number;
  tickHz: number;
}

let registered: LockstepNetApi | undefined;

/** Idempotent register function. Later waves import this name. */
export function registerLockstepNet(): LockstepNetApi {
  if (registered !== undefined) return registered;
  registered = {
    LockstepSession,
    WebRTCTransport,
    createMockChannelPair,
    PeerJsRelay,
    drainLockstepIntoQueue,
    commandDelayTicks: LOCKSTEP_COMMAND_DELAY_TICKS,
    hashIntervalTicks: LOCKSTEP_HASH_INTERVAL_TICKS,
    tickHz: SIM_TICK_HZ,
  };
  return registered;
}
