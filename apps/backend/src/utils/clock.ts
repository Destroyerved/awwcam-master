let lastIssuedTimestamp = 0;

/**
 * Returns a monotonically non-decreasing epoch millisecond timestamp so consecutive
 * mutations within the same millisecond still produce strictly increasing sync cursors.
 */
export function nowMs(): number {
  const real = Date.now();
  lastIssuedTimestamp = real > lastIssuedTimestamp ? real : lastIssuedTimestamp + 1;
  return lastIssuedTimestamp;
}

export function resetMonotonicClock(): void {
  lastIssuedTimestamp = 0;
}
