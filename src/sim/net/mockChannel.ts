/**
 * In-memory PacketChannel pair for deterministic lockstep tests.
 * Optional delivery delay (in pump cycles) exercises the 2-tick command buffer.
 */

import type { PacketChannel, PacketHandler, VoidHandler } from "./transport";

interface QueuedPacket {
  deliverAt: number;
  bytes: Uint8Array;
}

export interface MockChannelOptions {
  /** Pump cycles to wait before a packet is delivered. 0 = immediate. */
  delayPumps?: number;
  label?: string;
}

class MockEndpoint implements PacketChannel {
  readonly label: string;
  private open = true;
  private messageHandler: PacketHandler | undefined;
  private closeHandler: VoidHandler | undefined;
  private peer: MockEndpoint | undefined;
  private readonly delayPumps: number;
  private pumpIndex = 0;
  private readonly inbox: QueuedPacket[] = [];

  constructor(label: string, delayPumps: number) {
    this.label = label;
    this.delayPumps = delayPumps;
  }

  attach(peer: MockEndpoint): void {
    this.peer = peer;
  }

  send(bytes: Uint8Array): void {
    if (!this.open || this.peer === undefined || !this.peer.open) return;
    const copy = bytes.slice();
    if (this.delayPumps <= 0) {
      this.peer.deliver(copy);
      return;
    }
    this.peer.inbox.push({ deliverAt: this.peer.pumpIndex + this.delayPumps, bytes: copy });
  }

  onMessage(handler: PacketHandler): void {
    this.messageHandler = handler;
  }

  onOpen(handler: VoidHandler): void {
    if (this.open) handler();
  }

  onClose(handler: VoidHandler): void {
    this.closeHandler = handler;
  }

  isOpen(): boolean {
    return this.open;
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.closeHandler?.();
    if (this.peer !== undefined && this.peer.open) {
      this.peer.open = false;
      this.peer.closeHandler?.();
    }
  }

  pump(): void {
    this.pumpIndex += 1;
    while (this.inbox.length > 0) {
      const next = this.inbox[0];
      if (next === undefined || next.deliverAt > this.pumpIndex) break;
      this.inbox.shift();
      this.deliver(next.bytes);
    }
  }

  private deliver(bytes: Uint8Array): void {
    this.messageHandler?.(bytes);
  }
}

export interface MockChannelPair {
  a: PacketChannel;
  b: PacketChannel;
  pump: () => void;
  close: () => void;
}

export function createMockChannelPair(options: MockChannelOptions = {}): MockChannelPair {
  const delay = options.delayPumps ?? 0;
  const a = new MockEndpoint(options.label ?? "mock-a", delay);
  const b = new MockEndpoint(options.label ?? "mock-b", delay);
  a.attach(b);
  b.attach(a);
  return {
    a,
    b,
    pump: () => {
      a.pump();
      b.pump();
    },
    close: () => {
      a.close();
    },
  };
}
