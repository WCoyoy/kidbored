export const MAX_MINUTES = 120

/**
 * Parse a parent-typed session length into whole minutes.
 *
 * Returns null for anything unusable, so the caller can keep the last good
 * value rather than starting a session with a nonsense timer. Over-long values
 * are clamped instead of rejected: someone typing 500 wants "a long time", not
 * an error message.
 */
export function parseMinutes(raw, max = MAX_MINUTES) {
  if (raw === null || raw === undefined) return null

  const text = String(raw).trim()
  if (text === '') return null

  // Deliberately strict: Number() would happily accept '1e3', '0x10', ' 12 '
  // and 'Infinity', none of which a parent meant to type.
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null

  const minutes = Math.round(Number(text))
  if (!Number.isFinite(minutes) || minutes < 1) return null

  return Math.min(minutes, max)
}
