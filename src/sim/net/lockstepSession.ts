/**
 * 2-tick command-buffer lockstep manager.
 * Exchanges compact PlayerCommand batches and compares 64-bit SimStateHash
 * every 20 ticks. Pause / reconnect / desync diagnostics are first-class.
 *
 * A later wave hooks `takeReadyCommands()` into the sim worker command queue.
 */

import { formatSimStateHash64, type SimStateHash64 } from "../math/hash";
import type { PlayerCommand } from "../types";
import { decodePacket, encodePacket, requireProtocol1Command, type NetPacket, type TurnPacket } from "./codec";
import {
  LOCKSTEP_COMMAND_DELAY_TICKS,
  LOCKSTEP_HASH_INTERVAL_TICKS,
  LOCKSTEP_TURN_HISTORY,
  PacketKind,
  type LockstepPhase,
  type PauseReason,
} from "./protocol";
import type { PacketChannel } from "./transport";

export interface LockstepDriver {
  getTick(): number;
  hash(): SimStateHash64;
}

export interface DesyncDiagnostics {
  tick: number;
  localPlayerId: number;
  remotePlayerId: number;
  localHash: string;
  remoteHash: string;
  recentTurns: Array<{ executeTick: number; playerId: number; commandCount: number }>;
  summary: string;
}

export interface LockstepSessionOptions {
  localPlayerId: number;
  playerCount: number;
  seed: number;
  channel: PacketChannel;
  delayTicks?: number;
  hashIntervalTicks?: number;
  driver?: LockstepDriver;
}

export interface ReadyTurn {
  tick: number;
  commands: PlayerCommand[];
}

interface StoredTurn {
  executeTick: number;
  playerId: number;
  commands: PlayerCommand[];
}

const PAUSE_REASON_CODE: Record<PauseReason, number> = {
  user: 1,
  desync: 2,
  disconnect: 3,
  reconnect: 4,
  waiting: 5,
};

export class LockstepSession {
  readonly localPlayerId: number;
  readonly playerCount: number;
  readonly seed: number;
  readonly delayTicks: number;
  readonly hashIntervalTicks: number;

  private channel: PacketChannel;
  private driver: LockstepDriver | undefined;
  private phase: LockstepPhase = "idle";
  private nextSimTick = 0;
  private lastConfirmedTick = -1;
  private helloSent = false;
  private remoteHello = false;
  private paused = false;
  private pauseReason: PauseReason | undefined;
  private desync: DesyncDiagnostics | undefined;
  private readonly pendingLocal: PlayerCommand[] = [];
  private readonly turns = new Map<string, StoredTurn>();
  private readonly history: StoredTurn[] = [];
  private readonly localHashes = new Map<number, SimStateHash64>();
  private readonly remoteHashes = new Map<string, SimStateHash64>();
  private hashChecks = 0;
  private desyncCount = 0;
  // Local batches always seal in contiguous tick order. A cursor prevents
  // a growing linear scan of every historical tick on each simulation pump.
  private sentThrough = -1;

  constructor(options: LockstepSessionOptions) {
    if (options.playerCount < 2) {
      throw new RangeError("lockstep requires at least 2 players");
    }
    if (options.localPlayerId < 0 || options.localPlayerId >= options.playerCount) {
      throw new RangeError("localPlayerId out of range");
    }
    this.localPlayerId = options.localPlayerId;
    this.playerCount = options.playerCount;
    this.seed = options.seed >>> 0;
    this.channel = options.channel;
    this.delayTicks = options.delayTicks ?? LOCKSTEP_COMMAND_DELAY_TICKS;
    this.hashIntervalTicks = options.hashIntervalTicks ?? LOCKSTEP_HASH_INTERVAL_TICKS;
    this.driver = options.driver;
    this.bindChannel(this.channel);
  }

  /** Ensure every local turn through `nextSimTick + delayTicks` has been sent. */
  private emitLocalTurnsThrough(maxTick: number): void {
    while (this.sentThrough < maxTick) this.sendLocalTurn(this.sentThrough + 1);
  }

  getPhase(): LockstepPhase {
    return this.phase;
  }

  getNextSimTick(): number {
    return this.nextSimTick;
  }

  getLastConfirmedTick(): number {
    return this.lastConfirmedTick;
  }

  getHashCheckCount(): number {
    return this.hashChecks;
  }

  getDesyncCount(): number {
    return this.desyncCount;
  }

  getDesyncDiagnostics(): DesyncDiagnostics | undefined {
    return this.desync;
  }

  getPauseReason(): PauseReason | undefined {
    return this.pauseReason;
  }

