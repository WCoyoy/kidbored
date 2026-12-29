import { suite, test, assert, spy } from './harness.js'
import { Music, LAP_GAP } from '../src/music/music.js'
import { Groove } from '../src/music/groove.js'
import { Silent } from '../src/music/silent.js'
import { Backing, JOINS } from '../src/audio/backing.js'
import { arcCeiling, bandIntensity } from '../src/music/layer.js'
import { validateSong } from '../src/music/song.js'
import { greensleeves } from '../src/music/songs/greensleeves.js'
import { chord } from '../src/music/chords.js'

/** Four notes long, so a lap finishes inside a test rather than in a minute. */
const tiny = {
  id: 'tiny', title: 'Tiny', key: 'Am', eighth: 0.25, meter: 4,
  scale: [0, 2, 4, 5, 7, 8, 9, 11],
  sections: { A: { chords: ['Am', 'G'], melody: [[69, 2], [71, 2], [72, 2], [67, 2]] } },
  form: ['A'],
}

function stubEngine() {
  const ctx = new OfflineAudioContext(1, 44100, 44100)
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  dry.connect(ctx.destination)
  wet.connect(ctx.destination)
  return {
    ctx, destinationPair: [dry, wet],
    playFreq: spy(), fanfare: spy(), playNote: spy(), thump: spy(),
  }
}

const music = (over = {}) => new Music(stubEngine(), greensleeves, over)

suite('the arc — the band has somewhere to get to', () => {
  test('the test song is itself valid', () => {
    assert.deepEqual(validateSong(tiny), [])
  })

  test('how much band is available grows with the song, and is clamped', () => {
    assert.close(arcCeiling(0), 0.3, 1e-9)
    assert.close(arcCeiling(1), 1, 1e-9)
    assert.equal(arcCeiling(-5), arcCeiling(0))
    assert.equal(arcCeiling(9), arcCeiling(1))
    let last = -1
    for (let p = 0; p <= 1.0001; p += 0.02) {
      assert.gt(arcCeiling(p), last)
      last = arcCeiling(p)
    }
  })

  test('playing harder always does something, at any point in the song', () => {
    for (const p of [0, 0.3, 0.7, 1]) {
      assert.gt(bandIntensity(p, 1), bandIntensity(p, 0.5), `no response at progress ${p}`)
      assert.gt(bandIntensity(p, 0.5), bandIntensity(p, 0), `no response at progress ${p}`)
    }
  })

  test('the same hard playing is bigger at the end than at the start', () => {
    // The whole point. Press density is a level, not a journey: it rises and
    // falls and leaves nothing behind. Getting through the song does.
    assert.gt(bandIntensity(1, 1), bandIntensity(0, 1) * 2.5,
      'playing hard at the end is no bigger than playing hard at the start')
  })

  test('an earlier attempt at this does not come back', () => {
    // The arc was first written as a floor UNDER press density. A child
    // playing normally pins the swell within seconds, so the floor was never
    // the larger of the two and the build was invisible to them.
    const floored = (p, swell) => Math.max(swell, 0.08 + 0.6 * p)
    assert.equal(floored(0, 1), floored(1, 1), 'the old model, for comparison')
    assert.gt(bandIntensity(1, 1), bandIntensity(0, 1),
      'intensity is being masked by swell again')
  })

  test('easing off thins the band rather than dropping it', () => {
    const b = new Backing(stubEngine())
    b.setIntensity(bandIntensity(1, 1))
    assert.equal(b.layerCount, 3)
    b.setIntensity(bandIntensity(1, 0))
    assert.gt(b.layerCount, 0, 'the band vanished the moment they eased off')
  })

  test('nothing is playing before they have done anything', () => {
    const b = new Backing(stubEngine())
    b.setIntensity(bandIntensity(0, 0))
    assert.equal(b.layerCount, 0, 'the band was already going at the very start')
  })

  test('the band really does fill out over a session of steady playing', () => {
    const m = music()
    const b = new Backing(stubEngine())
    b.setIntensity(m.intensity)
    const seen = [b.layerCount]
    let t = 0
    for (let i = 0; i < 2000 && m.progress < 0.99; i++) {
      m.press(null, t)
      t += 0.21
      b.setIntensity(m.intensity)
      seen.push(b.layerCount)
    }
    assert.equal(seen[0], 0, `started with ${seen[0]} instruments already playing`)
    assert.equal(seen[1], 0, 'one keypress brought the whole band in')
    assert.equal(seen[seen.length - 1], 3, 'never reached the full band')
    let last = 0
    for (const n of seen) {
      assert.gte(n, last, 'the band thinned out while they kept playing')
      last = n
    }
  })
})

