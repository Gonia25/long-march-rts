/**
 * Extract numeric gameplay tokens from `/data/*.json` text fields and the GDD.
 * Simulation code never invents combat or control numbers.
 */

import { fxFromJsonNumber, type Fixed } from "../math/fixed";

export function parseFirstNumber(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  if (match === null || match[1] === undefined) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

export function parseAllNumbers(text: string, pattern: RegExp): number[] {
  const out: number[] = [];
  const global = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
  let match = global.exec(text);
  while (match !== null) {
    if (match[1] !== undefined) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) out.push(value);
    }
    match = global.exec(text);
  }
  return out;
}

export function requireNumber(value: number | undefined, label: string): number {
  if (value === undefined) {
    throw new Error(`Missing gameplay number: ${label}`);
  }
  return value;
}

export function requireFx(value: number | undefined, label: string): Fixed {
  return fxFromJsonNumber(requireNumber(value, label));
}

export function parseFootprint(footprint: string): { w: number; h: number } {
  const match = /^(\d+)x(\d+)$/.exec(footprint);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Invalid footprint '${footprint}'`);
  }
  return { w: Number(match[1]), h: Number(match[2]) };
}

export function readRecordNumber(rec: Record<string, unknown>, key: string, label: string): number {
  const value = rec[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Missing gameplay number: ${label}.${key}`);
  }
  return value;
}

export function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected object for ${label}`);
  }
  return value as Record<string, unknown>;
}

/** Parse `+50%` / `-20%` / `1.50x` style tokens. */
export function parsePercent(text: string, pattern: RegExp): number | undefined {
  return parseFirstNumber(text, pattern);
}

export function parseDetectionTiles(text: string): number | undefined {
  return (
    parseFirstNumber(text, /(\d+(?:\.\d+)?)\s*-?\s*tile[s]?\s+[Ss]tealth\s+[Dd]etection/) ??
    parseFirstNumber(text, /(\d+(?:\.\d+)?)t\s+stealth\s+detect/) ??
    parseFirstNumber(text, /(\d+(?:\.\d+)?)t\s+detection/) ??
    parseFirstNumber(text, /(\d+(?:\.\d+)?)\s*-?\s*tile\s+Stealth Detection/) ??
    parseFirstNumber(text, /(\d+(?:\.\d+)?)t\s+stealth detector/)
  );
}
