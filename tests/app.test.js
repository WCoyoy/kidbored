import { suite, test, assert, delay } from './harness.js'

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
   * Lit pixels on the KEEP layer — what the child has actually made.
   *
   * Counting them on the visible canvas was useless: drawCursor paints a glow
   * every frame, so "the canvas is not black" was true before a single key was
   * ever pressed. The keep layer is only ever written by the painting itself.
   */
  const painted = () => {
    const keep = frame.contentWindow.kidbored?.mode?.ctx?.stage?.keep
    if (!keep || !keep.width) return 0
    const { data } = keep.getContext('2d').getImageData(0, 0, keep.width, keep.height)
    let lit = 0
    for (let i = 3; i < data.length; i += 4 * 53) if (data[i] > 8) lit++
    return lit
  }


  const win = frame.contentWindow
  const doc = frame.contentDocument
  return {
    win, doc, errors, frame, painted,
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
