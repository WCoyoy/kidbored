import { suite, test, assert } from './harness.js'
import { Organ, RANKS, FADE_IN, rankLevel, ranksAt } from '../src/music/organ.js'
import { SongPlayer } from '../src/music/player.js'
import { greensleeves } from '../src/music/songs/greensleeves.js'
import { voiceChord } from '../src/music/pitch.js'
import { midiToFreq } from '../src/audio/scales.js'
import { render, rms, energyAt, envelope } from './helpers/audio.js'

function stubEngine() {
  const ctx = new OfflineAudioContext(1, 44100, 44100)
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  dry.connect(ctx.destination)
  wet.connect(ctx.destination)
  return { ctx, destinationPair: [dry, wet] }
}

const player = (over = {}) => new SongPlayer(stubEngine(), greensleeves, over)

suite('organ — drawbars', () => {
  test('rank thresholds are in order, so ranks arrive one at a time', () => {
    for (let i = 1; i < RANKS.length; i++) {
      assert.lte(RANKS[i - 1].from, RANKS[i].from,
        `${RANKS[i].label} is listed after ${RANKS[i - 1].label} but comes in sooner`)
    }
  })

  test('a rank is silent below its threshold and full a fade above it', () => {
    const rank = RANKS.find((r) => r.from > 0)
    assert.equal(rankLevel(rank, rank.from), 0)
    assert.equal(rankLevel(rank, rank.from - 0.01), 0)
    assert.close(rankLevel(rank, rank.from + FADE_IN / 2), 0.5, 1e-9)
    assert.equal(rankLevel(rank, rank.from + FADE_IN), 1)
    assert.equal(rankLevel(rank, 1), 1, 'a rank should not exceed full')
  })

  test('more swell never means fewer ranks', () => {
    let last = 0
    for (let s = 0; s <= 1.0001; s += 0.02) {
      const n = ranksAt(s).length
      assert.gte(n, last, `ranks went from ${last} to ${n} at swell ${s.toFixed(2)}`)
      last = n
    }
    assert.equal(ranksAt(1).length, RANKS.length, 'full swell does not draw every rank')
    assert.gt(ranksAt(0.0001).length, 0, 'nothing sounds at all at the floor')
  })

  test('the 16\u2032 sub really is an octave below the chord root', () => {
    const organ = new Organ(stubEngine())
    organ.start(0)
    organ.setChord('Am', 0)
    const sub = organ.voices.find((v) => v.rank.octave === -1)
    assert.close(sub.freq, midiToFreq(voiceChord('Am')[0] - 12), 1e-6)
    assert.lt(sub.freq, 60, `sub at ${sub.freq.toFixed(1)}Hz is not low enough to read as weight`)
  })

  test('a chord change glides the same oscillators instead of restarting them', () => {
    const organ = new Organ(stubEngine())
    organ.start(0)
    organ.setChord('Am', 0)
    const before = organ.voices.map((v) => v.osc)
    const freqsBefore = organ.voices.map((v) => v.freq)
    organ.setChord('G', 1)
    // Identity, not deepEqual: every AudioNode JSON-stringifies to {}, so a
    // structural comparison of oscillators can never fail.
    assert.ok(organ.voices.every((v, i) => v.osc === before[i]),
      'the oscillators were replaced — that is a gap in a sound that must not stop')
    assert.notOk(organ.voices.every((v, i) => v.freq === freqsBefore[i]),
      'nothing moved on a chord change')
  })

  test('the glide takes time, rather than snapping to the new pitch', () => {
    // Asserted on the automation rather than the audio on purpose: an instant
    // frequency change leaves the waveform continuous — only its slope moves —
    // so there is no discontinuity for a measurement to find. The property we
    // want is simply that the pitch moves over time.
    const organ = new Organ(stubEngine(), { glide: 0.07 })
    organ.start(0)
    organ.setChord('Am', 0)
    const ramps = []
    const jumps = []
    for (const v of organ.voices) {
      const param = v.osc.frequency
      const ramp = param.exponentialRampToValueAtTime.bind(param)
      const set = param.setValueAtTime.bind(param)
      param.exponentialRampToValueAtTime = (value, at) => { ramps.push([value, at]); return ramp(value, at) }
      param.setValueAtTime = (value, at) => { jumps.push([value, at]); return set(value, at) }
    }
    organ.setChord('G', 2)

    assert.equal(ramps.length, organ.voices.length, 'not every rank glided')
    for (const [, at] of ramps) {
      assert.close(at, 2.07, 1e-9, 'the glide lands at the moment of the change — that is a snap')
    }
    // The only setValueAtTime allowed is the one anchoring the ramp at the
    // pitch the rank was already holding.
    for (const [, at] of jumps) assert.close(at, 2, 1e-9)
  })

  test('setting the same chord twice is a no-op', () => {
    const organ = new Organ(stubEngine())
    organ.start(0)
    organ.setChord('Am', 0)
    const freqs = organ.voices.map((v) => v.freq)
    organ.setChord('Am', 1)
    assert.deepEqual(organ.voices.map((v) => v.freq), freqs)
  })

  test('a hundred presses move gains, they do not spawn voices', () => {
    const p = player()
    for (let i = 0; i < 100; i++) p.press(i * 0.01)
    assert.equal(p.organ.voices.length, RANKS.length,
      'the organ grew voices — that is the mud this design exists to avoid')
  })

  test('level 0 builds no organ at all, so tests can isolate the melody', () => {
    const p = player({ organ: 0 })
    for (let i = 0; i < 20; i++) p.press(i * 0.1)
    assert.equal(p.organ.voices.length, 0)
    assert.equal(p.organ.drawn, 0)
  })
})

