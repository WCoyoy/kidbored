import { suite, test, assert, delay } from './harness.js'
import { swatches } from '../src/modes/letters.js'

/**
 * Loads the real index.html in an iframe and plays it.
 *
 * Every other test here exercises a module. Nothing has ever exercised the
 * app: main.js is wired to specific element ids, and a typo in one of them
 * would leave the whole thing dead on open while every unit test stayed
 * green. check-static.py compares the ids to the markup, but it cannot say
 * whether pressing Start actually starts anything.
 *
 * Fullscreen and pointer lock will be refused in a headless iframe. That is
 * the point as much as a limitation: engage() is supposed to degrade rather
 * than throw, and this is the only test that proves it in situ.
 */
async function openApp() {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:absolute;left:-10000px;width:900px;height:600px'
  frame.src = '/index.html'
  const loaded = new Promise((resolve) => { frame.onload = resolve })
  document.body.appendChild(frame)
  await loaded

  const errors = []
  frame.contentWindow.addEventListener('error', (e) => errors.push(e.message))
  frame.contentWindow.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)))
  // Modules are deferred, so main.js may still be running at onload.
  await delay(260)

  /**
   * Pixels of the PICTURE that are no longer empty sky — what the child has
   * actually made.
   *
   * Counting them on the visible canvas was useless: drawCursor paints a glow
   * every frame, so "something is drawn" was true before a single key was
   * ever pressed. Only the garden ever writes to this one.
   */
  const painted = () => {
    const garden = frame.contentWindow.kidbored?.mode?.ctx?.stage?.garden
    if (!garden) return 0
    const read = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    const now = read(garden.canvas)
    const empty = read(garden.sky)
    let changed = 0
    for (let i = 0; i < now.length; i += 4) if (Math.abs(now[i] - empty[i]) > 12) changed++
    return changed
  }

  /** Mean relative luminance of a patch of the visible canvas. */
  const lumOf = (fx, fy, fw, fh) => {
    const canvas = frame.contentDocument.querySelector('#stage')
    const ctx = canvas.getContext('2d')
    const d = ctx.getImageData(
      Math.round(canvas.width * fx), Math.round(canvas.height * fy),
      Math.round(canvas.width * fw), Math.round(canvas.height * fh),
    ).data
    let sum = 0
    let n = 0
    for (let i = 0; i < d.length; i += 4) {
      sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      n++
    }
    return sum / n
  }
  const contrast = (a, b) => (a + 0.05) / (b + 0.05)

  const win = frame.contentWindow
  const doc = frame.contentDocument
  return {
    win, doc, errors, frame, painted, lumOf, contrast,
    $: (sel) => doc.querySelector(sel),
    key: (code, key) => win.dispatchEvent(new win.KeyboardEvent('keydown', { code, key, bubbles: true })),
    close: () => frame.remove(),
  }
}

suite('the app itself — does it open', () => {
  test('index.html loads and wires up its start screen without throwing', async () => {
    const app = await openApp()
    try {
      assert.deepEqual(app.errors, [], `the app threw on load: ${app.errors.join('; ')}`)
      assert.ok(app.$('#go'), 'no start button')
      assert.ok(app.$('#stage'), 'no canvas')
      assert.notOk(app.$('#start').hidden, 'the start screen was not showing')
      assert.ok(app.$('#lock-note').textContent.length > 0, 'the parent was told nothing about locking')
    } finally {
      app.close()
    }
  })

  test('clearing a custom timer shows the ten-minute default again', async () => {
    const app = await openApp()
    try {
      const input = app.$('#custom-min')
      const selected = () => app.$('#timer-choices [aria-pressed="true"]')
      input.value = '12'
      input.dispatchEvent(new app.win.Event('input'))
      assert.notOk(selected())
      input.value = ''
      input.dispatchEvent(new app.win.Event('input'))
      assert.equal(selected().dataset.min, '10')
    } finally {
      app.close()
    }
  })

  test('the canvas is sized to the window rather than left at zero', async () => {
    const app = await openApp()
    try {
      const canvas = app.$('#stage')
      assert.gt(canvas.width, 0, 'the stage has no pixels, so nothing could ever be drawn')
      assert.gt(canvas.height, 0)
    } finally {
      app.close()
    }
  })
})

