/** Gives back one spent Reaction without passing the cap or dropping below zero. */
export function refundOneReaction(remaining: number, cap: number): number {
  const next = remaining + 1;
  if (next > cap) return cap;
  if (next < 0) return 0;
  return next;
}
