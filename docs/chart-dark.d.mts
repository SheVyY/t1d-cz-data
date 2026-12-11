export function darkenSpec<T>(node: T): T;
export function labelHalo<T extends { mark?: unknown; encoding?: Record<string, unknown> }>(
  layer: T
): T | null;