suite('the app itself — does it play', () => {
  test('pressing Start begins a session, even with fullscreen refused', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      assert.deepEqual(app.errors, [], `starting threw: ${app.errors.join('; ')}`)
      assert.ok(app.$('#start').hidden, 'the start screen never went away')
      assert.notOk(app.doc.body.classList.contains('idle'), 'the session never became playable')
    } finally {
      app.close()
    }
  })

  test('keys paint on the canvas and the music follows', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      assert.equal(app.painted(), 0, 'the session started with paint already on it')

      for (const code of ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'Digit1', 'Space']) {
        app.key(code, code === 'Space' ? ' ' : code.slice(-1).toLowerCase())
        await delay(40)
      }
      await delay(220)

      assert.deepEqual(app.errors, [], `playing threw: ${app.errors.join('; ')}`)
      assert.gt(app.painted(), 0, 'eight keypresses painted nothing at all')
    } finally {
      app.close()
    }
  })

  test('the original groove is selectable and plays', async () => {
    const app = await openApp()
    try {
      app.$('#music-choices [data-music="groove"]').click()
      app.$('#go').click()
      await delay(420)
      for (const code of ['KeyA', 'KeyS', 'KeyD', 'Space']) {
        app.key(code, code === 'Space' ? ' ' : code.slice(-1).toLowerCase())
        await delay(60)
      }
      await delay(200)
      assert.deepEqual(app.errors, [], `the groove threw: ${app.errors.join('; ')}`)
      assert.ok(app.$('#start').hidden, 'the session never started')
    } finally {
      app.close()
    }
  })

  test('the groove is wired to the scene it is building toward', async () => {
    // The one line connecting them is glue, and glue is exactly what no unit
    // test can see: without this the groove would play, sound fine, and
    // silently never build toward anything.
    const app = await openApp()
    try {
      app.$('#music-choices [data-music="groove"]').click()
      app.$('#go').click()
      await delay(420)

      const { music, mode } = app.win.kidbored
      assert.ok(music, 'no music was built')
      app.key('KeyA', 'a')
      await delay(60)
      const early = music.intensity
      assert.gt(early, 0, 'the groove never started')

      // Walk the mode most of the way to its next celebration, which is what
      // the groove is supposed to be building toward.
      while (mode.progress < 0.9) mode.presses++
      music.update()
      assert.gt(music.intensity, early,
        'the groove does not grow as the scene fills in — its arc is unwired')
    } finally {
      app.close()
    }
  })

  test('the song mode is not given the groove\u2019s arc by mistake', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      const { music } = app.win.kidbored
      assert.notOk('arcSource' in music, 'the song is taking its arc from the scene, not the song')
    } finally {
      app.close()
    }
  })

  test('Quiet really is quiet, however much they play', async () => {
    // It used to skip start() only, while the modes went on calling press()
    // for every key — so the melody and the organ played anyway.
    const app = await openApp()
    try {
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(420)
      for (const code of ['KeyA', 'KeyS', 'KeyD', 'KeyF']) {
        app.key(code, code.slice(-1).toLowerCase())
        await delay(50)
      }
      await delay(150)
      const { music } = app.win.kidbored
      assert.ok(music.silent, 'Quiet built something that can make a sound')
      assert.equal(music.intensity, 0)
      assert.deepEqual(app.errors, [], `quiet mode threw: ${app.errors.join('; ')}`)
      assert.ok(app.$('#start').hidden)
      // The point of Quiet is the picture, so that still has to happen.
      assert.gt(app.painted(), 0, 'Quiet painted nothing either')
    } finally {
      app.close()
    }
  })

  test('the preschool letter is on the screen, clear of everything painted', async () => {
    // It once never was: painted and erased every frame. Then it was, at
    // 1.8:1, underneath the painting. Ask the page what is actually on top.
    const app = await openApp()
    try {
      const card = app.$('#prompt')
      assert.ok(card.hidden, 'the prompt was showing on the start screen')
      app.$('#age-choices [data-age="preschool"]').click()
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(520)

      const { mode } = app.win.kidbored
      const letter = app.$('#prompt-letter')
      assert.notOk(card.hidden, 'there is no prompt')
      assert.equal(letter.textContent, mode.target)

      const height = app.win.innerHeight
      const box = card.getBoundingClientRect()
      assert.gt(box.width, 0, 'the prompt has no size')
      assert.gt(box.top, 0)
      assert.lt(box.bottom, height * 0.2, 'the prompt reaches down into the keys')

      const lum = (color) => {
        const [r, g, b] = color.match(/\d+/g).map((v) => {
          const c = v / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const style = app.win.getComputedStyle(letter)
      const ratio = app.contrast(lum(style.backgroundColor), lum(style.color))
      assert.gt(ratio, 7, `the letter is only ${ratio.toFixed(1)}:1 on its key`)

      // Finding it: the same letter, marked, and then a different one.
      const was = mode.target
      app.key('Key' + was, was.toLowerCase())
      await delay(200)
      const { garden } = mode.ctx.stage
      assert.equal(garden.plants.get('Key' + was).label, was, 'its flower does not carry the letter')
      assert.equal(letter.textContent, was, 'the found letter vanished at once')
      assert.ok(card.classList.contains('found'), 'nothing marked it as found')
      await delay(900)
      assert.ok(letter.textContent !== was, 'the next letter never came')
      assert.notOk(card.classList.contains('found'))

      app.doc.dispatchEvent(new app.win.Event('fullscreenchange'))
      await delay(120)
      assert.ok(card.hidden, 'the prompt is still up over the pause screen')
      assert.deepEqual(app.errors, [])
    } finally {
      app.close()
    }
  })

  test('toddlers are not asked to find anything', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      assert.equal(app.win.kidbored.phase, 'playing')
      assert.ok(app.$('#prompt').hidden)
    } finally {
      app.close()
    }
  })

  test('the mouse glow follows the pointer and can be seen', async () => {
    // Same bug: drawn during update(), erased by the stage's own clear.
    const app = await openApp()
    try {
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(420)

      // In CSS pixels, against the canvas's own size — the iframe is not the
      // 1440x900 the screenshots use, and a hardcoded point lands off-stage
      // where the cursor is clamped to the edge.
      const canvas = app.$('#stage')
      const at = { x: canvas.clientWidth * 0.3, y: canvas.clientHeight * 0.6 }
      app.win.dispatchEvent(new app.win.PointerEvent('pointermove', {
        clientX: at.x, clientY: at.y, bubbles: true,
      }))
      await delay(140)

      const under = app.lumOf(0.3 - 0.035, 0.6 - 0.05, 0.07, 0.1)
      const away = app.lumOf(0.75, 0.08, 0.07, 0.1)
      assert.gt(app.contrast(under, away), 1.3,
        `no glow under the pointer: ${app.contrast(under, away).toFixed(2)}:1`)
    } finally {
      app.close()
    }
  })

  test('Escape is left alone so a parent can always get out', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      const esc = new app.win.KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', cancelable: true })
      app.win.dispatchEvent(esc)
      assert.notOk(esc.defaultPrevented, 'Escape was swallowed — the parent escape hatch is gone')
    } finally {
      app.close()
    }
  })

  test('an ordinary key is swallowed so it cannot reach the browser', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      const k = new app.win.KeyboardEvent('keydown', { code: 'KeyA', key: 'a', cancelable: true })
      app.win.dispatchEvent(k)
      assert.ok(k.defaultPrevented, 'keys are reaching the browser underneath')
    } finally {
      app.close()
    }
  })
})

