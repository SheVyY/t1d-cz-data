// Per-patient flags live in typed arrays indexed by the dense patient id. The arrays grow in
// fixed steps of about a million slots so 50M-row streams copy memory a few times, not per row.

/** Growth step shared by the NDR streams (2^20 slots). */
export const GROW_STEP = 1 << 20;

/** Returns a copy of `arr`, grown in whole steps so that index `pid` fits. */
export function grownU8(arr: Uint8Array, pid: number, step = GROW_STEP): Uint8Array {
  const next = new Uint8Array(Math.ceil((pid + 1) / step) * step);
  next.set(arr);
  return next;
}

/** Same as `grownU8` for 16-bit slots (birth years, first seen years). */
export function grownU16(arr: Uint16Array, pid: number, step = GROW_STEP): Uint16Array {
  const next = new Uint16Array(Math.ceil((pid + 1) / step) * step);
  next.set(arr);
  return next;
}

/** Same as `grownU8` for 32-bit slots (one bit per calendar year). */
export function grownU32(arr: Uint32Array, pid: number, step = GROW_STEP): Uint32Array {
  const next = new Uint32Array(Math.ceil((pid + 1) / step) * step);
  next.set(arr);
  return next;
}
