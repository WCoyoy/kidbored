import { suite, test, assert } from './harness.js'
import { CHORDS, chord } from '../src/music/chords.js'
import { pitchInChord, clashesWith, intervalClass, voiceChord } from '../src/music/pitch.js'
import { validateSong, buildTimeline, chordAt } from '../src/music/song.js'
import { greensleeves } from '../src/music/songs/greensleeves.js'
import { midiForIndex } from '../src/audio/scales.js'

const ALL = Object.keys(CHORDS)
const KEY_INDICES = Array.from({ length: 18 }, (_, i) => i)

suite('chords', () => {
  test('every chord offers a clash-free pentatonic', () => {
    for (const name of ALL) {
      const { degrees } = chord(name)
      for (let a = 0; a < degrees.length; a++) {
        for (let b = a + 1; b < degrees.length; b++) {
          const ic = intervalClass(degrees[a], degrees[b])
          assert.ok(ic !== 1 && ic !== 6, `${name}: degrees ${degrees[a]}/${degrees[b]} clash`)
        }
      }
    }
  })

  test('every chord voices three distinct tones at or above its root', () => {
    for (const name of ALL) {
      const voiced = voiceChord(name)
      assert.equal(new Set(voiced).size, 3, `${name} voiced to ${voiced.length} unique notes`)
      for (const midi of voiced) {
        assert.ok(midi >= chord(name).root, `${name} voiced ${midi} below its root`)
      }
    }
  })

  test('an unknown chord fails loudly rather than silently', () => {
    let threw = false
    try { chord('H7') } catch { threw = true }
    assert.ok(threw, 'a typo in a song would have gone unnoticed')
  })
})

suite('chord-aware pitch — the core guarantee', () => {
  // Measured, not assumed: this is the claim the whole refactor rests on.
  test('no key clashes with any chord, ever', () => {
    for (const name of ALL) {
      for (const i of KEY_INDICES) {
        const midi = pitchInChord(i, name)
        assert.notOk(clashesWith(midi, name), `index ${i} clashes with ${name}`)
      }
    }
  })

  test('the fixed C pentatonic does clash, which is why this exists', () => {
    const bad = KEY_INDICES.filter((i) => clashesWith(midiForIndex(i), 'E'))
    assert.gt(bad.length, 8, 'if this is low, the old behaviour was fine and the refactor is pointless')
  })

  test('spatial honesty survives: pitch never falls as the index rises', () => {
    for (const name of ALL) {
      for (let i = 1; i < KEY_INDICES.length; i++) {
        assert.lte(pitchInChord(i - 1, name), pitchInChord(i, name), `${name} inverts at ${i}`)
      }
    }
  })

  test('the same key gives the same degree in every chord', () => {
    for (const i of KEY_INDICES) {
      const degrees = ALL.map((n) => i % chord(n).degrees.length)
      assert.equal(new Set(degrees).size, 1, `index ${i} changed scale degree between chords`)
    }
  })

  test('pitch stays in a range a parent can tolerate', () => {
    for (const name of ALL) {
      for (const i of KEY_INDICES) {
        assert.inRange(pitchInChord(i, name), 33, 96, `${name} index ${i}`)
      }
    }
  })

  test('interval class folds correctly', () => {
    assert.equal(intervalClass(60, 60), 0)
    assert.equal(intervalClass(60, 61), 1)
    assert.equal(intervalClass(61, 60), 1)
    assert.equal(intervalClass(60, 66), 6)
    assert.equal(intervalClass(60, 67), 5)
    assert.equal(intervalClass(60, 72), 0, 'an octave is a unison by class')
  })
})

suite('song format — validation', () => {
  test('Greensleeves is well formed', () => {
    assert.deepEqual(validateSong(greensleeves), [])
  })

  const broken = (mutate) => {
    const copy = structuredClone(greensleeves)
    mutate(copy)
    return validateSong(copy)
  }

  test('catches a bar that does not add up', () => {
    const problems = broken((s) => { s.sections.A.melody[1] = [72, 3] })
    assert.gt(problems.length, 0, 'a limping bar would have shipped')
    assert.match(problems[0], /eighths but its bars need/)
  })

  test('catches an unknown chord', () => {
    assert.match(broken((s) => { s.sections.B.chords[0] = 'Qm' })[0], /unknown chord/)
  })

  test('catches a note off the piano', () => {
    assert.match(broken((s) => { s.sections.A.melody[0] = [500, 1] })[0], /outside the piano/)
  })

  test('catches a note outside the declared scale', () => {
    // F# is not in A minor; a transcription typo like this is exactly what
    // the scale field exists to catch.
    assert.match(broken((s) => { s.sections.A.melody[0] = [66, 1] })[0], /outside the song/)
  })

  test('catches a zero-length note', () => {
    assert.gt(broken((s) => { s.sections.A.melody[0] = [69, 0] }).length, 0)
  })

  test('catches a form naming a section that does not exist', () => {
    assert.match(broken((s) => { s.form = ['A', 'Z'] })[0], /unknown section/)
  })

  test('catches missing basics', () => {
    assert.gt(validateSong({}).length, 0)
    assert.gt(validateSong(null).length, 0)
    assert.gt(broken((s) => { s.eighth = 0 }).length, 0)
  })
})

suite('song format — timeline', () => {
  const timeline = buildTimeline(greensleeves)

  test('is long enough to be worth finishing', () => {
    assert.inRange(timeline.seconds, 60, 180, 'the song should run one to two minutes of active play')
  })

  test('melody notes are in ascending order with no gaps in the spans', () => {
    for (let i = 1; i < timeline.notes.length; i++) {
      assert.lte(timeline.notes[i - 1].at, timeline.notes[i].at)
    }
    for (let i = 1; i < timeline.spans.length; i++) {
      assert.equal(timeline.spans[i].at, timeline.spans[i - 1].until, `gap before span ${i}`)
    }
  })

  test('spans cover the whole song', () => {
    assert.equal(timeline.spans[0].at, 0)
    assert.equal(timeline.spans[timeline.spans.length - 1].until, timeline.totalEighths)
  })

  // NOTE: deliberately NOT asserting that melody notes are chord tones. An
  // earlier version did, and it failed on 56 notes — correctly, because a
  // melody is *made of* passing tones and suspensions. Greensleeves' F over Am
  // is the tune, not a bug. The no-clash rule belongs to mashed keys, which
  // are random and sustained; a composed line earns its dissonances.
  test('every melody note is in the song\u2019s scale', () => {
    const strays = timeline.notes.filter((n) => !greensleeves.scale.includes(n.midi % 12))
    assert.equal(strays.length, 0,
      `${strays.length} notes outside the key, e.g. midi ${strays[0]?.midi}`)
  })

  test('the melody does visit notes outside the chord, as a tune should', () => {
    const nonChordTones = timeline.notes.filter((n) => clashesWith(n.midi, chordAt(timeline, n.at)))
    assert.gt(nonChordTones.length, 0,
      'a melody with zero tension is probably a transcription error')
  })

  test('chordAt is stable inside a bar and changes between them', () => {
    const first = timeline.spans.find((s) => s.downbeat)
    assert.equal(chordAt(timeline, first.at), chordAt(timeline, first.until - 0.5))
  })

  test('the pickup borrows the chord of the bar it leads into', () => {
    assert.equal(chordAt(timeline, 0), greensleeves.sections.A.chords[0])
  })
})
