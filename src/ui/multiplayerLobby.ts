/**
 * Cross-play multiplayer lobby: room codes, copy-paste / QR SDP, optional PeerJS.
 * Lobby numbers (pop, ages, maps, modes, civs) come from DataRegistry /data/*.json.
 */

import type { DataRegistry } from "../sim/data/registry";
import {
  decodeSignalBlob,
  encodeQr,
  extractSignalFromPaste,
  generateRoomCode,
  LockstepSession,
  PeerJsRelay,
  qrModule,
  WebRTCTransport,
  type HostedTransport,
  type SessionSignal,
} from "../sim/net/index";

export interface MultiplayerLobbySettings {
  mapTypeId: string;
  mapSizeId: string;
  modeId: string;
  popCap: number;
  startAge: number;
  endAge: number;
  civId: string;
  seed: number;
}

export interface MultiplayerMatchStart {
  localPlayerId: number;
  settings: MultiplayerLobbySettings;
  session: LockstepSession;
  transport: WebRTCTransport;
  roomCode: string;
}

export interface MultiplayerLobbyOptions {
  registry: DataRegistry;
  host: HTMLElement;
  document?: Document;
  seed?: number;
}

const STYLE_ID = "long-march-mp-lobby-styles";

const LOBBY_CSS = `
.lm-mp {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(ellipse at 30% 20%, rgba(92, 64, 32, 0.45), transparent 55%),
    linear-gradient(180deg, #1b1612 0%, #2a2118 100%);
  color: #f3e6d4;
  font-family: "Palatino Linotype", Palatino, "Times New Roman", serif;
  pointer-events: auto;
}
.lm-mp * { box-sizing: border-box; }
.lm-mp-panel {
  width: min(920px, 96vw);
  max-height: 94vh;
  overflow: auto;
  padding: 1.1rem 1.25rem 1.3rem;
  border: 1px solid #8a6a3b;
  background: linear-gradient(180deg, rgba(42, 33, 24, 0.96), rgba(27, 22, 18, 0.96));
  box-shadow: 0 12px 40px rgba(0,0,0,0.45);
}
.lm-mp h1 { margin: 0 0 0.2rem; font-size: 1.45rem; letter-spacing: 0.08em; }
.lm-mp h2 { margin: 0.8rem 0 0.4rem; font-size: 1rem; color: #e2c48a; }
.lm-mp p, .lm-mp label { font-size: 0.9rem; }
.lm-mp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.55rem 0.8rem; }
.lm-mp label { display: flex; flex-direction: column; gap: 0.2rem; color: #c4b19a; }
.lm-mp select, .lm-mp input, .lm-mp textarea, .lm-mp button {
  font: inherit;
  color: #f3e6d4;
  background: #241c16;
  border: 1px solid #8a6a3b;
  padding: 0.35rem 0.45rem;
}
.lm-mp textarea { width: 100%; min-height: 4.4rem; resize: vertical; }
.lm-mp button { cursor: pointer; background: #5c4020; }
.lm-mp button:hover { background: #7a5530; }
.lm-mp-row { display: flex; flex-wrap: wrap; gap: 0.45rem; margin: 0.45rem 0; }
.lm-mp-status { min-height: 1.3rem; color: #e2c48a; }
.lm-mp-qr { background: #f3e6d4; padding: 0.4rem; width: max-content; }
.lm-mp-diag { white-space: pre-wrap; font-size: 0.8rem; color: #f0b4a0; }
`;

export class MultiplayerLobby {
  private readonly registry: DataRegistry;
  private readonly host: HTMLElement;
  private readonly doc: Document;
  private readonly seed: number;
  private root: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private diagEl: HTMLElement | null = null;
  private hosted: HostedTransport | undefined;
  private joined: HostedTransport | undefined;
  private session: LockstepSession | undefined;
  private relay: PeerJsRelay | undefined;
  private matchHandler: ((start: MultiplayerMatchStart) => void) | undefined;
  private settings: MultiplayerLobbySettings;

  constructor(options: MultiplayerLobbyOptions) {
    this.registry = options.registry;
    this.host = options.host;
    this.doc = options.document ?? document;
    this.seed = options.seed ?? 1;
    this.settings = defaultSettings(this.registry, this.seed);
  }

