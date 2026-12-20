import { suite, test, assert } from './harness.js'
import { render, rms, peak, fundamental, cents, atSecond, zeroCrossingRate } from './helpers/audio.js'
import { midiForIndex, midiToFreq } from '../src/audio/scales.js'

suite('rendered audio — it actually makes a sound', () => {
  test('a note produces audible signal', async () => {
    const data = await render(1, (e) => e.playNote(5))
    assert.gt(rms(data), 0.005, 'the engine rendered near-silence')
    assert.lte(peak(data), 1.0, 'output is clipping')
  })

  test('silence in, silence out', async () => {
    const data = await render(0.5, () => {})
    assert.lt(rms(data), 1e-6, 'something is making noise unprompted')
  })

  // The thump glides 140Hz down to 48Hz in 220ms. No pitch tracker gives a
  // meaningful answer for a sweep, so measure brightness instead.
  test('the spacebar thump is loud and much darker than a note', async () => {
    const thump = await render(1, (e) => e.thump())
    const note = await render(1, (e) => e.playNote(12))
    assert.gt(rms(thump), 0.01, 'the thump is inaudible')

    const thumpBright = zeroCrossingRate(thump, { from: 0.01, length: 0.18 })
    const noteBright = zeroCrossingRate(note, { from: 0.01, length: 0.18 })
    assert.lt(thumpBright, 400, `thump is not bassy (${thumpBright.toFixed(0)} crossings/s)`)
    assert.lt(thumpBright, noteBright, 'the thump should sit below the bell voice')
  })
})

suite('rendered audio — notes land on the right pitch', () => {
  // This is the assertion that was impossible before the context could be
  // injected, and the only thing that can catch a transposed scale.
  test('every keyboard note index renders its intended frequency', async () => {
    for (const index of [0, 3, 7, 11, 17]) {
      const expected = midiToFreq(midiForIndex(index))
      const data = await render(0.8, (e) => e.playNote(index))
      const heard = fundamental(data)
      assert.lt(cents(heard, expected), 40,
        `index ${index}: wanted ${expected.toFixed(1)}Hz, heard ${heard.toFixed(1)}Hz`)
    }
  })

  test('a higher index really is a higher pitch', async () => {
    const low = fundamental(await render(0.8, (e) => e.playNote(2)))
    const high = fundamental(await render(0.8, (e) => e.playNote(12)))
    assert.gt(high, low * 1.5, 'the keyboard is not actually ascending')
  })
})

suite('rendered audio — the timer fade', () => {
  test('fadeOut really silences the output', async () => {
    const data = await render(3, (e) => {
      for (let i = 0; i < 6; i++) e.playNote(i * 3)
      e.fadeOut(1)
    })
    const early = rms(data, atSecond(0), atSecond(0.3))
    const late = rms(data, atSecond(2.2), atSecond(2.9))
    assert.gt(early, 0.004, 'nothing was playing to begin with')
    assert.lt(late, early * 0.05, 'the wind-down left the session audible')
  })

  // The bug this guards: restarting from the pause screen after the timer
  // began winding down used to start the next session silent.
  test('resetVolume brings the sound back after a fade', async () => {
    const data = await render(2.5, (e) => {
      e.fadeOut(0.5)
      e.resetVolume()
      for (let i = 0; i < 4; i++) e.playNote(i * 4)
    })
    assert.gt(rms(data, atSecond(0), atSecond(1)), 0.004, 'restarted session is silent')
  })
})