suite('organ — swell follows how hard they play', () => {
  test('one poke draws barely anything', () => {
    const p = player()
    p.press(0)
    assert.lt(p.swell, 0.25, `a single poke jumped to ${p.swell.toFixed(2)}`)
    assert.lte(p.organ.rankCount, 2)
  })

  test('playing steadily builds it up', () => {
    const p = player()
    for (let t = 0; t < 6; t += 0.5) p.press(t)
    const steady = p.swell
    const q = player()
    for (let t = 0; t < 6; t += 0.2) q.press(t)
    assert.gt(steady, 0.2, 'steady play did not build at all')
    assert.gt(q.swell, steady, 'playing faster did not build further')
    assert.gt(q.organ.rankCount, 2)
  })

  test('a slap builds more than the same keys poked one at a time', () => {
    const slap = player()
    for (let i = 0; i < 5; i++) slap.press(i * 0.004)   // one gesture
    const pokes = player()
    for (let i = 0; i < 5; i++) pokes.press(i * 0.4)    // five separate taps
    assert.gt(slap.swell, pokes.swell * 1.4,
      `slap ${slap.swell.toFixed(2)} vs pokes ${pokes.swell.toFixed(2)} — the gesture is not being read`)
  })

  test('a palm slam reaches the sub, a polite tap does not', () => {
    const slam = player()
    for (let i = 0; i < 5; i++) slam.press(i * 0.004)
    const tap = player()
    tap.press(0)
    const sub = RANKS.find((r) => r.octave === -1)
    assert.gt(rankLevel(sub, slam.swell), 0, 'a five-key slam does not reach the 16\u2032 sub')
    assert.equal(rankLevel(sub, tap.swell), 0, 'a single tap already reaches the sub')
  })

  test('it recedes when they stop, but never to silence', () => {
    const p = player()
    for (let t = 0; t < 4; t += 0.1) p.press(t)
    const atPeak = p.swell
    for (let t = 4; t < 40; t += 0.25) p.update(t)
    assert.lt(p.swell, atPeak * 0.6, 'it never recedes, so building it up means nothing')
    assert.close(p.swell, p.swellFloor, 0.02, 'it did not settle on its floor')
    assert.gt(p.organ.drawn, 0, 'the room went silent — to a toddler that reads as breaking it')
  })

  test('swell is bounded, however long the mashing goes on', () => {
    const p = player()
    for (let i = 0; i < 2000; i++) p.press(i * 0.005)
    assert.lte(p.swell, 1)
    assert.gte(p.swell, 0)
  })

  test('a restart starts from nothing again', () => {
    const p = player()
    for (let t = 0; t < 4; t += 0.05) p.press(t)
    assert.gt(p.swell, 0.5)
    p.reset(4)
    assert.equal(p.swell, 0)
    assert.equal(p.organ.drawn, 0, 'the organ kept playing through a restart')
  })
})

