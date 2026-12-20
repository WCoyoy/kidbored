import { CHORDS } from './chords.js'

/**
 * Songs are data, not code, so adding one is a new file under songs/ rather
 * than a change here.
 *
 *   {
 *     id, title, key,
 *     eighth:  seconds per eighth note
 *     meter:   eighths per bar (6 for 6/8)
 *     sections: { A: { pickup?, chords: ['Am', ...], melody: [[midi|null, eighths], ...] } }
 *     form:    ['A', 'A', 'B', 'B']   // play order; song length is one line
 *   }
 *
 * validateSong() exists so a malformed transcription fails a test instead of
 * quietly producing a limping bar in front of a four-year-old.
 */

export function validateSong(song) {
  const problems = []
  const fail = (msg) => problems.push(`${song?.id ?? '(no id)'}: ${msg}`)

  if (!song || typeof song !== 'object') return ['song is not an object']
  for (const field of ['id', 'title']) {
    if (typeof song[field] !== 'string' || !song[field]) fail(`missing ${field}`)
  }
  if (!(song.eighth > 0)) fail('eighth must be a positive number of seconds')
  if (!Number.isInteger(song.meter) || song.meter < 1) fail('meter must be a positive integer')
  if (!song.sections || typeof song.sections !== 'object') fail('no sections')
  if (!Array.isArray(song.form) || song.form.length === 0) fail('no form')

  if (problems.length) return problems

  for (const [name, section] of Object.entries(song.sections)) {
    const where = `section ${name}`

    if (!Array.isArray(section.chords) || section.chords.length === 0) {
      fail(`${where}: no chords`)
      continue
    }
    for (const c of section.chords) {
      if (!CHORDS[c]) fail(`${where}: unknown chord ${JSON.stringify(c)}`)
    }

    if (!Array.isArray(section.melody) || section.melody.length === 0) {
      fail(`${where}: no melody`)
      continue
    }

    let sum = 0
    for (const [index, note] of section.melody.entries()) {
      if (!Array.isArray(note) || note.length !== 2) {
        fail(`${where}: note ${index} is not [midi, eighths]`)
        continue
      }
      const [midi, len] = note
      if (midi !== null && (!Number.isInteger(midi) || midi < 21 || midi > 108)) {
        fail(`${where}: note ${index} has midi ${midi} outside the piano`)
      } else if (midi !== null && Array.isArray(song.scale) && !song.scale.includes(midi % 12)) {
        fail(`${where}: note ${index} (midi ${midi}) is outside the song's scale`)
      }
      if (!Number.isInteger(len) || len < 1) {
        fail(`${where}: note ${index} has a non-positive length`)
      } else {
        sum += len
      }
    }

    const pickup = section.pickup ?? 0
    const expected = pickup + section.chords.length * song.meter
    if (sum !== expected) {
      fail(`${where}: melody is ${sum} eighths but its bars need ${expected} ` +
           `(pickup ${pickup} + ${section.chords.length} bars x ${song.meter})`)
    }
  }

  for (const name of song.form) {
    if (!song.sections[name]) fail(`form names unknown section ${JSON.stringify(name)}`)
  }

  return problems
}

/** Flatten form + sections into absolute positions measured in eighths. */
export function buildTimeline(song) {
  const notes = []
  const spans = []
  let at = 0

  for (const name of song.form) {
    const section = song.sections[name]
    const pickup = section.pickup ?? 0

    let t = at
    for (const [midi, len] of section.melody) {
      if (midi !== null) notes.push({ at: t, midi, len })
      t += len
    }

    // A pickup belongs harmonically to the bar it leads into.
    if (pickup > 0) {
      spans.push({ at, until: at + pickup, chord: section.chords[0], downbeat: false })
    }
    for (let b = 0; b < section.chords.length; b++) {
      const start = at + pickup + b * song.meter
      spans.push({ at: start, until: start + song.meter, chord: section.chords[b], downbeat: true })
    }

    at += pickup + section.chords.length * song.meter
  }

  return { notes, spans, totalEighths: at, seconds: at * song.eighth }
}

export function chordAt(timeline, position) {
  for (const span of timeline.spans) {
    if (position >= span.at && position < span.until) return span.chord
  }
  return timeline.spans[timeline.spans.length - 1]?.chord ?? 'Am'
}
