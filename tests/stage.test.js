import { suite, test, assert } from './harness.js'
import { MAX_PIXELS, Stage, densityFor } from '../src/render/stage.js'
import { resolveKey } from '../src/input/keys.js'

const makeStage = () => new Stage(document.createElement('canvas'))
const aliveCount = (s) => s.pool.filter((p) => p.alive).length

suite('stage — particle pool', () => {
  test('is hard-bounded no matter how hard the keyboard is mashed', () => {
    const s = makeStage()
    for (let i = 0; i < 20000; i++) s.spawn({ x: 1, y: 1, maxLife: 999 })
    assert.lte(aliveCount(s), s.pool.length, 'alive particles exceeded the pool')
    assert.equal(s.pool.length, 1400, 'pool was allowed to grow')
  })

  test('recycles the oldest slot instead of allocating', () => {
    const s = makeStage()
    const first = s.spawn({ x: 0, y: 0 })
    for (let i = 0; i < 1399; i++) s.spawn({ x: i, y: i })
    const wrapped = s.spawn({ x: 42, y: 43 })
    assert.equal(wrapped, first, 'ring buffer did not wrap onto the same object')
    assert.equal(wrapped.x, 42)
  })

  test('applies defaults to every unspecified field', () => {
    const p = makeStage().spawn({ x: 5, y: 6 })
    assert.equal(p.alive, true)
    assert.equal(p.vx, 0)
    assert.equal(p.gravity, 0)
    assert.equal(p.shape, 'dot')
    assert.equal(p.life, p.maxLife, 'life should start full')
  })

  test('a reused slot does not inherit the previous particle\u2019s state', () => {
    const s = makeStage()
    s.spawn({ x: 0, y: 0, shape: 'star', gravity: 500, spin: 9 })
    for (let i = 0; i < 1400; i++) s.spawn({ x: 1, y: 1 })
    const reused = s.pool[1]
    assert.equal(reused.shape, 'dot', 'stale shape')
    assert.equal(reused.gravity, 0, 'stale gravity')
    assert.equal(reused.spin, 0, 'stale spin')
  })
})

suite('stage — physics step', () => {
  test('ages particles and retires them at zero life', () => {
    const s = makeStage()
    const p = s.spawn({ x: 0, y: 0, maxLife: 0.1 })
    s.step(0.05)
    assert.ok(p.alive, 'died early')
    s.step(0.08)
    assert.notOk(p.alive, 'should have expired')
  })

  test('gravity pulls velocity downward', () => {
    const s = makeStage()
    const p = s.spawn({ x: 0, y: 0, vy: 0, gravity: 100, maxLife: 10 })
    s.step(0.1)
    assert.gt(p.vy, 0, 'gravity did not accelerate the particle')
  })

  test('velocity is damped rather than perpetual', () => {
    const s = makeStage()
    const p = s.spawn({ x: 0, y: 0, vx: 100, maxLife: 10 })
    s.step(0.1)
    assert.lt(p.vx, 100, 'no drag applied')
    assert.gt(p.vx, 0, 'over-damped into reverse')
  })

  test('dead particles are skipped, not mutated', () => {
    const s = makeStage()
    const p = s.spawn({ x: 7, y: 7, vx: 50, maxLife: 0.01 })
    s.step(1)
    const x = p.x
    s.step(1)
    assert.equal(p.x, x, 'a dead particle kept moving')
  })
})

suite('stage — the picture', () => {
  test('exports a PNG data URL', () => {
    const url = makeStage().toPNG()
    assert.match(url, /^data:image\/png;base64,/)
    assert.gt(url.length, 100, 'suspiciously small PNG')
  })

  test('live effects never get into it', () => {
    const s = makeStage()
    const before = s.toPNG()
    for (let i = 0; i < 40; i++) s.spawn({ x: i * 9, y: 40, size: 30, maxLife: 5 })
    s.step(0.01)
    s.draw()
    assert.ok(s.toPNG() === before, 'a particle was saved with the picture')
  })

  test('leaving fullscreen and coming back costs the picture nothing', () => {
    // Pausing shrinks the window and resuming grows it.
    const real = ['innerWidth', 'innerHeight'].map((k) => [k, Object.getOwnPropertyDescriptor(window, k)])
    const size = (w, h) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: w })
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: h })
    }
    try {
      size(800, 500)
      const s = makeStage()
      for (const code of ['KeyA', 'KeyA', 'KeyA', 'KeyP', 'Space']) {
        s.garden.press(resolveKey(new KeyboardEvent('keydown', { code, key: code.slice(-1) })))
      }
      s.garden.click(300, 200)
      for (let i = 0; i < 30; i++) s.garden.trail(100 + i * 20, 120)
      const before = s.toPNG()
      const revision = s.revision
      for (let i = 0; i < 3; i++) {
        size(640, 300)
        s.resize()
        assert.ok(s.toPNG() !== before)
        size(800, 500)
        s.resize()
      }
      assert.ok(s.toPNG() === before, 'the picture came back different')
      assert.equal(s.revision, revision, 'a resize counted as a new picture')
    } finally {
      for (const [k, d] of real) Object.defineProperty(window, k, d)
    }
  })

  test('backing store honours devicePixelRatio but caps at 2', () => {
    const s = makeStage()
    assert.lte(s.dpr, 2)
    assert.equal(s.keep.width, s.el.width, 'keep and frame buffers disagree')
    assert.equal(s.keep.height, s.el.height)
  })
})

