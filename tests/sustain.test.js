import { suite, test, assert } from './harness.js'
import { SongPlayer, levelAt } from '../src/music/player.js'
import { greensleeves } from '../src/music/songs/greensleeves.js'
import { buildTimeline } from '../src/music/song.js'
import { render, rms, envelope } from './helpers/audio.js'

const TIMELINE = buildTimeline(greensleeves)
const BAR = greensleeves.meter * greensleeves.eighth

/**
 * These exist because a defect audible in one second — "the notes sound muted"
 * — survived 195 tests. The old envelope ramped from peak straight to silence
 * across the note's written length, a ~65dB fall spread evenly, so an eighth
 * note was 20dB down by 0.14s and silent by 0.34s against a written 0.27s.
 *
 * Nothing measured duration, so nothing noticed. These assert the shape of the
 * sound over time, which is the property a listener actually judges.
 */
suite('sustain — a note has to stay audible', () => {
  const oneNote = () => render(3.0, (e) => {
    const p = new SongPlayer(e, greensleeves, { pad: 0, chordVoice: 0 })
    p.press(0)
  })

  test('the note holds near full level across its written length', async () => {
    const env = envelope(await oneNote())
    const written = greensleeves.eighth * TIMELINE.notes[0].len   // 0.28s
    // Two thirds of the way through the written note it must still be close to
    // full. The old envelope was 26dB down here.
    assert.gt(env.dbAt(written * 0.66), -6,
      `only ${env.dbAt(written * 0.66).toFixed(1)}dB at ${(written * 0.66).toFixed(2)}s — no sustain stage`)
  })

  test('the note rings on past its written length', async () => {
    const env = envelope(await oneNote())
    // Still clearly present half a second after a 0.27s note: this is the ring.
    assert.gt(env.dbAt(0.5), -20,
      `${env.dbAt(0.5).toFixed(1)}dB at 0.5s — the note died with its written length`)
    assert.gte(env.fallsTo(-20), 0.5,
      `inaudible by ${env.fallsTo(-20).toFixed(2)}s`)
  })

  test('but it does eventually stop, rather than droning', async () => {
    const env = envelope(await oneNote())
    assert.lt(env.fallsTo(-40), 2.5,
      'the note never decays — it would pile up into a drone')
  })

  test('a long note rings longer than a short one', async () => {
    // Relative rhythm has to survive, or every note sounds the same length.
    const lens = TIMELINE.notes.map((n) => n.len)
    const shortIndex = lens.indexOf(1)
    const longIndex = lens.indexOf(3)
    assert.gte(longIndex, 0, 'the transcription has no 3-eighth note to compare')

    const ring = async (index) => {
      const data = await render(4.0, (e) => {
        const p = new SongPlayer(e, greensleeves, { pad: 0, chordVoice: 0 })
        // Walk to the note we want without letting earlier notes ring into it.
        for (let i = 0; i <= index; i++) p.press(i * 0.25)
      })
      const from = Math.floor(index * 0.25 * 44100)
      return envelope(data.slice(from)).fallsTo(-30)
    }
    assert.gt(await ring(longIndex), await ring(shortIndex),
      'a 3-eighth note does not outlast a 1-eighth note')
  })
})

suite('sustain — free play rings shorter than press play', () => {
  // Time mode runs at the written tempo, so the rhythm already fills the gaps.
  // The long ring is there for a child poking once a second, not for a melody
  // arriving every 0.28s — that would just be mud.
  test('a time-mode note does not ring as long as a press-mode one', async () => {
    const ring = async (mode) => {
      const data = await render(3.0, (e) => {
        const p = new SongPlayer(e, greensleeves, { mode, pad: 0, chordVoice: 0 })
        p.press(0)
        if (mode === 'time') p.update(0.001)
      })
      return envelope(data).fallsTo(-30)
    }
    const press = await ring('press')
    const time = await ring('time')
    assert.gt(time, 0, 'time mode made no sound')
    // A plain `time < press` proves nothing: the two modes already give the
    // note a slightly different written length, so it holds with or without
    // the shortening. The difference has to be large to mean anything.
    assert.lt(time, press * 0.75,
      `time mode rang ${time.toFixed(2)}s against press mode's ${press.toFixed(2)}s — not meaningfully shorter`)
  })

  test('the cap is on the release itself, not just this one note', () => {
    const engine = () => {
      const ctx = new OfflineAudioContext(1, 4410, 44100)
      const dry = ctx.createGain(); const wet = ctx.createGain()
      dry.connect(ctx.destination); wet.connect(ctx.destination)
      return { ctx, destinationPair: [dry, wet] }
    }
    assert.lte(new SongPlayer(engine(), greensleeves, { mode: 'time', release: 1.5 }).release, 0.7)
    assert.equal(new SongPlayer(engine(), greensleeves, { mode: 'press', release: 1.5 }).release, 1.5)
    // A deliberately short release is not lengthened by the cap.
    assert.equal(new SongPlayer(engine(), greensleeves, { mode: 'time', release: 0.3 }).release, 0.3)
  })
})

