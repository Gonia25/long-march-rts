/**
 * Optional free PeerJS cloud signaling relay.
 * Relays compact SDP blobs by room code. Game traffic still uses WebRTC DataChannels.
 * Copy-paste / QR remains available when the public broker is unreachable.
 *
 * Protocol: PeerJS 1.x websocket broker at wss://0.peerjs.com/peerjs
 */

import {
  PEERJS_CLOUD_HOST,
  PEERJS_CLOUD_KEY,
  PEERJS_CLOUD_PATH,
} from "./protocol";

export interface PeerJsRelayOptions {
  roomCode: string;
  role: "host" | "guest";
  host?: string;
  timeoutMs?: number;
}

interface BrokerMessage {
  type: string;
  src?: string;
  dst?: string;
  payload?: unknown;
}

export class PeerJsRelay {
  private socket: WebSocket | undefined;
  private readonly inbox: string[] = [];
  private waiters: Array<(blob: string) => void> = [];
  private opened = false;

  async connect(options: PeerJsRelayOptions): Promise<void> {
    const host = options.host ?? PEERJS_CLOUD_HOST;
    const id = peerId(options.roomCode, options.role);
    const token = randomToken();
    const url =
      `wss://${host}${PEERJS_CLOUD_PATH}?key=${encodeURIComponent(PEERJS_CLOUD_KEY)}` +
      `&id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`;
    const socket = new WebSocket(url);
    this.socket = socket;
    await waitOpen(socket, options.timeoutMs ?? 8000);
    this.opened = true;
    socket.addEventListener("message", (event) => {
      this.onBrokerMessage(String(event.data), options);
    });
    const heartbeat = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "HEARTBEAT" }));
      }
    }, 5000);
    socket.addEventListener("close", () => {
      clearInterval(heartbeat);
      this.opened = false;
    });
  }

  sendBlob(roomCode: string, remoteRole: "host" | "guest", blob: string): void {
    if (this.socket === undefined || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error("PeerJS relay is not connected");
    }
    const message: BrokerMessage = {
      type: "OFFER",
      dst: peerId(roomCode, remoteRole),
      payload: { blob, kind: "long-march-signal" },
    };
    this.socket.send(JSON.stringify(message));
  }

  waitForBlob(timeoutMs = 30000): Promise<string> {
    const existing = this.inbox.shift();
    if (existing !== undefined) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("PeerJS signaling timed out")), timeoutMs);
      this.waiters.push((blob) => {
        clearTimeout(timer);
        resolve(blob);
      });
    });
  }

  close(): void {
    this.socket?.close();
    this.socket = undefined;
    this.opened = false;
  }

  isOpen(): boolean {
    return this.opened;
  }

  private onBrokerMessage(raw: string, options: PeerJsRelayOptions): void {
    let message: BrokerMessage;
    try {
      message = JSON.parse(raw) as BrokerMessage;
    } catch {
      return;
    }
    if (message.type === "OPEN") return;
    if (message.type !== "OFFER" && message.type !== "ANSWER" && message.type !== "CANDIDATE") return;
    const payload = message.payload;
    const blob = extractBlob(payload);
    if (blob === undefined) return;
    const waiter = this.waiters.shift();
    if (waiter !== undefined) waiter(blob);
    else this.inbox.push(blob);
    void options;
  }
}

function extractBlob(payload: unknown): string | undefined {
  if (typeof payload === "string") return payload;
  if (payload !== null && typeof payload === "object" && "blob" in payload) {
    const blob = (payload as { blob: unknown }).blob;
    if (typeof blob === "string") return blob;
  }
  return undefined;
}

function peerId(roomCode: string, role: "host" | "guest"): string {
  return `lm-${roomCode.toLowerCase()}-${role}`;
}

function randomToken(): string {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37 + 11) & 0xff;
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function waitOpen(socket: WebSocket, timeoutMs: number): Promise<void> {
  if (socket.readyState === WebSocket.OPEN) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("PeerJS broker connection timed out")), timeoutMs);
    socket.addEventListener("open", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("PeerJS broker connection failed"));
    });
  });
}
