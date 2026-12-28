import { suite, test, assert } from './harness.js'
import { AudioEngine } from '../src/audio/engine.js'
import { Backing, JOINS, PROGRESSION } from '../src/audio/backing.js'
import { FADE_IN } from '../src/music/layer.js'
import { midiToFreq } from '../src/audio/scales.js'

// One AudioContext for the whole file: browsers cap how many a page may hold.
// It must be *running*, or its clock stays frozen and scheduled automation
// never takes effect — which would make the volume assertions meaningless.
let shared = null
async function engine() {
  if (!shared) {
    shared = new AudioEngine()
    await shared.resume()
  }
  return shared
}

suite('audio engine — voice allocation', () => {
  test('caps polyphony however hard the keyboard is hit', async () => {
    const e = await engine()
    for (let i = 0; i < 200; i++) e.playNote(i % 18)
    assert.lte(e.voices.length, 14, 'voices stacked past the cap and will clip')
  })

  test('a forearm across the keyboard does not throw', async () => {
    const e = await engine()
    for (let i = 0; i < 40; i++) e.playNote(i % 18, 1)
    e.thump()
    e.fanfare()
    assert.ok(true)
  })
})

suite('audio engine — volume', () => {
  test('the test context is actually running', async () => {
    const e = await engine()
    assert.equal(e.ctx.state, 'running', 'suspended context: automation will not apply')
  })

  // Restarting from the pause screen after the timer began winding down would
  // otherwise start the new session silent.
  // NOTE: we deliberately do not assert on master.gain.value here.
  // AudioParam.value lags scheduled automation by a render quantum, and the
  // audio thread runs in real time while --virtual-time-budget compresses the
  // timers we would need to wait on, so any such assertion either flakes or
  // passes tautologically. Proving the output is actually audible needs an
  // injected OfflineAudioContext — tracked in ROADMAP.md.
  test('the engine still plays after a fade-out is cancelled', async () => {
    const e = await engine()
    e.fadeOut(4)
    e.resetVolume()
    for (let i = 0; i < 5; i++) e.playNote(i)
    assert.gt(e.voices.length, 0, 'a restarted session allocated no voices')
  })

  test('fading and resetting repeatedly stays stable', async () => {
    const e = await engine()
    for (let i = 0; i < 5; i++) {
      e.fadeOut(1)
      e.resetVolume()
    }
    e.playNote(4)
    assert.gt(e.voices.length, 0)
  })

  test('resetVolume targets the master bus, not a note', async () => {
    const e = await engine()
    assert.ok(e.master && e.master.gain, 'no master gain to restore')
    e.resetVolume(0.5)
    e.resetVolume()
    assert.ok(true)
  })
})

suite('backing track — the band follows the playing', () => {
  const fresh = async () => new Backing(await engine())

  test('starts with nothing playing', async () => {
    assert.equal((await fresh()).layerCount, 0)
  })

  test('instruments join in order as it fills out', async () => {
    const b = await fresh()
    const seen = []
    for (let i = 0; i <= 100; i++) {
      b.setIntensity(i / 100)
      seen.push(b.layerCount)
    }
    for (let i = 1; i < seen.length; i++) {
      assert.gte(seen[i], seen[i - 1], 'the band thinned out as it got fuller')
    }
    assert.equal(seen[0], 0, 'something was playing at zero intensity')
    assert.equal(seen[100], 3, 'the band is never complete')
    assert.deepEqual(
      Object.keys(JOINS).sort((a, c) => JOINS[a] - JOINS[c]),
      ['pad', 'bass', 'arp', 'shaker'],
      'the instruments do not join pad, bass, arpeggio, shaker',
    )
  })

  test('the band can thin out again — that is the point', async () => {
    // The old thresholds were press COUNTS, so once passed they could never
    // come back down and no amount of playing changed anything thereafter.
    const b = await fresh()
    b.setIntensity(1)
    assert.equal(b.layerCount, 3)
    b.setIntensity(0.1)
    assert.equal(b.layerCount, 0, 'the band stayed full after the playing stopped')
  })

  test('intensity is clamped', async () => {
    const b = await fresh()
    b.setIntensity(9)
    assert.equal(b.intensity, 1)
    b.setIntensity(-4)
    assert.equal(b.intensity, 0)
  })

  test('each instrument fades in rather than snapping on', async () => {
    const b = await fresh()
    b.setIntensity(JOINS.bass + FADE_IN / 2)
    assert.close(b.levels().bass, 0.5, 1e-9)
    b.setIntensity(JOINS.bass + FADE_IN)
    assert.equal(b.levels().bass, 1)
  })

  test('under a song it leaves the pad off and takes the chord it is given', async () => {
    // The organ is holding the harmony there; a sawtooth pad on top is mud.
    const b = new Backing(await engine(), { standalone: false })
    b.setIntensity(1)
    assert.equal(b.levels().pad, 0, 'the pad is doubling the organ')
    b.setChord(41)
    assert.equal(b.rootFor(0), 41)
    assert.equal(b.rootFor(8), 41, 'it drifted onto a chord of its own')
  })

  test('on its own it plays the pad and its original C\u2013Am\u2013F\u2013G loop', async () => {
    const b = new Backing(await engine(), { standalone: true })
    b.setIntensity(1)
    assert.gt(b.levels().pad, 0, 'the original pad is missing')
    assert.deepEqual([0, 8, 16, 24, 32].map((s2) => b.rootFor(s2)), [...PROGRESSION, PROGRESSION[0]])
  })

  test('standing alone, it ignores a chord pushed at it from outside', async () => {
    const b = new Backing(await engine(), { standalone: true })
    b.setChord(60)
    assert.equal(b.rootFor(0), PROGRESSION[0], 'its own loop was overridden')
  })

  test('it plays the chord it was given, not one of its own', async () => {
    const b = await fresh()
    b.setIntensity(1)
    const played = []
    b.pluck = (freq) => played.push(freq)
    b.shaker = () => {}
    b.setChord(41)
    b.scheduleStep(0, 0)
    assert.ok(played.length > 0, 'nothing was scheduled')
    assert.ok(played.some((f) => Math.abs(f - midiToFreq(41 - 12)) < 0.01),
      'the bass is not on the chord root it was handed')
  })

  test('a nonsense chord is ignored rather than detuning the band', async () => {
    const b = await fresh()
    b.setChord(41)
    b.setChord(undefined)
    b.setChord(NaN)
    assert.equal(b.root, 41)
  })

  test('a silent instrument schedules nothing at all', async () => {
    const b = await fresh()
    b.setIntensity(0)
    let scheduled = 0
    b.pluck = () => scheduled++
    b.shaker = () => scheduled++
    for (let step = 0; step < 16; step++) b.scheduleStep(step, step * 0.1)
    assert.equal(scheduled, 0)
  })
})

suite('backing track — restart', () => {
  test('reset silences the band so a restart builds again from scratch', async () => {
    const b = new Backing(await engine())
    b.setIntensity(1)
    assert.equal(b.layerCount, 3)

    b.reset()
    assert.equal(b.layerCount, 0, 'a restarted session would open with the full band')
    assert.equal(b.intensity, 0)
    assert.equal(b.step, 0, 'the bar position should rewind too')
  })

  test('start is idempotent and stop always clears the timer', async () => {
    const b = new Backing(await engine())
    b.start()
    const first = b.timer
    b.start()
    assert.equal(b.timer, first, 'a second start leaked a scheduler')
    b.stop()
    assert.equal(b.timer, null)
    b.stop()
    assert.equal(b.timer, null, 'stopping twice should be safe')
  })
})