  isPaused(): boolean {
    return this.paused;
  }

  attachDriver(driver: LockstepDriver): void {
    this.driver = driver;
  }

  start(): void {
    if(this.desync!==undefined)return;
    this.phase = "handshaking";
    this.sendHello();
    this.emitLocalTurnsThrough(this.delayTicks - 1);
    this.tryEnterRunning();
  }

  /**
   * Queue a local command. The command tick is rewritten to
   * `nextSimTick + delayTicks` so every peer executes it on the same frame.
   */
  submitLocalCommand(command: PlayerCommand): PlayerCommand {
    requireProtocol1Command(command);
    const tick = Math.max(this.nextSimTick + this.delayTicks, this.sentThrough + 1);
    // Once a batch has been sent it is immutable on both peers. A command
    // submitted while waiting for the remote turn belongs to the next open batch.
    const scheduled = {
      ...command,
      tick,
      playerId: this.localPlayerId,
    } as PlayerCommand;
    this.pendingLocal.push(scheduled);
    return scheduled;
  }

  /**
   * If every player's batch for the next tick has arrived, return the merged
   * commands in deterministic player order. Otherwise return undefined and
   * leave the session in `waiting`.
   */
  takeReadyCommands(): ReadyTurn | undefined {
    if (this.desync!==undefined || this.paused || this.phase === "desync" || this.phase === "disconnected") {
      return undefined;
    }
    if (!this.helloSent || !this.remoteHello) {
      this.phase = "handshaking";
      return undefined;
    }
    this.flushDueTurns();
    const tick = this.nextSimTick;
    if (!this.hasAllTurns(tick)) {
      this.phase = "waiting";
      return undefined;
    }
    const commands = this.mergeTurn(tick);
    this.phase = "running";
    return { tick, commands };
  }

  /**
   * Call after the sim has applied the ready commands and advanced one tick.
   * Records the local hash and, every `hashIntervalTicks`, exchanges it.
   */
  confirmTick(tick: number, hash?: SimStateHash64): void {
    if (tick !== this.nextSimTick) {
      throw new Error(`confirmTick expected ${this.nextSimTick}, got ${tick}`);
    }
    const digest = hash ?? this.driver?.hash();
    this.lastConfirmedTick = tick;
    this.nextSimTick = tick + 1;
    if (digest !== undefined) {
      this.localHashes.set(this.nextSimTick, digest);
      if (this.nextSimTick > 0 && this.nextSimTick % this.hashIntervalTicks === 0) {
        this.send({
          kind: PacketKind.Hash,
          tick: this.nextSimTick,
          playerId: this.localPlayerId,
          hash: digest,
        });
        this.compareHashes(this.nextSimTick);
      }
    }
  }

  pause(reason: PauseReason = "user"): void {
    if(this.desync!==undefined)return;
    this.paused = true;
    this.pauseReason = reason;
    this.phase = reason === "desync" ? "desync" : "paused";
    this.send({
      kind: PacketKind.Pause,
      playerId: this.localPlayerId,
      reason: PAUSE_REASON_CODE[reason],
    });
  }

  resume(): void {
    if (this.desync!==undefined || this.phase === "desync" || this.phase === "reconnecting" || this.phase === "disconnected") return;
    this.paused = false;
    this.pauseReason = undefined;
    this.phase = this.remoteHello ? "running" : "handshaking";
    this.send({ kind: PacketKind.Resume, playerId: this.localPlayerId });
  }

  notifyDisconnected(): void {
    // A confirmed simulation divergence is not a transport outage. Closing
    // that channel must not relabel or make it resumable without repair.
    if(this.desync!==undefined)return;
    this.paused = true;
    this.pauseReason = "disconnect";
    this.phase = "disconnected";
  }

  /**
   * Attach a replacement channel after a drop. Replays retained turns so the
   * peer can catch up without restarting the match.
   */
  reconnect(channel: PacketChannel): void {
    if (this.desync!==undefined) return;
    this.channel = channel;
    this.remoteHello = false;
    this.helloSent = false;
    this.phase = "reconnecting";
    this.paused = true;
    this.pauseReason = "reconnect";
    this.bindChannel(channel);
  }

  private requestReconnectState(): void {
    this.send({
      kind: PacketKind.ReconnectRequest,
      playerId: this.localPlayerId,
      lastConfirmedTick: this.lastConfirmedTick < 0 ? 0 : this.lastConfirmedTick,
    });
  }