suite('sustain — pokes do not leave silence', () => {
  test('a slow poker never hears the sound drop out', async () => {
    const data = await render(3.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0, chordVoice: 0 })
      for (let i = 0; i < 3; i++) p.press(i * 1.0)   // one press a second
    })
    const env = envelope(data.slice(0, Math.floor(2.9 * 44100)), { slice: 0.05 })
    const dead = env.slices.filter((v) => v / env.top < 0.01).length
    assert.equal(dead, 0,
      `${dead} of ${env.slices.length} 50ms windows were silent between pokes`)
  })
})

suite('sustain — the pad steps with the chords', () => {
  test('the pad dies before its bar is over, so chords do not smear', async () => {
    const data = await render(4.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { melody: 0, chordVoice: 0, grace: 0 })
      p.press(0)
      p.update(0.01)        // disengaged, so the pad fires
    })
    const env = envelope(data)
    assert.gt(env.top, 0, 'the pad made no sound at all')
    assert.lt(env.fallsTo(-40), BAR,
      `pad still sounding at the next bar (${BAR.toFixed(2)}s) — it would blur into the next chord`)
    // It must still be a pad, not a blip: a plateau, not an attack and gone.
    assert.gt(env.dbAt(BAR * 0.5), -10,
      `pad only ${env.dbAt(BAR * 0.5).toFixed(1)}dB at mid-bar — no body`)
  })
})

suite('sustain — ringing voices are capped', () => {
  test('a sustained mash cannot stack unbounded voices', async () => {
    let left = 0
    await render(3.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0 })
      for (let i = 0; i < 90; i++) p.press(i * 0.03)   // 30 presses a second
      left = p.ringing.length
    })
    assert.lte(left, 12, `${left} voices left ringing`)
  })

  test('the cap is honoured even when every press is a chord tone', async () => {
    let left = 0
    await render(2.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0, maxRinging: 6 })
      for (let i = 0; i < 60; i++) p.press(i * 0.002)  // one gesture, all thickening
      left = p.ringing.length
    })
    assert.lte(left, 6, `${left} voices left ringing against a cap of 6`)
  })

  test('finished voices are pruned, so live notes are never stolen early', async () => {
    // Without pruning the list fills with notes that stopped sounding long
    // ago, the cap is reached by ghosts, and notes still ringing get damped.
    let left = 0
    await render(4.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0, chordVoice: 0 })
      for (let i = 0; i < 20; i++) p.press(i * 0.25)   // steady, unhurried play
      left = p.ringing.length
    })
    assert.lt(left, 12,
      `${left} voices still listed as ringing after 20 unhurried presses — dead ones are not being pruned`)
  })

  test('the twentieth note rings as long as the first', async () => {
    const ringOf = async (index) => {
      const data = await render(6.0, (e) => {
        const p = new SongPlayer(e, greensleeves, { pad: 0, chordVoice: 0 })
        for (let i = 0; i <= index; i++) p.press(i * 0.25)
      })
      return envelope(data.slice(Math.floor(index * 0.25 * 44100))).fallsTo(-25)
    }
    const first = await ringOf(0)
    const twentieth = await ringOf(19)
    assert.gt(twentieth, first * 0.6,
      `note 20 rang ${twentieth.toFixed(2)}s against note 1's ${first.toFixed(2)}s — it is being cut short`)
  })

  test('a restart does not inherit the previous session\u2019s voices', async () => {
    let left = 0
    await render(2.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0 })
      for (let i = 0; i < 30; i++) p.press(i * 0.03)
      p.reset(1.0)
      left = p.ringing.length
    })
    assert.equal(left, 0, 'stale voices survived the restart and will be damped against new ones')
  })

  test('stealing a voice fades it rather than cutting it, which would click', async () => {
    // A click is a step discontinuity in the waveform. Every legitimate thing
    // in this mix is a ramp, so a large sample-to-sample jump means a cut.
    const jump = (data) => {
      let worst = 0
      for (let i = 1; i < data.length; i++) worst = Math.max(worst, Math.abs(data[i] - data[i - 1]))
      return worst
    }
    const stealing = await render(2.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0, maxRinging: 2 })
      for (let i = 0; i < 40; i++) p.press(i * 0.04)
    })
    const calm = await render(2.0, (e) => {
      const p = new SongPlayer(e, greensleeves, { pad: 0, maxRinging: 99 })
      for (let i = 0; i < 40; i++) p.press(i * 0.04)
    })
    assert.lt(jump(stealing), jump(calm) * 2.2,
      `aggressive stealing jumped ${jump(stealing).toFixed(4)} against ${jump(calm).toFixed(4)} when nothing is stolen — voices are being cut, not faded`)
  })

  test('a hard mash still does not clip', async () => {
    const data = await render(3.0, (e) => {
      const p = new SongPlayer(e, greensleeves, {})
      for (let i = 0; i < 90; i++) p.press(i * 0.03)
    })
    let top = 0
    for (let i = 0; i < data.length; i++) top = Math.max(top, Math.abs(data[i]))
    assert.lt(top, 0.999, `peak sample ${top.toFixed(3)} is clipping`)
    assert.gt(rms(data), 0.02, 'the mash was inaudibly quiet')
  })
})

