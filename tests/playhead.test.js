import { suite, test, assert } from './harness.js'
import { Playhead } from '../src/music/playhead.js'
import { pitchInChord } from '../src/music/pitch.js'
import { SongPlayer } from '../src/music/player.js'
import { greensleeves } from '../src/music/songs/greensleeves.js'

// eighth = 1s keeps the arithmetic obvious: one second of engaged time is one
// eighth of song.
const make = (over = {}) => new Playhead({ totalEighths: 100, eighth: 1, grace: 2.5, ...over })
const pitchFor = (i) => pitchInChord(i, 'Am')

suite('playhead — the engagement gate', () => {
  test('does not move before anyone presses anything', () => {
    const h = make()
    assert.equal(h.positionAt(0), 0)
    assert.equal(h.positionAt(10), 0, 'the song played itself')
  })

  test('advances in real time while engaged', () => {
    const h = make()
    h.press(0)
    assert.close(h.positionAt(1), 1, 1e-9)
    assert.close(h.positionAt(2), 2, 1e-9)
  })

  test('holds once the grace window lapses', () => {
    const h = make()
    h.press(0)
    assert.close(h.positionAt(10), 2.5, 1e-9, 'it kept playing after they stopped')
    assert.close(h.positionAt(60), 2.5, 1e-9, 'it drifted while idle')
  })

  // The subtle one: coming back after a long absence must not fast-forward
  // through the gap. Crucially the clock is NOT ticked during the gap - the
  // pause screen stops the update loop, and an earlier version of this test
  // ticked through the absence, which quietly hid the bug it was written for.
  test('a long absence does not skip part of the song', () => {
    const h = make()
    h.press(0)
    h.positionAt(1)
    assert.close(h.advanced, 1, 1e-9)

    // 100 seconds pass with the ticker stopped, then they come back.
    h.press(101)
    assert.close(h.positionAt(102), 2, 1e-9, 'returning fast-forwarded through the gap')
  })

  test('a stopped ticker does not bank time even while engaged', () => {
    const h = make()
    h.press(0)
    h.positionAt(0.5)
    // Ticker stalls past the grace window, then resumes without a new press.
    assert.close(h.positionAt(80), 2.5, 1e-9, 'a stalled loop replayed its backlog')
  })

  test('resuming inside the grace window is seamless', () => {
    const h = make()
    h.press(0)
    h.positionAt(1)
    h.press(1)
    assert.close(h.positionAt(2), 2, 1e-9, 'a continuous press lost time')
  })

  test('repeated presses do not make it run faster', () => {
    const h = make()
    for (let i = 0; i < 200; i++) h.press(0.001 * i)
    assert.close(h.positionAt(1), 1, 0.01, 'mashing accelerated the song')
  })

  test('reports engagement honestly', () => {
    const h = make()
    assert.notOk(h.isEngaged(0))
    h.press(10)
    assert.ok(h.isEngaged(12))
    assert.notOk(h.isEngaged(13))
  })

  // The clamp is defensive: keys.js only reaches index 17, so it never fires
  // in production. Exercise it directly or it is untested code.
  test('clamps indices beyond the keyboard without folding back', () => {
    const top = pitchFor(19)
    assert.equal(pitchFor(25), top, 'an out-of-range index should pin to the top note')
    assert.equal(pitchFor(400), top)
    for (let i = 1; i <= 40; i++) {
      assert.lte(pitchFor(i - 1), pitchFor(i), `folded back at index ${i}`)
    }
  })

  test('a tighter octave ceiling still never inverts', () => {
    for (const maxOctave of [0, 1, 2, 3]) {
      for (let i = 1; i <= 30; i++) {
        assert.lte(
          pitchInChord(i - 1, 'Am', { maxOctave }),
          pitchInChord(i, 'Am', { maxOctave }),
          `maxOctave ${maxOctave} inverted at index ${i}`,
        )
      }
    }
  })

  test('stops at the end instead of running past it', () => {
    const h = make({ totalEighths: 5 })
    for (let t = 0; t < 40; t++) h.press(t)
    assert.equal(h.positionAt(40), 5)
    assert.ok(h.finished)
    assert.close(h.progress, 1, 1e-9)
  })

  test('reset rewinds everything', () => {
    const h = make()
    h.press(0)
    h.positionAt(2)
    h.reset(50)
    assert.equal(h.advanced, 0)
    assert.notOk(h.isEngaged(50))
    assert.equal(h.positionAt(60), 0, 'it resumed on its own after a reset')
  })

  test('progress is 0..1 throughout', () => {
    const h = make({ totalEighths: 10 })
    for (let t = 0; t <= 30; t++) {
      h.press(t)
      assert.inRange(h.progress, 0, 1, `at t=${t}`)
      h.positionAt(t + 0.5)
    }
  })
})

