/**
 * Chords a song may name, as both a mashing scale and a set of sounding tones.
 *
 * `degrees` is the pentatonic a mashed key resolves into — five notes that sit
 * inside the chord with no semitone or tritone between any pair, so a kid
 * hammering the keyboard over this chord cannot produce a clash.
 *
 * `tones` are the pitch classes the pad actually plays, used both for voicing
 * and for the clash check in pitch.js.
 */
export const CHORDS = {
  Am: { root: 45, degrees: [0, 3, 5, 7, 10], tones: [9, 0, 4] },
  C:  { root: 48, degrees: [0, 2, 4, 7, 9],  tones: [0, 4, 7] },
  G:  { root: 43, degrees: [0, 2, 4, 7, 9],  tones: [7, 11, 2] },
  E:  { root: 40, degrees: [0, 2, 4, 7, 9],  tones: [4, 8, 11] },
  F:  { root: 41, degrees: [0, 2, 4, 7, 9],  tones: [5, 9, 0] },
  Dm: { root: 38, degrees: [0, 3, 5, 7, 10], tones: [2, 5, 9] },
}

export function chord(name) {
  const c = CHORDS[name]
  if (!c) throw new Error(`Unknown chord: ${name}`)
  return c
}
