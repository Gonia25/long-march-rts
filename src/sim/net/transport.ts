/**
 * Transport-agnostic packet channel used by LockstepSession.
 * Mock channels (tests) and WebRTC DataChannels both implement this surface.
 */

export type PacketHandler = (bytes: Uint8Array) => void;
export type VoidHandler = () => void;

export interface PacketChannel {
  readonly label: string;
  send(bytes: Uint8Array): void;
  onMessage(handler: PacketHandler): void;
  onOpen(handler: VoidHandler): void;
  onClose(handler: VoidHandler): void;
  isOpen(): boolean;
  close(): void;
}

export function toUint8Array(data: ArrayBuffer | ArrayBufferView | Uint8Array): Uint8Array {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}