suite('sustain — the app\u2019s own bell voice', () => {
  // Free play and toddler mode use engine.playFreq, which had the same defect:
  // a note billed as 1.6s was 20dB down by 0.47s.
  test('a bell rings for most of the duration it was asked for', async () => {
    const env = envelope(await render(3.0, (e) => e.playFreq(330, 1, 0, 1.6)))
    assert.gt(env.fallsTo(-20), 1.2,
      `a 1.6s bell was inaudible by ${env.fallsTo(-20).toFixed(2)}s`)
  })

  test('a bell still decays rather than sustaining forever', async () => {
    const env = envelope(await render(4.0, (e) => e.playFreq(330, 1, 0, 1.6)))
    assert.lt(env.fallsTo(-40), 2.6, 'the bell never ends')
    // It is a struck sound: loudest at the start, not swelling.
    assert.lt(env.peakAt, 0.2, `bell peaks at ${env.peakAt.toFixed(2)}s — that is a swell, not a strike`)
  })
})

suite('sustain — reading an envelope\u2019s own level', () => {
  // levelAt exists because AudioParam.value cannot tell us where a voice's
  // envelope has got to. If it is wrong, damping steps the gain instead of
  // continuing it — the click it was written to prevent.
  const curve = [[0, 0.0001], [0.01, 0.2], [0.1, 0.12], [1.6, 0.0001]]

  test('it returns the breakpoints exactly', () => {
    for (const [at, value] of curve) assert.close(levelAt(curve, at), value, 1e-9, `at ${at}`)
  })

  test('it interpolates exponentially, not linearly', () => {
    // Halfway along a segment an exponential ramp is at the geometric mean.
    // The arithmetic mean of 0.12 and 0.0001 is 0.06 — 16x too loud, which is
    // a step up, audible as exactly the click damping is meant to avoid.
    const mid = levelAt(curve, (0.1 + 1.6) / 2)
    assert.close(mid, Math.sqrt(0.12 * 0.0001), 1e-6, 'not the geometric mean')
    assert.lt(mid, (0.12 + 0.0001) / 2 * 0.5, 'this is a linear interpolation')
  })

  test('it clamps outside its own span rather than extrapolating', () => {
    assert.close(levelAt(curve, -1), 0.0001, 1e-9)
    assert.close(levelAt(curve, 99), 0.0001, 1e-9)
  })

  test('a zero-length segment does not divide by zero', () => {
    assert.ok(Number.isFinite(levelAt([[0, 0.2], [0, 0.05], [1, 0.0001]], 0)))
  })
})
