/** Stops a Reaction count at its cap. */
export function capReactionsRemaining(value: number, cap: number): number {
  return Math.min(value, cap);
}

/**
 * Gives back one spent Reaction and stops at the cap.
 * Remaining is already at least zero, so adding one cannot fall below zero.
 */
export function refundOneReaction(remaining: number, cap: number): number {
  return capReactionsRemaining(remaining + 1, cap);
}