/**
 * Headless Chrome refuses pointer lock, so stand in for the browser's half of
 * it: grant every request and announce every change. What is being tested is
 * ours, which is when the app asks for the lock and when it lets go.
 */
function grantPointerLock(app) {
  const { win, doc } = app
  const state = { held: null, requests: 0 }
  const change = (el) => {
    state.held = el
    doc.dispatchEvent(new win.Event('pointerlockchange'))
  }
  Object.defineProperty(doc, 'pointerLockElement', { configurable: true, get: () => state.held })
  win.Element.prototype.requestPointerLock = function () {
    state.requests++
    change(this)
    return Promise.resolve()
  }
  doc.exitPointerLock = () => change(null)
  state.drop = () => change(null)
  return state
}

/** Take over the frame clock and run the session's timer out in one go. */
async function runOut(app) {
  let frame = null
  app.win.requestAnimationFrame = (cb) => { frame = cb; return 1 }
  await delay(80)
  assert.ok(frame, 'never caught the main loop')
  app.win.kidbored.mode.ctx.stage.draw = () => {}
  let now = app.win.performance.now()
  for (let i = 0; i < 1400 && app.win.kidbored.phase === 'playing'; i++) frame(now += 50)
}

/** Longer than the 1.4s the app waits before asking for a dropped lock back. */
const PAST_RETRY = 1700