  onMatchStart(handler: (start: MultiplayerMatchStart) => void): void {
    this.matchHandler = handler;
  }

  mount(): void {
    this.unmount();
    this.ensureStyles();
    const root = this.doc.createElement("div");
    root.className = "lm-mp";
    root.dataset.testid = "multiplayer-lobby";
    root.append(this.buildPanel());
    this.host.append(root);
    this.root = root;
  }

  unmount(): void {
    this.relay?.close();
    this.hosted?.transport.close();
    this.joined?.transport.close();
    this.root?.remove();
    this.root = null;
  }

  getSettings(): MultiplayerLobbySettings {
    return { ...this.settings };
  }

  getSession(): LockstepSession | undefined {
    return this.session;
  }

  private buildPanel(): HTMLElement {
    const panel = this.doc.createElement("div");
    panel.className = "lm-mp-panel";
    const title = this.doc.createElement("h1");
    title.textContent = "LONG MARCH — Cross-Play Lobby";
    const blurb = this.doc.createElement("p");
    blurb.textContent =
      "PC and iPad lockstep over WebRTC. Exchange a room code by copy-paste or QR. Optional free PeerJS relay. No paid servers.";
    panel.append(title, blurb, this.buildSettings(), this.buildConnect(), this.buildStatus());
    return panel;
  }

  private buildSettings(): HTMLElement {
    const wrap = this.doc.createElement("div");
    const heading = this.doc.createElement("h2");
    heading.textContent = "Match settings";
    const grid = this.doc.createElement("div");
    grid.className = "lm-mp-grid";
    grid.append(
      this.selectField("Map", this.registry.maps.types.map((t) => [t.id, t.name]), this.settings.mapTypeId, (v) => {
        this.settings.mapTypeId = v;
      }),
      this.selectField("Size", this.registry.maps.sizes.map((s) => [s.id, s.name]), this.settings.mapSizeId, (v) => {
        this.settings.mapSizeId = v;
      }),
      this.selectField(
        "Mode",
        this.registry.modes.game_modes.map((m) => [m.id, m.name]),
        this.settings.modeId,
        (v) => {
          this.settings.modeId = v;
        },
      ),
      this.selectField(
        "Population",
        this.registry.modes.population_per_player_options.map((n) => [String(n), String(n)]),
        String(this.settings.popCap),
        (v) => {
          this.settings.popCap = Number(v);
        },
      ),
      this.selectField(
        "Civilization",
        this.registry.civilizations.map((c) => [c.id, c.name]),
        this.settings.civId,
        (v) => {
          this.settings.civId = v;
        },
      ),
      this.ageField("Start Age", this.settings.startAge, (n) => {
        this.settings.startAge = n;
      }),
      this.ageField("End Age", this.settings.endAge, (n) => {
        this.settings.endAge = n;
      }),
    );
    wrap.append(heading, grid);
    return wrap;
  }

  private buildConnect(): HTMLElement {
    const wrap = this.doc.createElement("div");
    const heading = this.doc.createElement("h2");
    heading.textContent = "Connect";
    const peerToggle = this.doc.createElement("label");
    const peerCheck = this.doc.createElement("input");
    peerCheck.type = "checkbox";
    peerCheck.dataset.testid = "peerjs-toggle";
    peerToggle.append(peerCheck, this.doc.createTextNode(" Use free PeerJS relay"));

    const hostBtn = this.button("Host match", "host-match", () => {
      void this.hostMatch(peerCheck.checked);
    });
    const joinBtn = this.button("Join match", "join-match", () => {
      void this.joinMatch(peerCheck.checked);
    });

    const room = this.doc.createElement("input");
    room.placeholder = "Room code";
    room.dataset.testid = "room-code";

    const paste = this.doc.createElement("textarea");
    paste.placeholder = "Paste remote SDP / LM1 signaling blob";
    paste.dataset.testid = "signal-paste";

    const localBlob = this.doc.createElement("textarea");
    localBlob.readOnly = true;
    localBlob.dataset.testid = "signal-local";
    localBlob.placeholder = "Local signaling blob appears here";

    const copyBtn = this.button("Copy local blob", "copy-signal", () => {
      void navigator.clipboard?.writeText(localBlob.value);
    });
    const applyAnswer = this.button("Apply guest answer", "apply-answer", () => {
      void this.applyAnswer(paste.value);
    });

    const qrHost = this.doc.createElement("div");
    qrHost.dataset.testid = "signal-qr";

    wrap.append(
      heading,
      peerToggle,
      room,
      paste,
      localBlob,
      qrHost,
    );
    const row = this.doc.createElement("div");
    row.className = "lm-mp-row";
    row.append(hostBtn, joinBtn, copyBtn, applyAnswer);
    wrap.append(row);
    this.connectEls = { room, paste, localBlob, qrHost };
    return wrap;
  }

