import { Stage } from './render/stage.js'
import { AudioEngine } from './audio/engine.js'
import { Backing } from './audio/backing.js'
import { resolveKey } from './input/keys.js'
import { ToddlerMode } from './modes/toddler.js'
import { PreschoolMode } from './modes/preschool.js'
import { engage, release, keepPointerLocked, onFullscreenExit, supportNote } from './shell/lock.js'
import { holdToConfirm } from './shell/hold.js'

const $ = (sel) => document.querySelector(sel)

const stageEl = $('#stage')
const startScreen = $('#start')
const doneScreen = $('#done')
const hint = $('#hint')

const stage = new Stage(stageEl)
let audio = null
let backing = null
let mode = null

/** @type {'idle' | 'playing' | 'paused' | 'done'} */
let phase = 'idle'
let age = 'toddler'
let limitMinutes = 10
let musicOn = true
let remaining = 0
let winding = false

// Virtual cursor: under pointer lock the real cursor is hidden and we only get
// deltas, so we track the position ourselves and clamp it to the viewport.
const cursor = { x: 0, y: 0, speed: 0 }

/* ---------------------------------------------------------- start screen */

$('#lock-note').textContent = supportNote()

wireChoices('#age-choices', (btn) => {
  age = btn.dataset.age
})
wireChoices('#timer-choices', (btn) => {
  limitMinutes = Number(btn.dataset.min)
})

$('#music-toggle').addEventListener('change', (e) => {
  musicOn = e.target.checked
})

$('#go').addEventListener('click', () => void begin())

function wireChoices(sel, onPick) {
  const group = $(sel)
  group.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice')
    if (!btn) return
    group.querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-pressed', 'false'))
    btn.setAttribute('aria-pressed', 'true')
    onPick(btn)
  })
}

/* --------------------------------------------------------------- session */

async function begin() {
  // This click is the user gesture that unlocks both audio and fullscreen.
  if (!audio) {
    audio = new AudioEngine()
    backing = new Backing(audio)
  }
  await audio.resume()

  await engage(document.documentElement)
  keepPointerLocked(document.documentElement)

  const ctx = { stage, audio, backing }
  mode = age === 'toddler' ? new ToddlerMode(ctx) : new PreschoolMode(ctx)

  stage.clearKeep()
  cursor.x = stage.w / 2
  cursor.y = stage.h / 2

  if (musicOn) backing.start()

  remaining = limitMinutes * 60
  winding = false
  phase = 'playing'

  startScreen.hidden = true
  doneScreen.hidden = true
  document.body.classList.remove('idle')

  hint.hidden = false
  hint.classList.remove('faded')
  requestAnimationFrame(() => hint.classList.add('faded'))
}

function finish() {
  phase = 'done'
  if (backing) backing.stop()
  hint.hidden = true
  $('#done-stats').textContent = mode ? mode.summary() : ''
  doneScreen.hidden = false
  document.body.classList.add('idle')
}

async function exitToStart() {
  await release()
  phase = 'idle'
  doneScreen.hidden = true
  startScreen.hidden = false
  document.body.classList.add('idle')
  if (audio) {
    // Rebuild on next start so the faded-out master gain resets cleanly.
    void audio.ctx.close()
    audio = null
    backing = null
  }
}

holdToConfirm($('#unlock'), 2, () => void exitToStart())

$('#save').addEventListener('click', () => {
  const a = document.createElement('a')
  a.href = stage.toPNG()
  a.download = `kidbored-${new Date().toISOString().slice(0, 10)}.png`
  a.click()
})

/* ----------------------------------------------------------------- pause */

const pauseScreen = document.createElement('section')
pauseScreen.className = 'screen'
pauseScreen.hidden = true
pauseScreen.innerHTML =
  '<div class="panel center"><h2 class="done-title">Paused</h2>' +
  '<p class="tagline">Click anywhere to keep playing.</p></div>'
document.body.appendChild(pauseScreen)

onFullscreenExit(() => {
  if (phase !== 'playing') return
  phase = 'paused'
  if (backing) backing.stop()
  pauseScreen.hidden = false
  document.body.classList.add('idle')
})

pauseScreen.addEventListener('click', () => {
  void (async () => {
    if (phase !== 'paused') return
    await engage(document.documentElement)
    if (musicOn && backing) backing.start()
    pauseScreen.hidden = true
    document.body.classList.remove('idle')
    phase = 'playing'
  })()
})

/* ----------------------------------------------------------------- input */

window.addEventListener(
  'keydown',
  (e) => {
    if (phase !== 'playing') return

    // Swallow everything we're allowed to swallow, including the browser
    // shortcuts keyboard lock hands us. Esc is deliberately left alone so the
    // browser's own hold-to-exit still works as the parent escape hatch.
    if (e.key !== 'Escape') e.preventDefault()

    const k = resolveKey(e)
    if (k && mode) mode.onKey(k)
  },
  { capture: true },
)

window.addEventListener('pointermove', (e) => {
  if (phase !== 'playing') return

  if (document.pointerLockElement) {
    cursor.x += e.movementX
    cursor.y += e.movementY
  } else {
    cursor.x = e.clientX
    cursor.y = e.clientY
  }
  cursor.x = Math.max(0, Math.min(stage.w, cursor.x))
  cursor.y = Math.max(0, Math.min(stage.h, cursor.y))
  cursor.speed = Math.hypot(e.movementX || 0, e.movementY || 0) * 60

  if (mode) mode.onPointerMove(cursor.x, cursor.y, cursor.speed)
})

window.addEventListener('pointerdown', (e) => {
  if (phase !== 'playing') return
  e.preventDefault()
  if (mode) mode.onPointerDown(cursor.x, cursor.y)
})

window.addEventListener('contextmenu', (e) => {
  if (phase !== 'idle') e.preventDefault()
})
window.addEventListener('dragstart', (e) => e.preventDefault())

/* ------------------------------------------------------------- main loop */

stage.start((dt, time) => {
  if (phase !== 'playing') return

  if (mode) mode.update(dt, time)
  drawCursor(time)

  if (limitMinutes <= 0) return
  remaining -= dt

  // Wind down rather than cutting off: an abrupt stop produces a screaming
  // toddler, a four-second fade produces a confused one.
  if (!winding && remaining <= 4) {
    winding = true
    if (audio) {
      audio.fadeOut(4)
      audio.speak('All done. Time to go play.')
    }
  }
  if (remaining <= 0) finish()
})

function drawCursor(time) {
  const ctx = stage.ctx
  const r = 14 + Math.sin(time * 4) * 2
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const g = ctx.createRadialGradient(cursor.x, cursor.y, 0, cursor.x, cursor.y, r * 2)
  g.addColorStop(0, 'rgba(255,245,220,0.85)')
  g.addColorStop(1, 'rgba(255,200,100,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cursor.x, cursor.y, r * 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

document.body.classList.add('idle')
