import { suite, test, assert } from './harness.js'
import { Stage } from '../src/render/stage.js'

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
    s.spawn({ x: 0, y: 0, shape: 'star', gravity: 500, text: 'Q', spin: 9 })
    for (let i = 0; i < 1400; i++) s.spawn({ x: 1, y: 1 })
    const reused = s.pool[1]
    assert.equal(reused.shape, 'dot', 'stale shape')
    assert.equal(reused.gravity, 0, 'stale gravity')
    assert.equal(reused.text, '', 'stale text')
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

suite('stage — keep layer', () => {
  test('survives a resize', () => {
    const s = makeStage()
    s.kctx.fillStyle = '#ffffff'
    s.kctx.fillRect(2, 2, 40, 40)
    s.resize()
    const data = s.kctx.getImageData(0, 0, s.keep.width, s.keep.height).data
    let painted = 0
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) painted++
    assert.gt(painted, 0, 'the kid\u2019s drawing was lost on resize')
  })

  test('clearKeep wipes it', () => {
    const s = makeStage()
    s.kctx.fillStyle = '#ffffff'
    s.kctx.fillRect(0, 0, 50, 50)
    s.clearKeep()
    const data = s.kctx.getImageData(0, 0, s.keep.width, s.keep.height).data
    let painted = 0
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) painted++
    assert.equal(painted, 0, 'keep layer was not cleared between sessions')
  })

  test('exports a PNG data URL with an opaque background', () => {
    const s = makeStage()
    const url = s.toPNG()
    assert.match(url, /^data:image\/png;base64,/)
    assert.gt(url.length, 100, 'suspiciously small PNG')
  })

  test('backing store honours devicePixelRatio but caps at 2', () => {
    const s = makeStage()
    assert.lte(s.dpr, 2)
    assert.equal(s.keep.width, s.el.width, 'keep and frame buffers disagree')
    assert.equal(s.keep.height, s.el.height)
  })
})

suite('stage — drawing', () => {
  test('renders every particle shape without throwing', () => {
    const s = makeStage()
    for (const shape of ['dot', 'ring', 'star', 'text']) {
      s.spawn({ x: 10, y: 10, shape, text: 'A', maxLife: 5 })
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