  private connectEls:
    | { room: HTMLInputElement; paste: HTMLTextAreaElement; localBlob: HTMLTextAreaElement; qrHost: HTMLElement }
    | undefined;

  private buildStatus(): HTMLElement {
    const wrap = this.doc.createElement("div");
    const status = this.doc.createElement("div");
    status.className = "lm-mp-status";
    status.dataset.testid = "mp-status";
    const diag = this.doc.createElement("div");
    diag.className = "lm-mp-diag";
    diag.dataset.testid = "mp-desync";
    this.statusEl = status;
    this.diagEl = diag;
    wrap.append(status, diag);
    return wrap;
  }

  private async hostMatch(usePeerJs: boolean): Promise<void> {
    try {
      this.setStatus("Creating WebRTC offer…");
      const roomCode = this.connectEls?.room.value.trim() || generateRoomCode();
      if (this.connectEls !== undefined) this.connectEls.room.value = roomCode;
      this.hosted = await WebRTCTransport.host({ roomCode });
      this.showLocalSignal(this.hosted.signalBlob);
      if (usePeerJs) {
        this.relay = new PeerJsRelay();
        await this.relay.connect({ roomCode, role: "host" });
        this.relay.sendBlob(roomCode, "guest", this.hosted.signalBlob);
        this.setStatus(`Hosting ${roomCode}. Waiting for guest via PeerJS or pasted answer…`);
        const answerBlob = await this.relay.waitForBlob();
        await this.applyAnswer(answerBlob);
        return;
      }
      this.setStatus(`Hosting ${roomCode}. Share the blob / QR, then paste the guest answer.`);
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  private async joinMatch(usePeerJs: boolean): Promise<void> {
    try {
      const roomCode = this.connectEls?.room.value.trim() ?? "";
      let remote: SessionSignal;
      if (usePeerJs) {
        if (roomCode.length === 0) throw new Error("Enter the host room code");
        this.relay = new PeerJsRelay();
        await this.relay.connect({ roomCode, role: "guest" });
        this.setStatus("Waiting for host offer via PeerJS…");
        remote = decodeSignalBlob(await this.relay.waitForBlob());
      } else {
        remote = extractSignalFromPaste(this.connectEls?.paste.value ?? "");
      }
      this.joined = await WebRTCTransport.join(remote);
      this.showLocalSignal(this.joined.signalBlob);
      if (usePeerJs && this.relay !== undefined) {
        this.relay.sendBlob(remote.roomCode, "host", this.joined.signalBlob);
      }
      this.beginSession(1, this.joined.transport, remote.roomCode);
      this.setStatus("Joined. Send the answer blob back to the host if you used copy-paste.");
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  private async applyAnswer(text: string): Promise<void> {
    if (this.hosted === undefined) throw new Error("Host a match before applying an answer");
    const answer = extractSignalFromPaste(text);
    await WebRTCTransport.acceptAnswer(this.hosted.transport, answer);
    this.beginSession(0, this.hosted.transport, this.hosted.roomCode);
    this.setStatus("Guest answer applied. Lockstep session starting.");
  }

  private beginSession(localPlayerId: number, transport: WebRTCTransport, roomCode: string): void {
    this.session = new LockstepSession({
      localPlayerId,
      playerCount: 2,
      seed: this.settings.seed,
      channel: transport,
    });
    const start = (): void => {
      this.session?.start();
      this.matchHandler?.({
        localPlayerId,
        settings: this.getSettings(),
        session: this.session as LockstepSession,
        transport,
        roomCode,
      });
    };
    if (transport.isOpen()) start();
    else transport.onOpen(start);
    transport.onClose(() => {
      this.session?.notifyDisconnected();
      this.setStatus("Peer disconnected. Match paused — host or join again to reconnect.");
    });
  }

  private showLocalSignal(blob: string): void {
    if (this.connectEls === undefined) return;
    this.connectEls.localBlob.value = blob;
    this.connectEls.qrHost.replaceChildren();
    try {
      const matrix = encodeQr(blob);
      const canvas = this.doc.createElement("canvas");
      const scale = 4;
      canvas.width = matrix.size * scale;
      canvas.height = matrix.size * scale;
      canvas.className = "lm-mp-qr";
      const ctx = canvas.getContext("2d");
      if (ctx !== null) {
        ctx.fillStyle = "#f3e6d4";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#1b1612";
        for (let y = 0; y < matrix.size; y++) {
          for (let x = 0; x < matrix.size; x++) {
            if (qrModule(matrix, x, y)) ctx.fillRect(x * scale, y * scale, scale, scale);
          }
        }
      }
      this.connectEls.qrHost.append(canvas);
    } catch {
      const note = this.doc.createElement("p");
      note.textContent = "Blob is large for QR — use copy-paste.";
      this.connectEls.qrHost.append(note);
    }
  }

  refreshDiagnostics(): void {
    const diag = this.session?.getDesyncDiagnostics();
    if (this.diagEl === null) return;
    this.diagEl.textContent = diag === undefined ? "" : diag.summary;
  }

  private setStatus(text: string): void {
    if (this.statusEl !== null) this.statusEl.textContent = text;
    this.refreshDiagnostics();
  }

  private selectField(
    label: string,
    options: Array<[string, string]>,
    value: string,
    onChange: (value: string) => void,
  ): HTMLElement {
    const wrap = this.doc.createElement("label");
    wrap.append(this.doc.createTextNode(label));
    const select = this.doc.createElement("select");
    for (const [id, name] of options) {
      const opt = this.doc.createElement("option");
      opt.value = id;
      opt.textContent = name;
      if (id === value) opt.selected = true;
      select.append(opt);
    }
    select.addEventListener("change", () => onChange(select.value));
    wrap.append(select);
    return wrap;
  }

  private ageField(label: string, value: number, onChange: (value: number) => void): HTMLElement {
    const ages = this.registry.ages.map((age) => [String(age.id), `${age.id} ${age.name}`] as [string, string]);
    return this.selectField(label, ages, String(value), (v) => onChange(Number(v)));
  }

  private button(label: string, testId: string, onClick: () => void): HTMLButtonElement {
    const btn = this.doc.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.dataset.testid = testId;
    btn.addEventListener("click", onClick);
    return btn;
  }

  private ensureStyles(): void {
    if (this.doc.getElementById(STYLE_ID) !== null) return;
    const style = this.doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = LOBBY_CSS;
    this.doc.head.append(style);
  }
}

function defaultSettings(registry: DataRegistry, seed: number): MultiplayerLobbySettings {
  const lobby = registry.modes.lobby_settings;
  const startAge = readAgeBound(lobby, "start_age", registry.ages[0]?.id ?? 1);
  const endAge = readAgeBound(lobby, "end_age", registry.ages[registry.ages.length - 1]?.id ?? startAge);
  const twoPlayerSize =
    registry.maps.sizes.find((size) => size.max_players >= 2) ?? registry.maps.sizes[0];
  return {
    mapTypeId: registry.maps.types[0]?.id ?? "river_valley",
    mapSizeId: twoPlayerSize?.id ?? "tiny",
    modeId: registry.modes.game_modes[0]?.id ?? "standard",
    popCap: registry.modes.population_per_player_default,
    startAge,
    endAge,
    civId: registry.civilizations[0]?.id ?? "",
    seed,
  };
}

function readAgeBound(lobby: Record<string, unknown>, key: string, fallback: number): number {
  const raw = lobby[key];
  if (raw !== null && typeof raw === "object" && "default" in raw) {
    const value = (raw as { default: unknown }).default;
    if (typeof value === "number") return value;
  }
  return fallback;
}