suite('the app itself — the parent gets the mouse back', () => {
  test('a lock dropped during play is taken back', async () => {
    // The control: without this, "never asks again" below could pass simply
    // because the retry had stopped working altogether.
    const app = await openApp()
    try {
      const lock = grantPointerLock(app)
      app.$('#go').click()
      await delay(420)
      assert.ok(lock.held, 'play never locked the pointer')
      lock.drop()
      await delay(PAST_RETRY)
      assert.ok(lock.held, 'a lock lost mid-play was never recovered')
    } finally {
      app.close()
    }
  })

  test('pausing frees the pointer and leaves it free, and resuming locks it', async () => {
    const app = await openApp()
    try {
      const lock = grantPointerLock(app)
      app.$('#go').click()
      await delay(420)
      // A drop just before the pause leaves a retry already ticking.
      lock.drop()
      app.doc.dispatchEvent(new app.win.Event('fullscreenchange'))
      assert.equal(app.win.kidbored.phase, 'paused')
      const asked = lock.requests
      await delay(PAST_RETRY)
      assert.equal(lock.requests, asked, 'the pause screen took the pointer back')
      assert.notOk(lock.held, 'the pointer is locked on the pause screen')

      app.$('[data-action="continue"]').click()
      await delay(300)
      assert.equal(app.win.kidbored.phase, 'playing')
      assert.ok(lock.held, 'resuming did not lock the pointer again')

      app.doc.dispatchEvent(new app.win.Event('fullscreenchange'))
      assert.notOk(lock.held, 'pausing did not let go of a held pointer')
    } finally {
      app.close()
    }
  })

  test('the timer running out frees the pointer and leaves it free', async () => {
    const app = await openApp()
    try {
      const lock = grantPointerLock(app)
      const input = app.$('#custom-min')
      input.value = '1'
      input.dispatchEvent(new app.win.Event('input', { bubbles: true }))
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(420)
      assert.ok(lock.held, 'play never locked the pointer')

      await runOut(app)
      assert.equal(app.win.kidbored.phase, 'done', 'the timer never ran out')
      assert.notOk(lock.held, 'the finish screen kept the pointer, so Save cannot be clicked')
      const asked = lock.requests
      await delay(PAST_RETRY)
      assert.equal(lock.requests, asked, 'the finish screen took the pointer back')
    } finally {
      app.close()
    }
  })
})

