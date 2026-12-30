/**
 * WebRTC P2P DataChannel transport for PC <-> iPad lockstep.
 * Signaling is copy-paste / QR SDP (see signaling.ts) or the optional PeerJS relay.
 * Requires a browser WebRTC runtime; Node tests use createMockChannelPair.
 */

import {
  DEFAULT_STUN_URLS,
  LOCKSTEP_DATACHANNEL_LABEL,
} from "./protocol";
import {
  encodeSignalBlob,
  generateRoomCode,
  parseSdpToSignal,
  signalToSdp,
  type SessionSignal,
} from "./signaling";
import { toUint8Array, type PacketChannel, type PacketHandler, type VoidHandler } from "./transport";

export interface WebRTCTransportOptions {
  stunUrls?: readonly string[];
  roomCode?: string;
  iceGatherTimeoutMs?: number;
}

export interface HostedTransport {
  transport: WebRTCTransport;
  signal: SessionSignal;
  signalBlob: string;
  roomCode: string;
}

type RtcPeer = RTCPeerConnection;
type RtcChannel = RTCDataChannel;

function requireRtc(): typeof RTCPeerConnection {
  const ctor = globalThis.RTCPeerConnection;
  if (typeof ctor !== "function") {
    throw new Error("WebRTC is not available in this runtime");
  }
  return ctor;
}

export class WebRTCTransport implements PacketChannel {
  readonly label = LOCKSTEP_DATACHANNEL_LABEL;
  private pc: RtcPeer;
  private channel: RtcChannel | undefined;
  private messageHandler: PacketHandler | undefined;
  private openHandler: VoidHandler | undefined;
  private closeHandler: VoidHandler | undefined;
  private opened = false;
  private readonly pending: Uint8Array[] = [];

  constructor(pc: RtcPeer, channel?: RtcChannel) {
    this.pc = pc;
    if (channel !== undefined) this.attachChannel(channel);
    this.pc.addEventListener("datachannel", (event) => {
      this.attachChannel(event.channel);
    });
    this.pc.addEventListener("connectionstatechange", () => {
      const state = this.pc.connectionState;
      if (state === "failed" || state === "disconnected" || state === "closed") {
        this.opened = false;
        this.closeHandler?.();
      }
    });
  }

  static isSupported(): boolean {
    return typeof globalThis.RTCPeerConnection === "function";
  }

  static async host(options: WebRTCTransportOptions = {}): Promise<HostedTransport> {
    const Peer = requireRtc();
    const roomCode = options.roomCode ?? generateRoomCode();
    const pc = new Peer({ iceServers: stunServers(options.stunUrls) });
    const channel = pc.createDataChannel(LOCKSTEP_DATACHANNEL_LABEL, { ordered: true });
    const transport = new WebRTCTransport(pc, channel);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIce(pc, options.iceGatherTimeoutMs ?? 2500);
    const sdp = pc.localDescription?.sdp ?? offer.sdp ?? "";
    const signal = parseSdpToSignal(sdp, "offer", roomCode);
    return { transport, signal, signalBlob: encodeSignalBlob(signal), roomCode };
  }

  static async join(remote: SessionSignal, options: WebRTCTransportOptions = {}): Promise<HostedTransport> {
    const Peer = requireRtc();
    const pc = new Peer({ iceServers: stunServers(options.stunUrls) });
    const transport = new WebRTCTransport(pc);
    await pc.setRemoteDescription({ type: "offer", sdp: signalToSdp(remote) });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIce(pc, options.iceGatherTimeoutMs ?? 2500);
    const sdp = pc.localDescription?.sdp ?? answer.sdp ?? "";
    const signal = parseSdpToSignal(sdp, "answer", remote.roomCode);
    return {
      transport,
      signal,
      signalBlob: encodeSignalBlob(signal),
      roomCode: remote.roomCode,
    };
  }

  static async acceptAnswer(transport: WebRTCTransport, answer: SessionSignal): Promise<void> {
    await transport.pc.setRemoteDescription({ type: "answer", sdp: signalToSdp(answer) });
  }

  send(bytes: Uint8Array): void {
    if (this.channel !== undefined && this.channel.readyState === "open") {
      this.channel.send(copyForRtc(bytes));
      return;
    }
    this.pending.push(bytes.slice());
  }

  onMessage(handler: PacketHandler): void {
    this.messageHandler = handler;
  }

  onOpen(handler: VoidHandler): void {
    this.openHandler = handler;
    if (this.opened) handler();
  }

  onClose(handler: VoidHandler): void {
    this.closeHandler = handler;
  }

  isOpen(): boolean {
    return this.opened && this.channel?.readyState === "open";
  }

  close(): void {
    this.channel?.close();
    this.pc.close();
    this.opened = false;
    this.closeHandler?.();
  }

  peerConnection(): RtcPeer {
    return this.pc;
  }

  private attachChannel(channel: RtcChannel): void {
    this.channel = channel;
    channel.binaryType = "arraybuffer";
    channel.addEventListener("open", () => {
      this.opened = true;
      while (this.pending.length > 0) {
        const next = this.pending.shift();
        if (next !== undefined) channel.send(copyForRtc(next));
      }
      this.openHandler?.();
    });
    channel.addEventListener("close", () => {
      this.opened = false;
      this.closeHandler?.();
    });
    channel.addEventListener("message", (event) => {
      const data = event.data as ArrayBuffer | ArrayBufferView | string;
      if (typeof data === "string") {
        this.messageHandler?.(new TextEncoder().encode(data));
        return;
      }
      this.messageHandler?.(toUint8Array(data));
    });
  }
}

function copyForRtc(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function stunServers(urls: readonly string[] | undefined): RTCIceServer[] {
  const list = urls ?? DEFAULT_STUN_URLS;
  return list.map((url) => ({ urls: url }));
}

function waitForIce(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pc.removeEventListener("icegatheringstatechange", onChange);
      resolve();
    }, timeoutMs);
    const onChange = (): void => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", onChange);
        resolve();
      }
    };
    pc.addEventListener("icegatheringstatechange", onChange);
  });
}