suite('music — one keypress, one musical event', () => {
  test('in press mode the key is the tune, with no voice doubled over it', () => {
    const m = music({ mode: 'press' })
    const note = m.press({ noteIndex: 4, isSpace: false }, 0)
    assert.ok(note, 'the key did not advance the melody')
    assert.equal(m.engine.playFreq.count(), 0, 'a second voice played over the melody')
  })

  test('in free play the key is the child\u2019s own part, not the tune', () => {
    const m = music({ mode: 'time' })
    const note = m.press({ noteIndex: 4, isSpace: false }, 0)
    assert.equal(note, null, 'a key shoved the melody along in free play')
    assert.equal(m.engine.playFreq.count(), 1, 'the key made no sound of its own')
  })

  test('space does not get a pitched voice on top of its thump', () => {
    const m = music({ mode: 'time' })
    m.press({ noteIndex: 0, isSpace: true }, 0)
    assert.equal(m.engine.playFreq.count(), 0)
  })

  test('the mouse improvises without taking the melody with it', () => {
    const m = music({ mode: 'press' })
    const before = m.player.noteCursor
    m.improvise(9, 0)
    assert.equal(m.player.noteCursor, before, 'a click dragged the melody forward')
    assert.equal(m.engine.playFreq.count(), 1, 'the click made no sound')
    assert.gt(m.player.swell, 0, 'the click did not keep the harmony alive')
  })

  test('the band plays the chord the song is on, not one of its own', () => {
    const m = music({ mode: 'press' })
    for (let i = 0; i < 40; i++) m.press(null, i * 0.21)
    assert.equal(m.backing.root, chord(m.player.chordNow()).root)
  })

  test('wandering off silences the band as well as the organ', () => {
    const m = music({ mode: 'press' })
    m.press(null, 0)
    m.update(1)
    assert.gt(m.intensity, 0)
    m.update(m.player.idleAfter + 2)
    assert.ok(m.player.idle)
    assert.equal(m.intensity, 0, 'the band kept grooving to an empty room')
  })
})

suite('music — the song arrives, and then goes round again', () => {
  const short = (over = {}) => new Music(stubEngine(), tiny, over)

  test('finishing is announced exactly once', () => {
    const onFinish = spy()
    const m = short({ onFinish })
    for (let i = 0; i < 6; i++) m.press(null, i * 0.21)
    assert.equal(onFinish.count(), 1, `announced ${onFinish.count()} times`)
    assert.equal(m.engine.fanfare.count(), 1, 'no arrival was played')
  })

  test('a finished lap starts again, so the tune is not spent', () => {
    // The song is about two hundred notes; a determined masher reaches the
    // end well inside a minute, and a session that then had no melody left
    // would take it away exactly when they showed they wanted it.
    const m = short()
    let t = 0
    for (let i = 0; i < 6; i++) { m.press(null, t); t += 0.21 }
    assert.close(m.progress, 1, 1e-9)
    assert.equal(m.laps, 0)

    m.update(t + LAP_GAP + 0.1)
    assert.equal(m.laps, 1, 'the song never came round again')
    assert.lt(m.progress, 0.5, 'the new lap did not start from the top')
  })

  test('the new lap keeps the room they have already built', () => {
    const m = short()
    let t = 0
    for (let i = 0; i < 6; i++) { m.press(null, t); t += 0.21 }
    const swell = m.player.swell
    m.update(t + LAP_GAP + 0.1)
    assert.close(m.player.swell, swell, 0.3, 'a new lap dropped the organ back to nothing')
  })

  test('the arrival is allowed to ring before the next lap', () => {
    const m = short()
    let t = 0
    for (let i = 0; i < 6; i++) { m.press(null, t); t += 0.21 }
    m.update(t + LAP_GAP * 0.5)
    assert.equal(m.laps, 0, 'the next lap trampled the ending')
  })

  test('each lap builds again from sparse', () => {
    const m = short()
    let t = 0
    for (let i = 0; i < 6; i++) { m.press(null, t); t += 0.21 }
    const atEnd = m.intensity
    m.update(t + LAP_GAP + 0.1)
    assert.lt(m.intensity, atEnd * 0.75,
      'the second lap opened at full size, so it has nowhere to build to')
  })
})

suite('music — pausing and restarting', () => {
  test('silence stops the band and hushes the organ', () => {
    const m = music()
    m.press(null, 0)
    m.start()
    m.silence(1)
    assert.equal(m.backing.intensity, 0)
    assert.equal(m.backing.timer, null, 'the scheduler kept running behind the pause screen')
    assert.equal(m.player.organ.levelAt(3), 0, 'the organ droned on under the overlay')
  })

  test('reset returns a session to the beginning', () => {
    const m = music()
    for (let i = 0; i < 30; i++) m.press(null, i * 0.2)
    m.reset(10)
    assert.equal(m.player.swell, 0)
    assert.equal(m.backing.intensity, 0)
    assert.equal(m.progress, 0)
    assert.equal(m.intensity, 0, 'a restarted session would open with the band already going')
  })
})