suite('the app itself — the picture, before anyone has to leave', () => {
  const begin = async ({ minutes, age = 'toddler' } = {}) => {
    const app = await openApp()
    app.downloads = []
    app.win.HTMLAnchorElement.prototype.click = function () {
      app.downloads.push({ name: this.download, href: this.href })
    }
    app.pause = () => app.doc.dispatchEvent(new app.win.Event('fullscreenchange'))
    app.shown = (sel) => app.$(sel).getClientRects().length > 0
    app.$(`#age-choices [data-age="${age}"]`).click()
    app.$('#music-choices [data-music="off"]').click()
    if (minutes === 0) app.$('#timer-choices [data-min="0"]').click()
    else if (minutes) {
      app.$('#custom-min').value = String(minutes)
      app.$('#custom-min').dispatchEvent(new app.win.Event('input', { bubbles: true }))
    }
    app.$('#go').click()
    await delay(420)
    app.key('KeyG', 'g')
    app.key('Space', ' ')
    await delay(60)
    return app
  }

  test('pausing shows the painting itself, and how long is left', async () => {
    const app = await begin({ minutes: 5 })
    try {
      app.pause()
      assert.ok(app.shown('#review'), 'no pause screen')
      const canvas = app.$('#picture canvas')
      assert.ok(canvas && app.shown('#picture canvas'), 'the picture is not on the screen')
      assert.ok(canvas.toDataURL() === app.win.kidbored.mode.ctx.stage.toPNG(),
        'the preview is not what would be saved')
      assert.match(app.$('#review-note').textContent, /^(5:00|4:5\d) left$/)
      for (const sel of ['[data-action="continue"]', '#save', '[data-action="restart"]', '[data-action="menu"]']) {
        assert.ok(app.shown(sel), `${sel} is missing`)
      }
      assert.deepEqual(app.errors, [])
    } finally {
      app.close()
    }
  })

  test('with no timer it says so', async () => {
    const app = await begin({ minutes: 0 })
    try {
      app.pause()
      assert.equal(app.$('#review-note').textContent, 'No time limit')
    } finally {
      app.close()
    }
  })

  test('mashing Save downloads once, until the picture changes', async () => {
    const app = await begin()
    try {
      const save = app.$('#save')
      app.pause()
      for (let i = 0; i < 12; i++) save.click()
      assert.equal(app.downloads.length, 1, 'the Downloads folder is filling up')
      assert.match(app.downloads[0].name, /^kidbored-\d{4}(-\d\d){5}\.png$/)
      assert.match(app.downloads[0].href, /^data:image\/png/)
      assert.match(save.textContent, /Download started/)

      app.$('[data-action="continue"]').click()
      await delay(200)
      app.pause()
      assert.ok(save.disabled, 'pausing alone made it a new picture')

      app.$('[data-action="continue"]').click()
      await delay(200)
      app.key('KeyG', 'g')
      app.pause()
      assert.notOk(save.disabled, 'the new flower cannot be saved')
      save.click()
      assert.equal(app.downloads.length, 2)
    } finally {
      app.close()
    }
  })

  test('Save sends the picture on the screen, even if the window changed since', async () => {
    const app = await begin()
    try {
      app.pause()
      const framed = app.$('#picture canvas').toDataURL()
      app.frame.style.height = '420px'
      await delay(150)
      assert.ok(app.win.kidbored.mode.ctx.stage.toPNG() !== framed, 'the resize never happened')
      app.$('#save').click()
      assert.ok(app.downloads[0].href === framed, 'Save sent a different picture')
    } finally {
      app.close()
    }
  })

  test('at the end, Save is the main button and only a hold leaves', async () => {
    const app = await begin({ minutes: 1, age: 'preschool' })
    try {
      await runOut(app)
      assert.equal(app.win.kidbored.phase, 'done')
      assert.equal(app.$('#review-title').textContent, 'All done!')
      assert.ok(app.shown('#picture canvas'), 'the picture is gone')
      assert.notOk(app.shown('[data-action="continue"]'), 'offered to carry on after the timer')
      assert.notOk(app.shown('[data-action="restart"]'))

      app.$('#save').click()
      assert.equal(app.downloads.length, 1)
      assert.ok(app.shown('#picture canvas'), 'saving took the picture away')

      const menu = app.$('[data-action="menu"]')
      menu.click()
      app.$('#review').click()
      assert.equal(app.win.kidbored.phase, 'done', 'a tap left the finish screen')
      menu.dispatchEvent(new app.win.PointerEvent('pointerdown', { bubbles: true }))
      await delay(2300)
      assert.equal(app.win.kidbored.phase, 'idle', 'a two-second hold did not leave')
      assert.ok(app.shown('#start'))
      assert.notOk(app.shown('#review'))
    } finally {
      app.close()
    }
  })
})

