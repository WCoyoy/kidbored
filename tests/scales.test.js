import { suite, test, assert } from './harness.js'
import { midiForIndex, freqForIndex, midiToFreq, arpeggio } from '../src/audio/scales.js'

suite('scales — pentatonic guarantees', () => {
  // The product claim is "a kid mashing twelve keys still sounds deliberate".
  // That is only true if the scale contains no harsh intervals, so assert it
  // rather than trusting the comment in scales.js.
  test('no two scale degrees form a semitone or a tritone', () => {
    const pitches = Array.from({ length: 20 }, (_, i) => midiForIndex(i))
    for (let a = 0; a < pitches.length; a++) {
      for (let b = a + 1; b < pitches.length; b++) {
        const interval = (pitches[b] - pitches[a]) % 12
        assert.notOk(
          interval === 1 || interval === 6 || interval === 11,
          `indices ${a}/${b} (midi ${pitches[a]}/${pitches[b]}) clash at ${interval} semitones`,
        )
      }
    }
  })

  test('is strictly ascending', () => {
    for (let i = 1; i < 30; i++) {
      assert.gt(midiForIndex(i), midiForIndex(i - 1), `index ${i} did not rise`)
    }
  })

  test('five degrees make exactly one octave', () => {
    for (let i = 0; i < 15; i++) {
      assert.equal(midiForIndex(i + 5), midiForIndex(i) + 12, `octave broken at ${i}`)
    }
  })

  test('starts on C3 and only uses C D E G A', () => {
    assert.equal(midiForIndex(0), 48)
    const allowed = new Set([0, 2, 4, 7, 9])
    for (let i = 0; i < 25; i++) {
      assert.ok(allowed.has(midiForIndex(i) % 12), `index ${i} left the pentatonic`)
    }
  })

  test('negative indices are clamped, not reflected below the floor', () => {
    assert.equal(midiForIndex(-5), midiForIndex(0))
  })
})

suite('scales — frequency maths', () => {
  test('A4 is 440Hz', () => {
    assert.close(midiToFreq(69), 440, 1e-9)
  })

  test('an octave doubles the frequency', () => {
    assert.close(midiToFreq(69 + 12), 880, 1e-9)
    assert.close(midiToFreq(69 - 12), 220, 1e-9)
  })

  test('C3 lands near 130.81Hz', () => {
    assert.close(freqForIndex(0), 130.8128, 1e-3)
  })

  test('the full keyboard range stays musically usable', () => {
    // keys.js can emit note indices up to 17; anything above ~2kHz is shrill
    // enough to make a parent close the tab.
    assert.inRange(freqForIndex(0), 100, 200)
    assert.inRange(freqForIndex(17), 500, 2000)
  })
})

suite('scales — arpeggio', () => {
  test('returns the requested length, ascending', () => {
    const run = arpeggio(6, 7)
    assert.equal(run.length, 7)
    for (let i = 1; i < run.length; i++) assert.gt(run[i], run[i - 1])
  })

  test('starts at the requested index', () => {
    assert.close(arpeggio(8, 3)[0], freqForIndex(8), 1e-9)
  })

  test('a zero-length run is empty, not a crash', () => {
    assert.deepEqual(arpeggio(0, 0), [])
  })
})