suite('organ — measured in the rendered audio', () => {
  // The organ alone, so the melody does not mask what is being measured.
  const bed = (presses, seconds) => render(seconds + 0.5, (e) => {
    const p = new SongPlayer(e, greensleeves, { melody: 0, chordVoice: 0 })
    for (const t of presses) p.press(t)
    for (let t = 0; t <= seconds; t += 0.05) p.update(t)
  })

  const at = (rate, seconds) => {
    const out = []
    for (let t = 0; t < seconds; t += 1 / rate) out.push(t)
    return out
  }

  test('playing hard puts real weight under the sound', async () => {
    const gentle = await bed(at(1, 6), 6)
    const hard = await bed(at(8, 6), 6)
    const window = { from: 5.0, length: 0.9 }
    const subGentle = energyAt(gentle, 55, window)
    const subHard = energyAt(hard, 55, window)
    assert.gt(subHard, subGentle * 5,
      `sub-bass only went from ${subGentle.toFixed(5)} to ${subHard.toFixed(5)} — no oomph`)
    assert.gt(rms(hard.slice(220500)), rms(gentle.slice(220500)) * 1.3,
      'playing hard is not audibly bigger')
  })

  test('changing swell continues the bed rather than restriking it', async () => {
    // A retrigger is a step in the waveform. Every legitimate move here is a
    // ramp, so a large sample-to-sample jump means a rank was dropped to zero
    // and brought back — audible as a tick under a sound that must sound held.
    const jump = (d) => {
      let worst = 0
      for (let i = 1; i < d.length; i++) worst = Math.max(worst, Math.abs(d[i] - d[i - 1]))
      return worst
    }
    const data = await bed(at(4, 3), 8)
    const steady = await render(8.5, (e) => {
      // Same organ, swell left alone after the initial build: the baseline for
      // how much a continuous bed legitimately moves between samples.
      const p = new SongPlayer(e, greensleeves, { melody: 0, chordVoice: 0, swellTau: 1e6 })
      for (const t of at(4, 3)) p.press(t)
    })
    assert.lt(jump(data), jump(steady) * 3,
      `swell changes jumped ${jump(data).toFixed(4)} against a steady bed's ${jump(steady).toFixed(4)}`)
  })

  test('the bed holds steady instead of re-attacking every bar', async () => {
    // The pad this replaced restruck once a bar, so the harmony pulsed. An
    // organ is a held sound: no peaks, no gaps.
    const data = await bed(at(6, 2), 8)
    const env = envelope(data.slice(Math.floor(4 * 44100), Math.floor(7 * 44100)), { slice: 0.1 })
    const quietest = Math.min(...env.slices)
    assert.gt(quietest, 0, 'the bed dropped to silence between bars')
    assert.gt(quietest / env.top, 0.45,
      `level swung from ${env.top.toFixed(4)} to ${quietest.toFixed(4)} — that is a pulse, not a held chord`)
  })

  test('it is still sounding long after the last press', async () => {
    const data = await bed([0, 0.1, 0.2, 0.3], 12)
    assert.gt(rms(data.slice(Math.floor(10 * 44100))), 0.004,
      'the harmony died out while the child was still looking at the screen')
  })

  test('a full organ under a full mash does not clip', async () => {
    const data = await render(4, (e) => {
      const p = new SongPlayer(e, greensleeves, {})
      for (let i = 0; i < 120; i++) { p.press(i * 0.03); if (i % 4 === 0) p.update(i * 0.03) }
      for (let t = 3.6; t < 4; t += 0.05) p.update(t)
    })
    let top = 0
    for (let i = 0; i < data.length; i++) top = Math.max(top, Math.abs(data[i]))
    assert.lt(top, 0.999, `peak sample ${top.toFixed(3)} is clipping`)
    assert.gt(rms(data), 0.03, 'the full build was inaudibly quiet')
  })
})

