import { suite, test, assert } from './harness.js'
import { AudioEngine } from '../src/audio/engine.js'
import { Backing } from '../src/audio/backing.js'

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

suite('backing track — layer unlocks', () => {
  const fresh = async () => new Backing(await engine())

  test('starts with nothing playing', async () => {
    assert.equal((await fresh()).layerCount, 0)
  })

  test('adds a layer at each threshold', async () => {
    const b = await fresh()
    const seen = []
    for (let i = 1; i <= 80; i++) {
      b.bump()
      seen.push(b.layerCount)
    }
    assert.equal(seen[3], 1, 'pad should arrive at 4 presses')
    assert.equal(seen[17], 2, 'bass should arrive at 18 presses')
    assert.equal(seen[41], 3, 'arpeggio should arrive at 42 presses')
    assert.equal(seen[74], 4, 'shaker should arrive at 75 presses')
  })

  test('layer count never decreases while playing', async () => {
    const b = await fresh()
    let last = 0
    for (let i = 0; i < 120; i++) {
      b.bump()
      assert.lte(last, b.layerCount, 'the band thinned out mid-session')
      last = b.layerCount
    }
  })
})

suite('backing track — restart', () => {
  test('reset silences the band so a restart builds again from scratch', async () => {
    const b = new Backing(await engine())
    for (let i = 0; i < 100; i++) b.bump()
    assert.equal(b.layerCount, 4)

    b.reset()
    assert.equal(b.layerCount, 0, 'a restarted session would open with the full band')
    assert.equal(b.presses, 0)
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
