/**
 * C major pentatonic. The point of a pentatonic is that no two notes in it
 * clash, so a kid hammering twelve keys at once still produces a chord that
 * sounds deliberate. This is the single highest-leverage decision in the app.
 */
const DEGREES = [0, 2, 4, 7, 9] // C D E G A
const ROOT_MIDI = 48 // C3

export function midiForIndex(index) {
  const i = Math.max(0, index)
  const octave = Math.floor(i / DEGREES.length)
  const degree = i % DEGREES.length
  return ROOT_MIDI + octave * 12 + DEGREES[degree]
}

export function freqForIndex(index) {
  return midiToFreq(midiForIndex(index))
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/** Ascending run used for celebrations. */
export function arpeggio(from, count) {
  return Array.from({ length: count }, (_, i) => freqForIndex(from + i))
}
