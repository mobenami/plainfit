// Sync rules (auth spec AC18, AC19). Pure: times come in as ISO strings.

/**
 * AC18: per record, the later change wins. A local change wins over a remote
 * one only if it is strictly later; on a tie the remote (already shared) wins,
 * so every device settles on the same value.
 */
export function localWins(localModifiedAt: string, remoteModifiedAt: string): boolean {
  return new Date(localModifiedAt).getTime() > new Date(remoteModifiedAt).getTime()
}

/**
 * AC19: with more than one workout in progress, all but the one started last
 * are ended. Ties on start time keep the greatest id, so every device picks the
 * same one. Returns the ids to end.
 */
export function sessionsToEnd(active: readonly { id: string; startedAt: string }[]): string[] {
  if (active.length < 2) return []
  const keep = active.toSorted(
    (a, b) =>
      new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime() || b.id.localeCompare(a.id),
  )[0]
  return active.filter((s) => s.id !== keep?.id).map((s) => s.id)
}