suite('organ — the hum has to end', () => {
  // The floor keeps the bed alive through a pause, because silence reads to a
  // toddler as having broken it. That argument covers hesitation, not an empty
  // room: left alone, the root and fifth hummed on forever.
  const band = (d, from, to) => {
    let sum = 0
    const a = Math.floor(from * 44100)
    const b = Math.min(Math.floor(to * 44100), d.length)
    for (let i = a; i < b; i++) sum += d[i] * d[i]
    return Math.sqrt(sum / Math.max(1, b - a))
  }

  const played = (seconds, lastPress, { press } = {}) => render(seconds, (e) => {
    const p = new SongPlayer(e, greensleeves, { melody: 0, chordVoice: 0 })
    for (let t = 0; t < lastPress; t += 0.2) { p.press(t); p.update(t) }
    for (let t = lastPress; t < seconds; t += 0.05) {
      if (press !== undefined && t >= press && t < press + 0.05) p.press(t)
      p.update(t)
    }
  })

  test('it goes completely quiet once nobody is playing', async () => {
    const data = await played(26, 3)
    assert.lt(band(data, 22, 25), 1e-5,
      `still humming at ${band(data, 22, 25).toFixed(6)} twenty seconds after the last key`)
  })

  test('but a pause to think does not fall silent', async () => {
    const data = await played(8, 2)
    assert.gt(band(data, 5.5, 6.5), 0.004,
      'it cut out while the child was only hesitating')
  })

  test('it leaves gradually rather than switching off', async () => {
    const p = player()
    p.press(0)
    p.update(0.1)
    const before = p.organ.levelAt(p.idleAfter + 0.01)
    p.update(p.idleAfter + 0.01)
    assert.ok(p.idle, 'it never went idle')
    // Partway through the fade it should be partway down, not already gone.
    const half = p.organ.levelAt(p.idleAfter + 0.01 + p.idleFade / 2)
    assert.lt(half, before * 0.75, 'nothing faded')
    assert.gt(half, 0, 'it cut to silence instead of fading')
    assert.equal(p.organ.levelAt(p.idleAfter + 0.01 + p.idleFade), 0)
  })

  test('a key during the fade brings it straight back', async () => {
    // The last press is at 2.8s, so the fade runs 10.8s to 15.8s. Press at 14,
    // where it is most of the way down — pressing at 11 proves nothing,
    // because 0.2s into a five-second fade the level is still 96%.
    const data = await played(22, 3, { press: 14 })
    const before = band(data, 13.3, 14)
    const after = band(data, 14.3, 15)
    assert.gt(after, before * 1.5,
      `pressing mid-fade took it from ${before.toFixed(4)} to only ${after.toFixed(4)}`)
    assert.gt(band(data, 19, 21), 0.004, 'it kept fading out even though they came back')
  })

  test('a key after it has gone silent starts it up again', async () => {
    const data = await played(30, 3, { press: 24 })
    assert.lt(band(data, 20, 23), 1e-5, 'it never reached silence to begin with')
    assert.gt(band(data, 25, 27), 0.004, 'the keyboard was dead once the bed had faded')
  })

  test('the fade-in is much quicker than the fade-out', () => {
    // A key has to feel like it did something at once; leaving can be slow.
    const p = player()
    p.press(0)
    p.update(p.idleAfter + 0.01)
    const out = p.organ.fade.end - p.organ.fade.start
    p.press(p.idleAfter + 1)
    const back = p.organ.fade.end - p.organ.fade.start
    assert.gt(out, back * 4, `out ${out}s vs back ${back}s`)
  })

  test('interrupting a fade continues from where it got to, not from its target', () => {
    // Same bug class that once slammed a stolen voice to full volume: reading
    // the ramp's destination instead of its current value.
    const organ = new Organ(stubEngine())
    organ.start(0)
    organ.setLevel(0, 0, 4)
    const anchors = []
    const param = organ.out.gain
    const set = param.setValueAtTime.bind(param)
    param.setValueAtTime = (v, t) => { anchors.push(v); return set(v, t) }
    organ.setLevel(1, 2, 0.12)       // halfway down
    assert.equal(anchors.length, 1)
    assert.close(anchors[0], organ.level * 0.5, 1e-6,
      `anchored the fade-in at ${anchors[0]} rather than the halfway level`)
  })

  test('setLevel clamps, so a bad fraction cannot shout or invert the bed', () => {
    const organ = new Organ(stubEngine(), { level: 0.8 })
    organ.start(0)
    organ.setLevel(4, 0, 0.01)
    assert.close(organ.levelAt(1), 0.8, 1e-9, 'a fraction above 1 made it louder than full')
    organ.setLevel(-3, 2, 0.01)
    assert.close(organ.levelAt(3), 0, 1e-9, 'a negative fraction inverted the bed')
  })

  test('silence() hushes it without waiting for the idle timer', () => {
    const p = player()
    p.press(0)
    assert.gt(p.organ.levelAt(0.5), 0)
    p.silence(1)
    assert.equal(p.organ.levelAt(2), 0)
    assert.ok(p.idle)
  })

  test('a restart brings the bed back from a hushed state', () => {
    const p = player()
    p.press(0)
    p.silence(1)
    p.reset(2)
    p.press(3)
    assert.gt(p.organ.levelAt(4), 0, 'the organ stayed hushed through a restart')
  })
})
