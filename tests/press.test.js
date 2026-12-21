import { suite, test, assert } from './harness.js'
import { PressPlayhead } from '../src/music/press-playhead.js'
import { SongPlayer } from '../src/music/player.js'
import { greensleeves } from '../src/music/songs/greensleeves.js'
import { buildTimeline } from '../src/music/song.js'
import { render, fundamental, cents, rms, energyAt } from './helpers/audio.js'
import { chordTonesBelow } from '../src/music/pitch.js'
import { CHORDS, chord } from '../src/music/chords.js'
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

const player = (over = {}) => new SongPlayer(stubEngine(), greensleeves, { organ: 0, ...over })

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

  test('mashing is throttled, and the spare presses become harmony', () => {
    const p = player()
    let melody = 0
    for (let t = 0; t < 2; t += 0.01) {
      if (p.press(t)) melody++
    }
    assert.lte(melody, 12, 'mashing shredded the tune')
    assert.gt(p.chordTones, 20, 'the extra presses were thrown away instead of harmonising')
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

  test('the harmony still sounds while they think', () => {
    const p = player({ organ: 1 })
    for (let i = 0; i < 12; i++) p.press(i * 0.3)

    let t = 12 * 0.3
    for (; t < 30; t += 0.1) p.update(t)
    // Thirty seconds of nothing: the organ has receded to its floor but is
    // still there. Silence would read to a toddler as having broken it.
    assert.gt(p.organ.drawn, 0, 'the harmony went silent when they paused')
    assert.close(p.swell, p.swellFloor, 0.02, 'the swell did not settle on its floor')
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
      const p = new SongPlayer(e, greensleeves, { organ: 0 })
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

suite('chord tones below a melody note', () => {
  test('returns the requested number, all below the top note', () => {
    const tones = chordTonesBelow(72, 'Am', 3)
    assert.equal(tones.length, 3)
    for (const midi of tones) assert.lt(midi, 72, 'a filler voice landed on top of the melody')
  })

  test('descends, without repeating a pitch', () => {
    const tones = chordTonesBelow(79, 'C', 4)
    for (let i = 1; i < tones.length; i++) assert.lt(tones[i], tones[i - 1])
    assert.equal(new Set(tones).size, tones.length)
  })

  test('only ever picks notes from the chord', () => {
    for (const name of Object.keys(CHORDS)) {
      for (const midi of chordTonesBelow(76, name, 4)) {
        assert.ok(chord(name).tones.includes(((midi % 12) + 12) % 12),
          `${name}: ${midi} is not a chord tone`)
      }
    }
  })

  test('stops at the floor rather than descending forever', () => {
    assert.lte(chordTonesBelow(36, 'Am', 10).length, 10)
    for (const midi of chordTonesBelow(36, 'Am', 10)) assert.gte(midi, 33)
  })
})

suite('a poke is a note, a slap is a chord', () => {
  // A toddler hits with a palm, so the keys arrive within a few milliseconds
  // of each other. That gesture should be rewarded, not throttled.
  const slap = (p, at, keys) => {
    for (let i = 0; i < keys; i++) p.press(at + i * 0.004)
  }

  test('a single poke plays one note and no harmony', () => {
    const p = player()
    p.press(0)
    assert.equal(p.noteCursor, 1)
    assert.equal(p.chordTones, 0, 'a single key produced a chord')
  })

  test('a slap plays one melody note thickened into a chord', () => {
    const p = player()
    slap(p, 0, 5)
    assert.equal(p.noteCursor, 1, 'a slap skipped ahead through the tune')
    assert.equal(p.chordTones, 4, 'the slap did not thicken into a chord')
  })

  test('a two-key press still gives something richer than one', () => {
    // Cheap keyboards have poor rollover, so 2 keys has to already feel good.
    const p = player()
    slap(p, 0, 2)
    assert.equal(p.noteCursor, 1)
    assert.equal(p.chordTones, 1)
  })

  test('thickening is capped so a long mash cannot pile up voices', () => {
    const p = player({ maxChordVoices: 4 })
    slap(p, 0, 40)
    assert.equal(p.chordTones, 4, 'twenty voices would turn into mud')
  })

  test('the next gesture starts a fresh chord on the next note', () => {
    const p = player()
    slap(p, 0, 3)
    slap(p, 0.3, 3)
    assert.equal(p.noteCursor, 2, 'the second slap did not advance the tune')
    assert.equal(p.chordTones, 4)
  })

  test('separate pokes never accumulate harmony', () => {
    const p = player()
    for (let i = 0; i < 12; i++) p.press(i * 0.3)
    assert.equal(p.noteCursor, 12)
    assert.equal(p.chordTones, 0, 'deliberate single presses grew a chord anyway')
  })

  test('the keyboard keeps answering after the song is over', () => {
    const p = player()
    const total = TIMELINE.notes.length
    for (let i = 0; i < total; i++) p.press(i * 0.3)
    assert.ok(p.finished)

    const before = p.chordTones
    for (let i = 0; i < 6; i++) p.press(100 + i * 0.3)
    assert.gt(p.chordTones, before, 'the keys went dead once the tune ended')
  })
})

suite('rendered audio — a slap really is bigger than a poke', () => {
  test('five keys together render more sound than one', async () => {
    const poke = await render(1.2, (e) => {
      const p = new SongPlayer(e, greensleeves, { organ: 0 })
      p.press(0)
    })
    const palm = await render(1.2, (e) => {
      const p = new SongPlayer(e, greensleeves, { organ: 0 })
      for (let i = 0; i < 5; i++) p.press(i * 0.004)
    })
    assert.gt(rms(palm), rms(poke) * 1.3,
      `slap ${rms(palm).toFixed(4)} was not meaningfully bigger than poke ${rms(poke).toFixed(4)}`)
  })

  // Measured in the mix, not inferred from the helper: with four voices
  // sounding, a pitch tracker cannot tell us this, but Goertzel can.
  test('the melody is still clearly present inside a slap', async () => {
    const data = await render(1.2, (e) => {
      const p = new SongPlayer(e, greensleeves, { organ: 0 })
      for (let i = 0; i < 4; i++) p.press(i * 0.004)
    })

    const top = TIMELINE.notes[0].midi
    const melody = energyAt(data, midiToFreq(top))
    const offNote = energyAt(data, midiToFreq(top + 1))

    assert.gt(rms(data), 0.004, 'the slap was inaudible')
    assert.gt(melody, offNote * 3,
      `melody buried: ${melody.toFixed(5)} vs off-note ${offNote.toFixed(5)}`)
  })

  test('every harmony voice is audible in the mix too', async () => {
    const data = await render(1.2, (e) => {
      const p = new SongPlayer(e, greensleeves, { organ: 0 })
      for (let i = 0; i < 3; i++) p.press(i * 0.004)
    })
    for (const midi of chordTonesBelow(TIMELINE.notes[0].midi, 'Am', 2)) {
      assert.gt(energyAt(data, midiToFreq(midi)), energyAt(data, midiToFreq(midi + 1)) * 2,
        `harmony note ${midi} is not actually sounding`)
    }
  })
})
