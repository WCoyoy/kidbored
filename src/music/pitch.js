import { chord } from './chords.js'

/**
 * Resolve a key's scale degree into the chord currently sounding.
 *
 * This is the whole trick. The key -> degree mapping in input/keys.js never
 * changes, so left stays low and right stays high and the spatial relationship
 * a toddler learns survives. Only degree -> pitch moves, which is what keeps
 * mashing consonant over a song that actually modulates.
 *
 * Without this, a fixed C pentatonic over Greensleeves' E chord puts 14 of the
 * 18 reachable keys a semitone or tritone from the harmony.
 */
export function pitchInChord(noteIndex, chordName, { maxOctave = 3 } = {}) {
  const c = chord(chordName)
  const span = c.degrees.length

  // Clamp the INDEX, not the octave. Capping the octave made the mapping fold
  // back on itself — index 14 landed above index 15 — which would have broken
  // the left-low / right-high relationship the whole design rests on.
  const highest = (maxOctave + 1) * span - 1
  const i = Math.min(Math.max(0, Math.round(noteIndex)), highest)

  return c.root + Math.floor(i / span) * 12 + c.degrees[i % span]
}

/** Interval class between two pitches: 0 (unison) through 6 (tritone). */
export function intervalClass(a, b) {
  const gap = ((((a - b) % 12) + 12) % 12)
  return Math.min(gap, 12 - gap)
}

/** True if this pitch sits a semitone or tritone from any sounding chord tone. */
export function clashesWith(midi, chordName) {
  const pc = ((midi % 12) + 12) % 12
  return chord(chordName).tones.some((tone) => {
    const ic = intervalClass(pc, tone)
    return ic === 1 || ic === 6
  })
}

/** Voice a chord's tones at or above its root, for the pad. */
export function voiceChord(chordName) {
  const c = chord(chordName)
  return c.tones.map((tone) => c.root + ((tone - (c.root % 12) + 24) % 12))
}