  /** Drive as many ready ticks as possible. Returns ticks confirmed. */
  pump(maxTicks = 8): number {
    let advanced = 0;
    while (advanced < maxTicks) {
      const ready = this.takeReadyCommands();
      if (ready === undefined) break;
      if (this.driver === undefined) {
        this.confirmTick(ready.tick);
      } else {
        this.confirmTick(ready.tick, this.driver.hash());
      }
      advanced += 1;
    }
    return advanced;
  }

  private bindChannel(channel: PacketChannel): void {
    channel.onMessage((bytes) => { if (this.channel === channel) this.onBytes(bytes); });
    channel.onClose(() => { if (this.channel === channel) this.notifyDisconnected(); });
    channel.onOpen(() => {
      if (this.channel !== channel) return;
      if (this.phase === "idle" || this.phase === "disconnected" || this.phase === "reconnecting") {
        this.sendHello();
        if (this.phase === "reconnecting") this.requestReconnectState();
      }
    });
  }

  private sendHello(): void {
    this.send({
      kind: PacketKind.Hello,
      playerId: this.localPlayerId,
      playerCount: this.playerCount,
      seed: this.seed,
      delayTicks: this.delayTicks,
      hashInterval: this.hashIntervalTicks,
    });
    this.helloSent = true;
  }

  private tryEnterRunning(): void {
    if (this.helloSent && this.remoteHello && !this.paused) {
      this.phase = "running";
    }
  }

  private flushDueTurns(): void {
    this.emitLocalTurnsThrough(this.nextSimTick + this.delayTicks);
  }

  private sendLocalTurn(executeTick: number): void {
    if (executeTick <= this.sentThrough) return;
    const commands = this.pendingLocal.filter((command) => command.tick === executeTick);
    this.pendingLocal.splice(
      0,
      this.pendingLocal.length,
      ...this.pendingLocal.filter((command) => command.tick !== executeTick),
    );
    const turn: TurnPacket = {
      kind: PacketKind.Turn,
      executeTick,
      playerId: this.localPlayerId,
      commands,
    };
    this.storeTurn(turn);
    this.sentThrough = executeTick;
    this.send(turn);
  }

  private storeTurn(turn: StoredTurn): void {
    this.turns.set(turnKey(turn.executeTick, turn.playerId), {
      executeTick: turn.executeTick,
      playerId: turn.playerId,
      commands: turn.commands.slice(),
    });
    this.history.push({
      executeTick: turn.executeTick,
      playerId: turn.playerId,
      commands: turn.commands.slice(),
    });
    if (this.history.length > LOCKSTEP_TURN_HISTORY * this.playerCount) {
      this.history.splice(0, this.history.length - LOCKSTEP_TURN_HISTORY * this.playerCount);
    }
  }

  private hasAllTurns(tick: number): boolean {
    for (let playerId = 0; playerId < this.playerCount; playerId++) {
      if (!this.turns.has(turnKey(tick, playerId))) return false;
    }
    return true;
  }

  private mergeTurn(tick: number): PlayerCommand[] {
    const merged: PlayerCommand[] = [];
    for (let playerId = 0; playerId < this.playerCount; playerId++) {
      const turn = this.turns.get(turnKey(tick, playerId));
      if (turn === undefined) continue;
      for (const command of turn.commands) merged.push(command);
    }
    return merged;
  }

  private onBytes(bytes: Uint8Array): void {
    let packet: NetPacket;
    try {
      packet = decodePacket(bytes);
    } catch {
      return;
    }
    this.onPacket(packet);
  }

  private onPacket(packet: NetPacket): void {
    switch (packet.kind) {
      case PacketKind.Hello:
        this.onHello(packet.playerCount, packet.seed, packet.delayTicks, packet.hashInterval);
        break;
      case PacketKind.Turn:
        this.storeTurn(packet);
        break;
      case PacketKind.Hash:
        this.remoteHashes.set(hashKey(packet.tick, packet.playerId), packet.hash);
        this.compareHashes(packet.tick);
        break;
      case PacketKind.Pause:
        if(this.desync!==undefined)break;
        this.paused = true;
        this.pauseReason = "user";
        this.phase = "paused";
        break;
      case PacketKind.Resume:
        if (this.desync===undefined && this.phase !== "desync" && this.phase !== "reconnecting" && this.phase !== "disconnected") {
          this.paused = false;
          this.pauseReason = undefined;
          this.phase = "running";
        }
        break;
      case PacketKind.ReconnectRequest:
        this.sendReconnectState();
        break;
      case PacketKind.ReconnectState:
        if (this.phase !== "reconnecting") break;
        for (const turn of packet.turns) this.storeTurn(turn);
        this.paused = false;
        this.pauseReason = undefined;
        this.phase = "running";
        this.remoteHello = true;
        break;
      case PacketKind.Desync:
        this.recordDesync(packet.tick, packet.playerId, packet.remoteHash, packet.localHash);
        break;
      case PacketKind.Heartbeat:
        break;
      default: {
        const _exhaustive: never = packet;
        void _exhaustive;
      }
    }
  }

