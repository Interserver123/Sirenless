/** Network-ish failure (retryable) vs. a real rejection like RLS or a trigger (must surface to the user). */
export function isNetworkError(msg: string): boolean {
  return /fetch|network|load failed|timeout|offline|ECONN|ENOTFOUND/i.test(msg)
}
