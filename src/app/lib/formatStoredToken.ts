/** Display form of a stored token: underscores become spaces, letters stay. */
export function formatStoredToken(token: string): string {
  return token.replaceAll("_", " ");
}
