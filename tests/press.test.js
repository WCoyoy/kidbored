import { suite, test, assert } from './harness.js'
import { PressPlayhead } from '../src/music/press-playhead.js'
import { SongPlayer } from '../src/music/player.js'
import { greensleeves } from '../src/music/songs/greensleeves.js'
import { buildTimeline } from '../src/music/song.js'
import { render, fundamental, cents } from './helpers/audio.js'
import { midiToFreq } from '../src/audio/scales.js'

const TIMELINE = buildTimeline(greensleeves)

function stubEngine() {
  const ctx = new OfflineAudioContext(1, 4410, 44100)
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  dry.connect(ctx.destination)
  wet.connect(ctx.destination)
  return { ctx, destinationPair: [dry, wet] }
}

const player = (over = {}) => new SongPlayer(stubEngine(), greensleeves, { pad: 0, sparkle: 0, ...over })

suite('press playhead — one note per press', () => {
  const make = (over = {}) => new PressPlayhead({ noteCount: 10, maxNotesPerSecond: 5, ...over })

  test('each press yields the next note in order', () => {
    const h = make()
    assert.equal(h.press(0), 0)
    assert.equal(h.press(1), 1)
    assert.equal(h.press(2), 2)
  })

  test('nothing sounds before the first press', () => {
    assert.equal(make().index, 0)
  })

  // Without this, a toddler at ten presses a second tears through two hundred
  // notes in twenty seconds, which is the blur this mechanic exists to avoid.
  test('mashing cannot advance faster than the limit', () => {
    const h = make({ noteCount: 1000, maxNotesPerSecond: 5 })
    let advanced = 0
    for (let t = 0; t < 1; t += 0.01) {
      if (h.press(t) !== null) advanced++
    }
    assert.lte(advanced, 6, `${advanced} notes in one second blew through the cap`)
    assert.gte(advanced, 4, 'the limit is throttling too hard to feel responsive')
  })

  test('a rate-limited press returns null rather than repeating a note', () => {
    const h = make()
    assert.equal(h.press(0), 0)
    assert.equal(h.press(0.05), null, 'a press inside the window advanced anyway')
    assert.equal(h.press(0.3), 1, 'the next legitimate press skipped a note')
  })

  test('presses at a natural pace are never throttled', () => {
    const h = make({ noteCount: 100 })
    for (let i = 0; i < 20; i++) {
      assert.equal(h.press(i * 0.3), i, `press ${i} was dropped`)
    }
  })

  test('stops at the end of the song', () => {
    const h = make({ noteCount: 3 })
    for (let i = 0; i < 3; i++) h.press(i)
    assert.ok(h.finished)
    assert.equal(h.press(10), null, 'it played past the end')
    assert.close(h.progress, 1, 1e-9)
  })

  test('reset starts the song over', () => {
    const h = make()
    h.press(0)
    h.press(1)
    h.reset()
    assert.equal(h.index, 0)
    assert.equal(h.press(0), 0, 'a replay did not begin at the first note')
  })

  test('progress runs 0..1', () => {
    const h = make({ noteCount: 4 })
    const seen = [h.progress]
    for (let i = 0; i < 6; i++) { h.press(i); seen.push(h.progress) }
    for (const v of seen) assert.inRange(v, 0, 1)
  })
})

suite('song player — press mode', () => {
  test('nothing plays until the child presses', () => {
    const p = player()
    p.update(0)
    p.update(5)
    assert.equal(p.noteCursor, 0, 'the song started on its own')
  })

  // The point of the whole redesign: the keys play the song, not notes near it.
  test('presses walk the song\u2019s own melody, in order', () => {
    const p = player()
    const played = []
    for (let i = 0; i < 25; i++) {
      const note = p.press(i * 0.3)
      if (note) played.push(note.midi)
    }
    assert.deepEqual(played, TIMELINE.notes.slice(0, played.length).map((n) => n.midi))
    assert.equal(played.length, 25, 'presses at a natural pace were dropped')
  })

  test('mashing is throttled but still answers every press', () => {
    const p = player({ sparkle: 0.05 })
    let melody = 0
    for (let t = 0; t < 2; t += 0.01) {
      if (p.press(t)) melody++
    }
    assert.lte(melody, 12, 'mashing shredded the tune')
    assert.gt(p.sparkles, 50, 'the extra presses were silently ignored')
    assert.equal(melody + p.sparkles, 200, 'some presses produced nothing at all')
  })

  test('the chord follows the note being played', () => {
    const p = player()
    p.press(0)
    assert.equal(p.chordNow(), greensleeves.sections.A.chords[0])

    for (let i = 1; i < 40; i++) p.press(i * 0.3)
    const expected = TIMELINE.spans.find(
      (s) => p.position >= s.at && p.position < s.until,
    ).chord
    assert.equal(p.chordNow(), expected)
  })

  test('the harmony still breathes while they think', () => {
    const p = player({ pad: 0.045 })
    for (let i = 0; i < 12; i++) p.press(i * 0.3)
    const before = p.padsPlayed

    let t = 12 * 0.3
    for (; t < 30; t += 0.1) p.update(t)
    assert.gt(p.padsPlayed, before, 'the chord went silent when they paused')
    assert.equal(p.noteCursor, 12, 'the melody carried on without them')
  })

  test('playing to the end announces once and then stays quiet', () => {
    const p = player()
    let finishes = 0
    p.onFinish = () => finishes++
    const total = TIMELINE.notes.length
    for (let i = 0; i < total + 40; i++) p.press(i * 0.3)
    assert.ok(p.finished)
    assert.equal(finishes, 1, 'the celebration fired more than once')
    assert.equal(p.noteCursor, total, 'it played past the last note')
  })

  test('reset replays the song from its first note', () => {
    const p = player()
    for (let i = 0; i < 10; i++) p.press(i * 0.3)
    p.reset(0)
    assert.equal(p.noteCursor, 0)
    assert.equal(p.press(0).midi, TIMELINE.notes[0].midi)
  })
})

suite('rendered audio — the child really is playing the tune', () => {
  // Proves it at the waveform, not just the call sequence: the pitches coming
  // out of the speaker are the song's own notes.
  test('three presses sound the first three melody notes', async () => {
    const expected = TIMELINE.notes.slice(0, 3).map((n) => midiToFreq(n.midi))
    const data = await render(2, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0, sparkle: 0 })
      p.press(0)
      p.press(0.5)
      p.press(1.0)
    })

    const heard = [
      fundamental(data, { from: 0.03, length: 0.15 }),
      fundamental(data, { from: 0.53, length: 0.15 }),
      fundamental(data, { from: 1.03, length: 0.15 }),
    ]

    heard.forEach((hz, i) => {
      assert.lt(cents(hz, expected[i]), 45,
        `note ${i}: wanted ${expected[i].toFixed(1)}Hz, heard ${hz.toFixed(1)}Hz`)
    })
  })
})