suite('song player — time mode', () => {
  // A stub standing in for AudioEngine: SongPlayer only needs a context and a
  // destination pair, and we care about scheduling, not sound, here.
  function stubEngine() {
    const ctx = new OfflineAudioContext(1, 4410, 44100)
    const dry = ctx.createGain()
    const wet = ctx.createGain()
    dry.connect(ctx.destination)
    wet.connect(ctx.destination)
    return { ctx, destinationPair: [dry, wet] }
  }

  test('emits nothing until a key is pressed', () => {
    const p = new SongPlayer(stubEngine(), greensleeves, { mode: 'time' })
    p.update(0)
    p.update(5)
    assert.equal(p.noteCursor, 0, 'the song started without the child')
  })

  test('emits melody notes once engaged', () => {
    const p = new SongPlayer(stubEngine(), greensleeves, { mode: 'time' })
    p.press(0)
    p.update(0)
    p.update(1)
    assert.gt(p.noteCursor, 0, 'no melody came out')
  })

  test('never emits the same note twice', () => {
    const p = new SongPlayer(stubEngine(), greensleeves, { mode: 'time' })
    p.press(0)
    for (let t = 0; t <= 2; t += 0.05) p.update(t)
    p.update(2)
    const after = p.noteCursor
    assert.gt(after, 0, 'nothing played, so this proves nothing')
    p.update(2)
    p.update(2)
    assert.equal(p.noteCursor, after, 'an update replayed notes already heard')
  })

  test('the harmony keeps sounding while the melody waits', () => {
    const p = new SongPlayer(stubEngine(), greensleeves, { mode: 'time' })
    p.press(0)
    for (let t = 0; t <= 2.5; t += 0.1) p.update(t)
    const notesWhilePlaying = p.noteCursor
    assert.gt(p.organ.drawn, 0, 'no harmony while engaged')

    for (let t = 2.6; t <= 14; t += 0.1) p.update(t)
    assert.gt(p.organ.drawn, 0, 'it went silent when the child paused')
    assert.gte(p.swell, p.swellFloor - 1e-9, 'the swell fell through its floor')
    assert.equal(p.noteCursor, notesWhilePlaying, 'the melody carried on without them')
  })

  test('reports the chord under the playhead', () => {
    const p = new SongPlayer(stubEngine(), greensleeves, { mode: 'time' })
    assert.equal(p.chordNow(), greensleeves.sections.A.chords[0])
  })

  test('announces completion exactly once', () => {
    const p = new SongPlayer(stubEngine(), greensleeves, { mode: 'time' })
    let finishes = 0
    p.onFinish = () => finishes++
    for (let t = 0; t < 400; t += 1) {
      p.press(t)
      p.update(t)
    }
    assert.ok(p.finished, 'never reached the end')
    for (let t = 400; t < 420; t++) p.update(t)
    assert.equal(finishes, 1, 'the celebration fired more than once')
  })

  test('reset lets the same song be played again from the top', () => {
    const p = new SongPlayer(stubEngine(), greensleeves, { mode: 'time' })
    p.press(0)
    for (let t = 0; t <= 5; t += 0.25) p.update(t)
    assert.gt(p.noteCursor, 0)

    p.reset(100)
    assert.equal(p.noteCursor, 0)
    assert.equal(p.progress, 0)
    p.update(101)
    assert.equal(p.noteCursor, 0, 'it resumed without being pressed')
  })
})
