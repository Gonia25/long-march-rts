/** Shared numeric order IDs used by the economy and stable slot allocator. */
export const enum OrderKind {
  None = 0,
  Move = 1,
  /** Economy orders start after Wave 1B combat/pathing order ids (0–6). */
  Gather = 10,
  Build = 11,
  Dropoff = 12,
  Populate = 13,
  SeekLast = 14,
}