suite('the groove — the original music, as its own choice', () => {
  const groove = (over = {}) => new Groove(stubEngine(), over)

  test('a key rings the bell it always did', () => {
    const g = groove()
    g.press({ noteIndex: 7, isSpace: false }, 0)
    assert.equal(g.engine.playNote.count(), 1, 'the key made no sound')
    assert.equal(g.engine.playNote.calls[0][0], 7, 'the key lost its pitch')
  })

  test('space still thumps', () => {
    const g = groove()
    g.press({ noteIndex: 0, isSpace: true }, 0)
    assert.equal(g.engine.thump.count(), 1)
    assert.equal(g.engine.playNote.count(), 0, 'space got a pitch as well as a thump')
  })

  test('it runs its own loop and its own pad', () => {
    const g = groove()
    assert.ok(g.backing.standalone, 'the groove is not standing alone')
    g.backing.setIntensity(1)
    assert.gt(g.backing.levels().pad, 0, 'the original pad is missing')
  })

  test('nothing plays before a key is touched', () => {
    const g = groove({ arcSource: () => 1 })
    assert.equal(g.intensity, 0)
  })

  test('it builds across a scene, not just with how hard they play', () => {
    // With no song to measure, the destination is the one the app already
    // had: the garden being grown. Each scene is a build, and the celebration
    // at the end of it is an arrival.
    let progress = 0
    const g = groove({ arcSource: () => progress })
    let t = 0
    for (let i = 0; i < 20; i++) { g.press(null, t); t += 0.21 }
    const early = g.intensity
    progress = 1
    g.update(t)
    assert.gt(g.intensity, early * 1.8,
      `the same playing gave ${early.toFixed(2)} early and ${g.intensity.toFixed(2)} at the end of a scene`)
  })

  test('playing harder still does something at any point in a scene', () => {
    let progress = 0.5
    const gentle = groove({ arcSource: () => progress })
    const hard = groove({ arcSource: () => progress })
    let t = 0
    for (let i = 0; i < 30; i++) { gentle.press(null, t); t += 1.0 }
    let u = 0
    for (let i = 0; i < 30; i++) { hard.press(null, u); u += 0.21 }
    gentle.update(t)
    hard.update(u)
    assert.gt(hard.intensity, gentle.intensity, 'hard and gentle playing sound the same')
  })

  test('it fades out when nobody is playing, and comes back', () => {
    const g = groove({ arcSource: () => 1 })
    g.press(null, 0)
    g.update(1)
    assert.gt(g.intensity, 0)
    g.update(g.idleAfter + 2)
    assert.ok(g.idle, 'it never went idle')
    assert.equal(g.intensity, 0, 'the band grooved on to an empty room')
    g.press(null, g.idleAfter + 3)
    assert.notOk(g.idle)
    assert.gt(g.intensity, 0, 'a key did not bring it back')
  })

  test('it recedes toward its floor rather than to nothing while they pause', () => {
    const g = groove({ arcSource: () => 1 })
    let t = 0
    for (let i = 0; i < 30; i++) { g.press(null, t); t += 0.21 }
    const peak = g.swell
    g.update(t + 5)
    assert.lt(g.swell, peak * 0.8, 'it never eases off')
    assert.gt(g.swell, 0, 'it dropped straight out')
  })

  test('a slap builds more than the same keys poked separately', () => {
    const slap = groove()
    for (let i = 0; i < 5; i++) slap.press(null, i * 0.004)
    const pokes = groove()
    for (let i = 0; i < 5; i++) pokes.press(null, i * 0.4)
    assert.gt(slap.swell, pokes.swell * 1.4, 'the gesture is not being read')
  })

  test('silence and reset behave like the song\u2019s', () => {
    const g = groove({ arcSource: () => 1 })
    g.start()
    g.press(null, 0)
    g.silence()
    assert.equal(g.backing.intensity, 0)
    assert.equal(g.backing.timer, null, 'the scheduler kept running behind the pause screen')

    g.reset(5)
    assert.equal(g.swell, 0)
    assert.equal(g.intensity, 0, 'a restarted session would open with the band going')
  })

  test('it survives having no sense of destination at all', () => {
    const g = groove()
    g.press(null, 0)
    assert.equal(g.progress, 1, 'with no arc source it should simply play full')
    assert.gt(g.intensity, 0)
  })
})

suite('silence — the null object has to keep up', () => {
  // A missing method here is a crash in a parent's session, and nothing else
  // would catch it: the modes call whichever music they were handed.
  const USED_BY_THE_APP = [
    'press', 'improvise', 'update', 'start', 'stop', 'reset', 'silence',
  ]

  test('it answers everything the app asks of the music', () => {
    const s = new Silent()
    for (const name of USED_BY_THE_APP) {
      assert.equal(typeof s[name], 'function', `Silent has no ${name}()`)
    }
    for (const name of ['intensity', 'progress', 'laps']) {
      assert.equal(typeof s[name], 'number', `Silent has no ${name}`)
    }
  })

  test('the real music answers the same things, so the set is honest', () => {
    for (const real of [new Music(stubEngine(), greensleeves), new Groove(stubEngine())]) {
      for (const name of USED_BY_THE_APP) {
        assert.equal(typeof real[name], 'function',
          `${real.constructor.name} has no ${name}() — the Silent interface is out of date`)
      }
    }
  })

  test('calling any of it makes nothing and throws nothing', () => {
    const s = new Silent()
    assert.equal(s.press({ noteIndex: 3, isSpace: false }), null)
    s.improvise(4)
    s.update()
    s.start()
    s.stop()
    s.reset()
    s.silence()
    assert.equal(s.intensity, 0)
  })
})