suite('the app itself — the parent setup screen', () => {
  const lit = (canvas) => canvas.getContext('2d')
    .getImageData(Math.floor(canvas.width / 2), 2, 1, 1).data[3]

  test('it leads with the activity, and each one starts what it says', async () => {
    for (const [age, name, prompt] of [
      ['toddler', 'Grow flowers', false], ['preschool', 'Find letters', true], ['letters', 'Flower letters', false],
    ]) {
      const app = await openApp()
      try {
        const choice = app.$(`#age-choices [data-age="${age}"]`)
        assert.equal(choice.querySelector('strong').textContent, name)
        choice.click()
        assert.equal(app.doc.querySelectorAll('#age-choices [aria-pressed="true"]').length, 1)
        app.$('#music-choices [data-music="off"]').click()
        app.$('#go').click()
        await delay(420)
        assert.equal(!app.$('#prompt').hidden, prompt, `${name} started the wrong thing`)
      } finally {
        app.close()
      }
    }
  })

  test('everything fits without scrolling, on a laptop and on a phone', async () => {
    const app = await openApp()
    try {
      for (const [w, h] of [[1440, 900], [1280, 665], [1024, 768], [390, 844]]) {
        app.frame.style.width = `${w}px`
        app.frame.style.height = `${h}px`
        await delay(120)
        const start = app.$('#start')
        assert.lte(start.scrollHeight, h, `${w}x${h} scrolls`)
        assert.lte(start.scrollWidth, w, `${w}x${h} scrolls sideways`)
        const canvas = app.$('#setup-garden')
        assert.close(canvas.width / canvas.height, w / h, 0.01, 'the scene was not redrawn')
        assert.equal(lit(canvas), 255, 'the scene is blank')
        const shown = app.win.getComputedStyle(app.$('.duet')).display !== 'none'
        assert.equal(shown, w > 920, `the illustration at ${w}px`)
      }
    } finally {
      app.close()
    }
  })

  test('coming back after the window changed shape draws the scene to fit', async () => {
    const app = await openApp()
    try {
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(420)
      app.frame.style.height = '420px'
      await delay(120)
      app.doc.dispatchEvent(new app.win.Event('fullscreenchange'))
      app.$('[data-action="menu"]').dispatchEvent(new app.win.PointerEvent('pointerdown', { bubbles: true }))
      await delay(2300)
      assert.notOk(app.$('#start').hidden, 'never got back to the menu')
      const canvas = app.$('#setup-garden')
      assert.close(canvas.width / canvas.height, 900 / 420, 0.01)
    } finally {
      app.close()
    }
  })

  test('the tips open, say how good the lock is, and close again', async () => {
    const app = await openApp()
    try {
      const help = app.$('#help')
      assert.notOk(help.open)
      app.$('#tips').click()
      assert.ok(help.open)
      assert.gt(app.$('#lock-note').getBoundingClientRect().height, 0, 'the lock note is not visible')
      help.querySelector('button').click()
      assert.notOk(help.open)
    } finally {
      app.close()
    }
  })
})

suite('the app itself — the pause button', () => {
  const play = async (app) => {
    app.$('#music-choices [data-music="off"]').click()
    app.$('#go').click()
    await delay(420)
  }
  const press = (app, el, type, more = {}) => el.dispatchEvent(
    new app.win.PointerEvent(type, { bubbles: true, cancelable: true, ...more }))

  test('when the pointer is free, holding it pauses and tapping it does nothing', async () => {
    const app = await openApp()
    try {
      const button = app.$('#pause')
      assert.ok(button.hidden, 'it is on the setup screen')
      await play(app)
      assert.notOk(button.hidden, 'the lock was refused, and there is no button')

      const { stage } = app.win.kidbored.mode.ctx
      const before = stage.revision
      press(app, button, 'pointerdown')
      await delay(300)
      press(app, button, 'pointerup')
      assert.equal(app.win.kidbored.phase, 'playing', 'a tap paused it')
      assert.equal(stage.revision, before, 'pressing the button planted a flower')

      press(app, button, 'pointerdown')
      await delay(2300)
      assert.equal(app.win.kidbored.phase, 'paused')
      await delay(60)
      assert.ok(button.hidden, 'it is still up over the pause screen')
    } finally {
      app.close()
    }
  })

  test('with the pointer locked there is no button to look at', async () => {
    const app = await openApp()
    try {
      const lock = grantPointerLock(app)
      await play(app)
      assert.ok(lock.held)
      assert.equal(app.$('#pause').hidden, !app.win.matchMedia('(any-pointer: coarse)').matches)
    } finally {
      app.close()
    }
  })

  test('moving the mouse leaves a trail, wherever the event lands', async () => {
    const app = await openApp()
    try {
      await play(app)
      const { garden } = app.win.kidbored.mode.ctx.stage
      for (const [i, target] of [app.$('#stage'), app.win].entries()) {
        await delay(40)
        press(app, target, 'pointermove', { clientX: 200 + i * 200, clientY: 200 })
        assert.equal(garden.marks.length, i + 1, 'the mouse left nothing behind')
      }
      assert.deepEqual(app.errors, [])
    } finally {
      app.close()
    }
  })

  test('a finger plants its flower where it landed, locked or not', async () => {
    for (const locked of [false, true]) {
      const app = await openApp()
      try {
        if (locked) grantPointerLock(app)
        await play(app)
        press(app, app.$('#stage'), 'pointerdown', { pointerType: 'touch', clientX: 90, clientY: 150 })
        const { marks } = app.win.kidbored.mode.ctx.stage.garden
        const flower = marks.find((m) => m.flower !== undefined)
        assert.close(flower.x * app.win.innerWidth, 90, 1)
        assert.close(flower.y * app.win.innerHeight, 150, 1)
      } finally {
        app.close()
      }
    }
  })
})

