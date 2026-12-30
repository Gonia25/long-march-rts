/**
 * Free copy-paste / QR signaling for WebRTC SDP.
 * Compact LM-SIG blobs carry the fields needed to rebuild a DataChannel session.
 * Zero paid servers — players exchange the blob by paste, QR, or optional PeerJS relay.
 */

import {
  ByteReader,
  ByteWriter,
  bytesToBase64Url,
  base64UrlToBytes,
  decodeUtf8,
  encodeUtf8,
} from "./bytes";
import { fnv1a64 } from "../math/hash";

export type SignalRole = "offer" | "answer";

export interface IceCandidateBlob {
  candidate: string;
  sdpMid: string;
  sdpMLineIndex: number;
}

export interface SessionSignal {
  role: SignalRole;
  roomCode: string;
  iceUfrag: string;
  icePwd: string;
  fingerprint: string;
  setup: string;
  sctpPort: number;
  maxMessageSize: number;
  candidates: IceCandidateBlob[];
}

const SIGNAL_PREFIX = "LM1.";
const ROOM_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function generateRoomCode(seedBytes?: Uint8Array): string {
  const bytes = seedBytes ?? randomBytes(5);
  let value = 0n;
  for (const b of bytes) value = (value << 8n) | BigInt(b);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out = ROOM_ALPHABET[Number(value & 31n)] + out;
    value >>= 5n;
  }
  return out;
}

export function roomCodeFromText(text: string): string {
  const hash = fnv1a64(encodeUtf8(text));
  return generateRoomCode(
    Uint8Array.of(
      Number(hash & 0xffn),
      Number((hash >> 8n) & 0xffn),
      Number((hash >> 16n) & 0xffn),
      Number((hash >> 24n) & 0xffn),
      Number((hash >> 32n) & 0xffn),
    ),
  );
}

export function parseSdpToSignal(sdp: string, role: SignalRole, roomCode: string): SessionSignal {
  const iceUfrag = matchSdp(sdp, /a=ice-ufrag:(\S+)/) ?? "";
  const icePwd = matchSdp(sdp, /a=ice-pwd:(\S+)/) ?? "";
  const fingerprint = matchSdp(sdp, /a=fingerprint:(\S+ .+)/) ?? "";
  const setup = matchSdp(sdp, /a=setup:(\S+)/) ?? (role === "offer" ? "actpass" : "active");
  const sctpPort = Number(matchSdp(sdp, /a=sctp-port:(\d+)/) ?? "5000");
  const maxMessageSize = Number(matchSdp(sdp, /a=max-message-size:(\d+)/) ?? "262144");
  const candidates: IceCandidateBlob[] = [];
  const lines = sdp.split(/\r?\n/);
  for (const line of lines) {
    if (!line.startsWith("a=candidate:")) continue;
    candidates.push({
      candidate: line.slice(2),
      sdpMid: "0",
      sdpMLineIndex: 0,
    });
  }
  return {
    role,
    roomCode,
    iceUfrag,
    icePwd,
    fingerprint,
    setup,
    sctpPort,
    maxMessageSize,
    candidates,
  };
}

export function signalToSdp(signal: SessionSignal): string {
  const lines = [
    "v=0",
    "o=- 0 0 IN IP4 127.0.0.1",
    "s=-",
    "t=0 0",
    "a=group:BUNDLE 0",
    "a=msid-semantic: WMS",
    "m=application 9 UDP/DTLS/SCTP webrtc-datachannel",
    "c=IN IP4 0.0.0.0",
    "a=mid:0",
    `a=ice-ufrag:${signal.iceUfrag}`,
    `a=ice-pwd:${signal.icePwd}`,
    `a=fingerprint:${signal.fingerprint}`,
    `a=setup:${signal.setup}`,
    `a=sctp-port:${signal.sctpPort}`,
    `a=max-message-size:${signal.maxMessageSize}`,
  ];
  for (const candidate of signal.candidates) {
    const body = candidate.candidate.startsWith("candidate:")
      ? candidate.candidate
      : `candidate:${candidate.candidate}`;
    lines.push(`a=${body}`);
  }
  lines.push("");
  return lines.join("\r\n");
}

export function encodeSignalBlob(signal: SessionSignal): string {
  const writer = new ByteWriter(128);
  writer.u8(signal.role === "offer" ? 1 : 2);
  writer.utf8(signal.roomCode);
  writer.utf8(signal.iceUfrag);
  writer.utf8(signal.icePwd);
  writer.utf8(signal.fingerprint);
  writer.utf8(signal.setup);
  writer.u16(signal.sctpPort);
  writer.u32(signal.maxMessageSize);
  writer.u8(Math.min(signal.candidates.length, 255));
  for (let i = 0; i < signal.candidates.length && i < 255; i++) {
    const candidate = candidateText(signal.candidates[i]?.candidate ?? "");
    writer.u16(candidate.length);
    writer.bytes(candidate);
  }
  return SIGNAL_PREFIX + bytesToBase64Url(writer.finish());
}

export function decodeSignalBlob(blob: string): SessionSignal {
  const trimmed = blob.trim();
  const payload = trimmed.startsWith(SIGNAL_PREFIX) ? trimmed.slice(SIGNAL_PREFIX.length) : trimmed;
  const reader = new ByteReader(base64UrlToBytes(payload));
  const roleCode = reader.u8();
  const role = roleCode === 2 ? "answer" : "offer";
  const roomCode = reader.utf8();
  const iceUfrag = reader.utf8();
  const icePwd = reader.utf8();
  const fingerprint = reader.utf8();
  const setup = reader.utf8();
  const sctpPort = reader.u16();
  const maxMessageSize = reader.u32();
  const count = reader.u8();
  const candidates = [];
  for (let i = 0; i < count; i++) {
    const length = reader.u16();
    candidates.push({
      candidate: decodeUtf8(reader.bytes(length)),
      sdpMid: "0",
      sdpMLineIndex: 0,
    });
  }
  if (iceUfrag.length === 0 || icePwd.length === 0) {
    throw new Error("signal blob missing ICE credentials");
  }
  return {
    role,
    roomCode,
    iceUfrag,
    icePwd,
    fingerprint,
    setup,
    sctpPort,
    maxMessageSize,
    candidates,
  };
}

export function extractSignalFromPaste(text: string): SessionSignal {
  const trimmed = text.trim();
  if (trimmed.startsWith(SIGNAL_PREFIX) || /^[A-Za-z0-9\-_]+$/.test(trimmed)) {
    return decodeSignalBlob(trimmed);
  }
  const role: SignalRole = trimmed.includes("a=setup:active") ? "answer" : "offer";
  return parseSdpToSignal(trimmed, role, roomCodeFromText(trimmed));
}

function candidateText(text: string): Uint8Array {
  return encodeUtf8(text);
}

function matchSdp(sdp: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(sdp);
  return match?.[1];
}

function randomBytes(count: number): Uint8Array {
  const out = new Uint8Array(count);
  const cryptoObj = globalThis.crypto;
  if (cryptoObj !== undefined && typeof cryptoObj.getRandomValues === "function") {
    cryptoObj.getRandomValues(out);
    return out;
  }
  let x = 0x9e3779b9;
  for (let i = 0; i < count; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    out[i] = x & 0xff;
  }
  return out;
}