suite('stage — not working for nothing', () => {
  /** Runs the real loop by hand and counts the frames it actually draws. */
  function looped() {
    const s = makeStage()
    let look = ''
    const real = window.requestAnimationFrame
    let next = null
    let drawn = 0
    const draw = s.draw.bind(s)
    s.draw = () => { drawn++; draw() }
    let now = performance.now()
    window.requestAnimationFrame = (cb) => { next = cb; return 1 }
    s.start(() => {}, () => {}, () => look)
    return {
      s,
      look: (v) => { look = v },
      frames(n) {
        drawn = 0
        for (let i = 0; i < n; i++) next(now += 16)
        return drawn
      },
      close: () => { window.requestAnimationFrame = real },
    }
  }

  test('a screen where nothing changes is drawn once', () => {
    const t = looped()
    try {
      assert.equal(t.frames(1), 1, 'the first frame never came')
      assert.equal(t.frames(120), 0, 'it is redrawing an identical screen')
    } finally {
      t.close()
    }
  })

  test('everything that shows is drawn: keys, trails, effects, cursor, resize', () => {
    const t = looped()
    try {
      t.frames(5)
      const wakes = (what, act) => {
        act()
        assert.gte(t.frames(3), 1, `${what} was never drawn`)
        t.frames(60)
        assert.equal(t.frames(30), 0, `it never settled after ${what}`)
      }
      wakes('a key', () => t.s.garden.press(resolveKey(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a' }))))
      wakes('its glow', () => t.s.garden.press(resolveKey(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a' }))))
      wakes('a trail', () => t.s.garden.trail(200, 200))
      wakes('an effect', () => t.s.spawn({ x: 9, y: 9, maxLife: 0.2 }))
      wakes('the cursor', () => t.look('moved'))
      wakes('a resize', () => t.s.resize())
      wakes('a new picture', () => t.s.show(t.s.bouquet, { letter: 'A' }))
      wakes('a flower opening', () => t.s.bouquet.grow())
    } finally {
      t.close()
    }
  })

  test('the last trace of an effect is wiped away', () => {
    const t = looped()
    try {
      t.frames(3)
      const read = () => t.s.ctx.getImageData(0, 0, 80, 80).data.join()
      const clean = read()
      t.s.spawn({ x: 20, y: 20, size: 30, maxLife: 0.1 })
      t.frames(2)
      assert.ok(read() !== clean, 'the effect was never visible')
      t.frames(20)
      assert.ok(read() === clean, 'a ghost of it was left behind')
    } finally {
      t.close()
    }
  })

  test('very large screens stop at the limit, ordinary ones stay sharp', () => {
    assert.equal(densityFor(1440, 900, 2), 2)
    assert.equal(densityFor(1920, 1080, 2), 2)
    assert.equal(densityFor(390, 844, 3), 2)
    assert.equal(densityFor(2560, 1440, 1), 1)
    const big = densityFor(2560, 1440, 2)
    assert.inRange(big, 1.4, 1.6)
    assert.lte(2560 * 1440 * big * big, MAX_PIXELS + 1)
    assert.equal(densityFor(5120, 2880, 1), 1, 'drawn smaller than the window')
  })
})

suite('stage — drawing', () => {
  test('renders every particle shape without throwing', () => {
    const s = makeStage()
    for (const shape of ['dot', 'ring', 'star']) {
      s.spawn({ x: 10, y: 10, shape, maxLife: 5 })
    }
    s.draw()
    assert.ok(true)
  })

  test('a full pool draws in one frame', () => {
    const s = makeStage()
    for (let i = 0; i < 1400; i++) {
      s.spawn({ x: Math.random() * s.w, y: Math.random() * s.h, maxLife: 5, shape: 'star' })
    }
    s.draw()
    assert.equal(aliveCount(s), 1400)
  })
})