suite('the app itself — flower letters', () => {
  const type = (app, value) => {
    const input = app.$('#letter')
    input.value = value
    input.dispatchEvent(new app.win.Event('input'))
  }

  test('the letter box only shows for this activity, and keeps the last good letter', async () => {
    const app = await openApp()
    try {
      assert.ok(app.$('#letter-row').hidden)
      app.$('#age-choices [data-age="letters"]').click()
      assert.notOk(app.$('#letter-row').hidden)
      type(app, 'm')
      assert.equal(app.$('#letter').value, 'M')
      type(app, '7')
      assert.gt(app.$('#letter-note').textContent.length, 0, 'nothing said why')
      app.$('#letter').dispatchEvent(new app.win.Event('blur'))
      assert.equal(app.$('#letter').value, 'M', 'the box and the game disagree')
      assert.equal(app.$('#letter-note').textContent, '')
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(420)
      assert.equal(app.win.kidbored.mode.bouquet.letter, 'M')
      assert.deepEqual(app.errors, [])
    } finally {
      app.close()
    }
  })

  test('it all fits with the letter box open', async () => {
    const app = await openApp()
    try {
      app.$('#age-choices [data-age="letters"]').click()
      // Verdana stands in for every wider font: on Linux the labels wrapped
      // and the page scrolled, and on the Mac it was built on nothing showed.
      for (const font of ['', 'Verdana, "DejaVu Sans"']) {
        app.doc.documentElement.style.fontFamily = font
        for (const [w, h] of [[1440, 900], [1280, 665], [1201, 800], [1160, 800], [1024, 768], [390, 844], [320, 900]]) {
          app.frame.style.width = `${w}px`
          app.frame.style.height = `${h}px`
          await delay(80)
          const { scrollHeight, clientHeight } = app.$('#start')
          const where = `${w}x${h} in ${font || 'our font'}`
          assert.lte(scrollHeight, clientHeight + 1, `${where} scrolls`)
          const buttons = [...app.doc.querySelectorAll('#age-choices .choice')]
          const titles = buttons.map((b) => {
            const range = app.doc.createRange()
            range.selectNodeContents(b.querySelector('strong'))
            const box = range.getBoundingClientRect()
            const edge = b.getBoundingClientRect()
            assert.gte(box.left, edge.left + 2, `${where}: a title runs over its button`)
            assert.lte(box.right, edge.right - 2, `${where}: a title runs over its button`)
            return Math.round(box.height)
          })
          assert.equal(new Set(titles).size, 1, `${where}: one title wrapped and the others did not`)
        }
      }
    } finally {
      app.close()
    }
  })

  test('a locked mouse, which only says how far it moved, can paint and pick a colour', async () => {
    const app = await openApp()
    try {
      grantPointerLock(app)
      app.$('#age-choices [data-age="letters"]').click()
      app.$('#go').click()
      await delay(420)
      const { mode } = app.win.kidbored
      const { stage } = mode.ctx
      assert.ok(app.doc.pointerLockElement, 'the pointer is not locked, so this proves nothing')
      const at = { x: stage.w / 2, y: stage.h / 2 }
      const send = (kind, x, y) => {
        app.win.dispatchEvent(new app.win.PointerEvent(kind, {
          movementX: x - at.x, movementY: y - at.y, clientX: 0, clientY: 0,
          pointerId: 1, pointerType: 'mouse', bubbles: true, cancelable: true,
        }))
        Object.assign(at, { x, y })
      }
      mode.bouquet.shape.sites.forEach((_, i) => {
        const p = mode.bouquet.at(i)
        send('pointermove', Math.round(p.x), Math.round(p.y))
      })
      assert.ok(mode.bouquet.complete, `only ${mode.bouquet.open} flowers opened`)
      await delay(120)
      assert.gt(app.win.kidbored.music.progress, 0, 'the tune did not move with the brush')

      const box = swatches(stage.w, stage.h)[2]
      send('pointermove', Math.round(box.x), Math.round(box.y))
      assert.equal(mode.bouquet.paintIndex, 0, 'passing over a colour picked it')
      send('pointerdown', at.x, at.y)
      assert.equal(mode.bouquet.paintIndex, 2)
      assert.deepEqual(app.errors, [])
    } finally {
      app.close()
    }
  })

  test('two fingers paint separately, and the tune is theirs to move', async () => {
    const app = await openApp()
    try {
      app.$('#age-choices [data-age="letters"]').click()
      app.$('#go').click()
      await delay(420)
      const { mode, music } = app.win.kidbored
      assert.equal(music.mode, 'press', 'the tune runs by itself instead of following the brush')
      const { stage } = mode.ctx
      const y = mode.bouquet.at(5).y
      for (let i = 0; i < 8; i++) {
        app.win.dispatchEvent(new app.win.PointerEvent('pointermove', {
          clientX: i % 2 ? 2 : stage.w - 2, clientY: y + i, pointerId: 10 + (i % 2), pointerType: 'touch', bubbles: true,
        }))
      }
      assert.equal(mode.bouquet.open, 0, 'a line was drawn from one finger to the other')
    } finally {
      app.close()
    }
  })

  test('nothing is drawn while nothing happens, and the smallest move is', async () => {
    const app = await openApp()
    try {
      app.$('#age-choices [data-age="letters"]').click()
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(420)
      const { stage } = app.win.kidbored.mode.ctx
      const draw = stage.draw.bind(stage)
      let drawn = 0
      stage.draw = () => { drawn++; draw() }
      const during = async (act) => { drawn = 0; act(); await delay(150); return drawn }
      const send = (kind, x, y) => app.win.dispatchEvent(new app.win.PointerEvent(kind, {
        clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', bubbles: true, cancelable: true,
      }))
      const paint = swatches(stage.w, stage.h)[3]
      send('pointermove', paint.x, paint.y)
      await delay(150)

      assert.equal(await during(() => {}), 0, 'an untouched game keeps redrawing')
      assert.gt(await during(() => send('pointermove', paint.x + 1, paint.y)), 0, 'the cursor stuck')
      assert.gt(await during(() => send('pointerdown', paint.x + 1, paint.y)), 0, 'the chosen colour never showed')
      app.doc.dispatchEvent(new app.win.Event('fullscreenchange'))
      await delay(150)
      assert.equal(await during(() => {}), 0, 'the pause screen keeps redrawing')
    } finally {
      app.close()
    }
  })

  test('pausing shows the letter, and Start over grows the same one', async () => {
    const app = await openApp()
    try {
      app.$('#age-choices [data-age="letters"]').click()
      type(app, 'S')
      app.$('#music-choices [data-music="off"]').click()
      app.$('#go').click()
      await delay(420)
      assert.equal(app.win.kidbored.mode.bouquet.open, 0)
      app.key('KeyS', 's')
      assert.equal(app.win.kidbored.mode.bouquet.open, 1, 'its own key did not grow it')
      app.doc.dispatchEvent(new app.win.Event('fullscreenchange'))
      await delay(120)
      assert.equal(app.win.kidbored.phase, 'paused')
      assert.ok(app.$('#picture canvas'))
      const restart = app.$('[data-action="restart"]')
      restart.dispatchEvent(new app.win.PointerEvent('pointerdown', { bubbles: true }))
      await delay(2600)
      const { mode, phase } = app.win.kidbored
      assert.equal(phase, 'playing')
      assert.equal(mode.bouquet.letter, 'S')
      assert.equal(mode.bouquet.open, 0)
    } finally {
      app.close()
    }
  })
})
