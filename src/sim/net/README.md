# Wave 4C — WebRTC lockstep multiplayer

Owned by Agent-4C. Later waves hook these modules into the sim worker command queue. This folder does **not** edit `src/main.ts`, `src/sim/simWorker.ts`, `src/sim/types.ts`, or `src/sim/worldState.ts`.

## Register function

```ts
import { registerLockstepNet } from "./sim/net";

const net = registerLockstepNet();
// net.LockstepSession, net.WebRTCTransport, net.drainLockstepIntoQueue
```

**Register function name:** `registerLockstepNet`

## Public interfaces

| Export | Role |
|---|---|
| `LockstepSession` | 2-tick command-buffer lockstep. Submit local `PlayerCommand`s, drain ready batches, confirm ticks, pause/reconnect, desync diagnostics. |
| `WebRTCTransport` | Reliable ordered `RTCDataChannel` (`long-march-lockstep`). Host/join with ICE-complete SDP. |
| `createMockChannelPair` | In-memory channel for tests. |
| `PeerJsRelay` | Optional free PeerJS cloud signaling (`0.peerjs.com`). Copy-paste/QR always works without it. |
| `encodeQr` | QR matrix for a signaling blob. |
| `MultiplayerLobby` (`src/ui/multiplayerLobby.ts`) | Host/join UI: room code, copy-paste SDP, QR, PeerJS toggle, lobby settings from `DataRegistry`. |

## Protocol (BUILD_PLAN §3.3)

- Sim tick rate: **20 Hz** (`src/sim/world/clock.ts`).
- Command delay: **2 ticks** (100 ms jitter tolerance). A command issued while the session is about to simulate tick `N` executes on tick `N+2`.
- Empty batches are still sent so the remote peer can advance.
- Commands from all players for tick `T` are merged in ascending `playerId` order.
- After every **20** confirmed ticks, each peer sends its 64-bit `SimStateHash`. A mismatch pauses the match and fills `DesyncDiagnostics`.

Gameplay numbers are never stored here. Match setup (map, pop, ages, civs, mode) is read from `/data/*.json` via `DataRegistry` in the lobby.

## Hook into the worker command queue

Integration (later wave) should, each 50 ms worker tick:

```ts
import { enqueueCommand } from "../worldState";
import { drainLockstepIntoQueue, type LockstepSession } from "./net";

function onWorkerTick(session: LockstepSession, world: SimWorld): void {
  const ready = session.takeReadyCommands();
  if (ready === undefined) {
    // Stall rendering interpolation; show "waiting for peer".
    return;
  }
  for (const command of ready.commands) enqueueCommand(world, command);
  // existing sim step...
  session.confirmTick(ready.tick, computeSimStateHash64(world));
}

// Local input / AI:
session.submitLocalCommand(command);

// Convenience:
drainLockstepIntoQueue(session, (command) => enqueueCommand(world, command));
```

Do **not** enqueue local commands directly into `world.commandQueue` during a network match. Submit them through `LockstepSession` so every peer executes the same batch on the same tick.

## Signaling (zero paid servers)

1. **Host** calls `WebRTCTransport.host()`. Share `roomCode`, `signalBlob`, and the QR of that blob.
2. **Guest** pastes the blob (or scans the QR / receives it via PeerJS) and calls `WebRTCTransport.join(signal)`.
3. Guest shares the answer blob. Host calls `WebRTCTransport.acceptAnswer(transport, answer)`.
4. Both construct `LockstepSession` with the open transport.

Optional: enable the PeerJS toggle in `MultiplayerLobby`. The broker only relays the signaling blob.

STUN (`stun:stun.l.google.com:19302`) is used only for ICE candidate gathering.

## Pause / reconnect

- `session.pause()` / `session.resume()` broadcast control packets.
- DataChannel close moves the session to `disconnected` and pauses.
- After a new transport is up, `session.reconnect(channel)` requests retained turns (`LOCKSTEP_TURN_HISTORY`) so the match can resume.

## Lobby mount (integration)

```ts
import { MultiplayerLobby } from "./ui/multiplayerLobby";

const lobby = new MultiplayerLobby({ registry, host: document.body });
lobby.mount();
lobby.onMatchStart((setup) => {
  // setup.session, setup.transport, setup.settings — start the worker match
});
```

## Purity

Lockstep, codec, mock channel, signaling, and QR are integer/string code with no Three.js. `WebRTCTransport` and `PeerJsRelay` use browser WebRTC/WebSocket APIs and are not part of the deterministic sim step.