  private onHello(playerCount: number, seed: number, delayTicks: number, hashInterval: number): void {
    if (playerCount !== this.playerCount || seed !== this.seed) {
      this.recordDesync(0, this.localPlayerId, 0n, 1n);
      return;
    }
    if (delayTicks !== this.delayTicks || hashInterval !== this.hashIntervalTicks) {
      this.recordDesync(0, this.localPlayerId, 0n, 2n);
      return;
    }
    const firstHello = !this.remoteHello;
    this.remoteHello = true;
    // A replacement may open before the remote callback is installed. Retry
    // the initial request once the first compatible remote hello arrives.
    if (firstHello && this.phase === "reconnecting") this.requestReconnectState();
    this.tryEnterRunning();
  }

  private compareHashes(tick: number): void {
    const local = this.localHashes.get(tick);
    if (local === undefined) return;
    for (let playerId = 0; playerId < this.playerCount; playerId++) {
      if (playerId === this.localPlayerId) continue;
      const remote = this.remoteHashes.get(hashKey(tick, playerId));
      if (remote === undefined) continue;
      this.hashChecks += 1;
      if (remote !== local) {
        this.recordDesync(tick, playerId, local, remote);
        this.send({
          kind: PacketKind.Desync,
          tick,
          playerId: this.localPlayerId,
          localHash: local,
          remoteHash: remote,
        });
      }
    }
  }

  private recordDesync(
    tick: number,
    remotePlayerId: number,
    localHash: SimStateHash64,
    remoteHash: SimStateHash64,
  ): void {
    this.desyncCount += 1;
    this.paused = true;
    this.pauseReason = "desync";
    this.phase = "desync";
    const recentTurns = this.history.slice(-12).map((turn) => ({
      executeTick: turn.executeTick,
      playerId: turn.playerId,
      commandCount: turn.commands.length,
    }));
    const localHex = formatSimStateHash64(localHash);
    const remoteHex = formatSimStateHash64(remoteHash);
    this.desync = {
      tick,
      localPlayerId: this.localPlayerId,
      remotePlayerId,
      localHash: localHex,
      remoteHash: remoteHex,
      recentTurns,
      summary:
        `Desync at tick ${tick}: local player ${this.localPlayerId} hash ${localHex} ` +
        `!= player ${remotePlayerId} hash ${remoteHex}. Match paused.`,
    };
  }

  private sendReconnectState(): void {
    const minTick = Math.max(0, this.lastConfirmedTick - LOCKSTEP_TURN_HISTORY);
    const turns: TurnPacket[] = this.history
      .filter((turn) => turn.playerId === this.localPlayerId && turn.executeTick >= minTick)
      .map((turn) => ({
        kind: PacketKind.Turn,
        executeTick: turn.executeTick,
        playerId: turn.playerId,
        commands: turn.commands,
      }));
    this.send({
      kind: PacketKind.ReconnectState,
      playerId: this.localPlayerId,
      lastConfirmedTick: this.lastConfirmedTick < 0 ? 0 : this.lastConfirmedTick,
      turns,
    });
    this.sendHello();
    for (let tick = this.nextSimTick; tick < this.nextSimTick + this.delayTicks; tick++) {
      const stored = this.turns.get(turnKey(tick, this.localPlayerId));
      if (stored !== undefined) {
        this.send({
          kind: PacketKind.Turn,
          executeTick: stored.executeTick,
          playerId: stored.playerId,
          commands: stored.commands,
        });
      }
    }
  }

  private send(packet: NetPacket): void {
    if (!this.channel.isOpen()) return;
    this.channel.send(encodePacket(packet));
  }
}

function turnKey(tick: number, playerId: number): string {
  return `${tick}:${playerId}`;
}

function hashKey(tick: number, playerId: number): string {
  return `${tick}:${playerId}`;
}

/**
 * Later-wave hook: drain ready lockstep commands into the worker queue.
 * Returns the number of commands forwarded.
 */
export function drainLockstepIntoQueue(
  session: LockstepSession,
  enqueue: (command: PlayerCommand) => void,
): number {
  const ready = session.takeReadyCommands();
  if (ready === undefined) return 0;
  for (const command of ready.commands) enqueue(command);
  return ready.commands.length;
}
