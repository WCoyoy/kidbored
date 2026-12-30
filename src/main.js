import { Stage } from './render/stage.js'
import { AudioEngine } from './audio/engine.js'
import { Music } from './music/music.js'
import { Groove } from './music/groove.js'
import { Silent } from './music/silent.js'
import { greensleeves } from './music/songs/greensleeves.js'
import { resolveKey } from './input/keys.js'
import { ToddlerMode } from './modes/toddler.js'
import { PreschoolMode } from './modes/preschool.js'
import { LettersMode } from './modes/letters.js'
import { parseLetter } from './garden/alphabet.js'
import { engage, release, releasePointer, keepPointerLocked, onFullscreenExit, supportNote } from './shell/lock.js'
import { parseMinutes, MAX_MINUTES } from './shell/duration.js'
import { wirePause } from './shell/pause.js'
import { holdToConfirm } from './shell/hold.js'
import { drawSetup } from './garden/setup.js'

const $ = (sel) => document.querySelector(sel)

const stageEl = $('#stage')
const startScreen = $('#start')
const reviewScreen = $('#review')
const saveButton = $('#save')
const hint = $('#hint')
const pauseButton = $('#pause')
const promptCard = $('#prompt')
const promptLabel = $('#prompt-label')
const promptLetter = $('#prompt-letter')
const customInput = $('#custom-min')
const customNote = $('#custom-note')
const letterRow = $('#letter-row')
const letterInput = $('#letter')
const letterNote = $('#letter-note')

const stage = new Stage(stageEl)
let audio = null
let music = null
let mode = null

/** @type {'idle' | 'playing' | 'paused' | 'done'} */
let phase = 'idle'
/** Which activity: 'toddler', 'preschool' or 'letters'. */
let age = 'toddler'
/** Only ever in memory: it may be the first letter of a child's name. */
let letter = 'A'
let limitMinutes = 10
let musicChoice = 'song'
let remaining = 0
let winding = false
let laps = 0

// Virtual cursor: under pointer lock the real cursor is hidden and we only get
// deltas, so we track the position ourselves and clamp it to the viewport.
const cursor = { x: 0, y: 0, speed: 0, touch: false }

/* ---------------------------------------------------------- start screen */

$('#lock-note').textContent = supportNote()
$('#tips').addEventListener('click', () => $('#help').showModal())

/** Redraw the scene behind the controls. Hidden, it waits until it is shown. */
function paintSetup() {
  if (startScreen.hidden) return
  drawSetup($('#setup-garden'), innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2))
}
paintSetup()
window.addEventListener('resize', paintSetup)

wireChoices('#age-choices', (btn) => {
  age = btn.dataset.age
  letterRow.hidden = age !== 'letters'
})

letterInput.addEventListener('focus', () => letterInput.select())
letterInput.addEventListener('input', () => {
  const typed = parseLetter(letterInput.value)
  // Keep the previous good letter rather than starting on nothing.
  letterNote.textContent = typed ? '' : 'Type one letter, A to Z.'
  if (!typed) return
  letter = typed
  letterInput.value = typed
})
// Whatever is showing when they press Start is what will grow.
letterInput.addEventListener('blur', () => {
  letterInput.value = letter
  letterNote.textContent = ''
})
wireChoices('#timer-choices', (btn) => {
  limitMinutes = Number(btn.dataset.min)
  customInput.value = ''
  setCustomNote('')
})

// A typed length takes over from the presets; clearing the field hands back.
customInput.addEventListener('input', () => {
  const raw = customInput.value
  if (raw.trim() === '') {
    const active = $('#timer-choices').querySelector('.choice[aria-pressed="true"]')
    limitMinutes = active ? Number(active.dataset.min) : 10
    if (!active) $('[data-min="10"]').setAttribute('aria-pressed', 'true')
    setCustomNote('')
    return
  }

  const minutes = parseMinutes(raw)
  if (minutes === null) {
    // Keep the previous good value rather than starting on a nonsense timer.
    setCustomNote(`Enter 1\u2013${MAX_MINUTES} minutes.`, true)
    return
  }

  limitMinutes = minutes
  clearPressed('#timer-choices')

  const typed = Number(raw)
  if (minutes < typed) setCustomNote(`Capped at ${minutes} min.`, true)
  else if (typed !== minutes) setCustomNote(`Rounded to ${minutes} min.`)
  else setCustomNote(`Ends after ${minutes} min.`)
})

function setCustomNote(text, warn = false) {
  customNote.textContent = text
  customNote.className = warn ? 'custom-note warn' : 'custom-note'
}

function clearPressed(sel) {
  $(sel).querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-pressed', 'false'))
}

wireChoices('#music-choices', (btn) => {
  musicChoice = btn.dataset.music
})

$('#go').addEventListener('click', () => void begin())

function wireChoices(sel, onPick) {
  const group = $(sel)
  group.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice')
    if (!btn) return
    clearPressed(sel)
    btn.setAttribute('aria-pressed', 'true')
    onPick(btn)
  })
}

/* --------------------------------------------------------------- session */

async function begin() {
  // This click is the user gesture that unlocks both audio and fullscreen.
  if (!audio) audio = new AudioEngine()
  await audio.resume()
  // A restart after the timer began winding down would otherwise be silent.
  audio.resetVolume()

  // Two genuinely different pieces, so they are two choices rather than one
  // blend: C major against Greensleeves' A minor is not a mix, it is wrong
  // notes, and one harmony has to own the session.
  //
  // Within the song: youngest presses the tune, the plainest possible "I did
  // that". Older gets free play, because their attention is on the letters and
  // a melody that only moved when they happened to press would stall
  // mid-phrase.
  // arcSource closes over `mode`, which is assigned just below: the groove's
  // sense of destination is wired in by construction rather than by a separate
  // statement somebody can forget.
  music = musicChoice === 'off'
    ? new Silent()
    : musicChoice === 'groove'
      ? new Groove(audio, { arcSource: () => (mode ? mode.progress : 0) })
      : new Music(audio, greensleeves, {
        mode: age === 'preschool' ? 'time' : 'press',
        onFinish: (lap) => { laps = lap },
      })
  music.reset()

  await engage(document.documentElement)
  keepPointerLocked(document.documentElement)

  const ctx = { stage, audio, music }
  if (age === 'letters') {
    mode = new LettersMode(ctx, letter)
    stage.show(stage.bouquet, { letter })
  } else {
    mode = age === 'toddler' ? new ToddlerMode(ctx) : new PreschoolMode(ctx)
    stage.show(stage.garden, { letters: mode.letters })
  }
  cursor.x = stage.w / 2
  cursor.y = stage.h / 2

  music.start()

  laps = 0
  remaining = limitMinutes * 60
  winding = false
  phase = 'playing'

  hideScreens()
  document.body.classList.remove('idle')

  hint.hidden = false
  hint.classList.remove('faded')
  requestAnimationFrame(() => hint.classList.add('faded'))
}

function finish() {
  phase = 'done'
  releasePointer()
  if (music) music.stop()
  hint.hidden = true
  const played = laps > 0 ? ` \u00b7 played Greensleeves ${laps}\u00d7` : ''
  showReview('All done!', (mode ? mode.summary() : '') + played, true)
  document.body.classList.add('idle')
}

function hideScreens() {
  startScreen.hidden = true
  reviewScreen.hidden = true
}

async function exitToStart() {
  await release()
  phase = 'idle'
  hideScreens()
  startScreen.hidden = false
  paintSetup()
  document.body.classList.add('idle')
  if (audio) {
    // Rebuild on next start so the faded-out master gain resets cleanly.
    if (music) music.stop()
    void audio.ctx.close()
    audio = null
    music = null
  }
}

/* -------------------------------------------- the picture and its controls */

/** Which version of the picture was last saved. */
let savedRevision = -1

function showReview(title, note, finished = false) {
  $('#review-title').textContent = title
  $('#review-note').textContent = note
  $('#review-warning').textContent = finished
    ? 'Hold for 2 seconds to leave this picture.'
    : 'Both of these clear the picture. Hold for 2 seconds.'
  reviewScreen.classList.toggle('finished', finished)
  reviewScreen.querySelector('[data-action="continue"]').hidden = finished
  reviewScreen.querySelector('[data-action="restart"]').hidden = finished
  $('#picture').replaceChildren(stage.picture())
  updateSave()
  reviewScreen.hidden = false
  reviewScreen.scrollTop = 0
  $('#review-title').focus({ preventScroll: true })
}

function timeLeft() {
  if (limitMinutes <= 0) return 'No time limit'
  const seconds = Math.max(0, Math.ceil(remaining))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} left`
}

/**
 * One download per version of the picture. Save is a single tap on a screen a
 * child may still be mashing, and without this they fill the Downloads folder.
 */
function updateSave() {
  const sent = savedRevision === stage.revision
  saveButton.disabled = sent
  // Not "Saved": all we can know is that the browser was asked.
  saveButton.querySelector('span').textContent = sent ? 'Download started' : 'Save picture'
}

saveButton.addEventListener('click', () => {
  if (savedRevision === stage.revision) return
  savedRevision = stage.revision
  updateSave()
  const now = new Date()
  const local = new Date(now - now.getTimezoneOffset() * 60000)
  const a = document.createElement('a')
  // The picture on the screen, not a new one: the window may have changed
  // shape since it was framed.
  a.href = $('#picture canvas').toDataURL('image/png')
  a.download = `kidbored-${local.toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`
  a.click()
})

/* ----------------------------------------------------------------- pause */

onFullscreenExit(() => {
  if (phase !== 'playing') return
  pause()
})

function pause() {
  phase = 'paused'
  releasePointer()
  // silence(), not just stop(): the organ is a held sound with no update loop
  // behind a pause screen, so stopping the scheduler alone would leave it
  // droning under the overlay.
  if (music) music.silence()
  hint.hidden = true
  showReview('Paused', timeLeft())
  document.body.classList.add('idle')
}

async function resume() {
  if (phase !== 'paused') return
  await engage(document.documentElement)
  if (music) music.start()
  reviewScreen.hidden = true
  hint.hidden = false
  document.body.classList.remove('idle')
  phase = 'playing'
}

wirePause(reviewScreen, {
  onContinue: () => void resume(),
  onRestart: () => void begin(),
  onMenu: () => void exitToStart(),
})

// Under pointer lock a mouse can never reach a button, so there it would only
// be in the way. A finger always can, and so can a mouse the browser would not
// lock. A hold, because the child can reach it too.
const touchscreen = matchMedia('(any-pointer: coarse)')
holdToConfirm(pauseButton, 2, () => {
  if (phase === 'playing') pause()
})

function showPauseButton() {
  const hidden = phase !== 'playing' || (Boolean(document.pointerLockElement) && !touchscreen.matches)
  if (pauseButton.hidden !== hidden) pauseButton.hidden = hidden
}

/* ---------------------------------------------------------------- prompt */

let promptShown = ''

/** Mirror the mode's prompt into the page, touching it only on a change. */
function showPrompt() {
  const prompt = (phase === 'playing' && mode && mode.prompt) || null
  const key = prompt ? `${prompt.letter}${prompt.found}` : ''
  if (key === promptShown) return
  promptShown = key
  promptCard.hidden = !prompt
  if (!prompt) return
  promptCard.classList.toggle('found', prompt.found)
  promptLabel.textContent = prompt.found ? 'Yes!' : 'Find'
  promptLetter.textContent = prompt.letter
}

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

/** Holding the pause button is not playing. */
const isPlay = (e) => phase === 'playing' && !e.composedPath().includes(pauseButton)

/** Under pointer lock a mouse only reports how far it moved; a finger is where it is. */
function moveCursor(e) {
  cursor.touch = e.pointerType === 'touch'
  if (document.pointerLockElement && e.pointerType !== 'touch') {
    cursor.x += e.movementX
    cursor.y += e.movementY
  } else {
    cursor.x = e.clientX
    cursor.y = e.clientY
  }
  cursor.x = Math.max(0, Math.min(stage.w, cursor.x))
  cursor.y = Math.max(0, Math.min(stage.h, cursor.y))
}

window.addEventListener('pointermove', (e) => {
  if (!isPlay(e)) return
  moveCursor(e)
  cursor.speed = Math.hypot(e.movementX || 0, e.movementY || 0) * 60

  if (mode) mode.onPointerMove(cursor.x, cursor.y, cursor.speed, e.pointerId)
})

window.addEventListener('pointerdown', (e) => {
  if (!isPlay(e)) return
  e.preventDefault()
  // A finger lands without moving there first.
  moveCursor(e)
  if (mode) mode.onPointerDown(cursor.x, cursor.y, e.pointerId)
})

window.addEventListener('contextmenu', (e) => {
  if (phase !== 'idle') e.preventDefault()
})
window.addEventListener('dragstart', (e) => e.preventDefault())

/* ------------------------------------------------------------- main loop */

stage.start((dt, time) => {
  showPrompt()
  showPauseButton()
  if (phase !== 'playing') return

  if (mode) mode.update(dt, time)
  if (music) music.update()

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
}, () => {
  // On top of the finished frame. Anything drawn during update() is erased by
  // the stage's own clear on the very next line.
  if (phase !== 'playing') return
  if (mode && mode.drawOver) mode.drawOver(stage.ctx, cursor)
  else drawCursor()
}, () => (phase === 'playing'
  ? `${cursor.x} ${cursor.y} ${cursor.touch} ${(mode && mode.overLook) ?? ''}`
  : ''))

function drawCursor() {
  const ctx = stage.ctx
  // It used to pulse, which meant redrawing the whole screen for a still mouse.
  const r = 15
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

/**
 * A live handle on the session.
 *
 * main.js is the least covered file here — it is the glue, so almost nothing
 * else can reach it, and a wire left unconnected would leave every unit test
 * green. There is nothing private in a static toy with no accounts, so the
 * cost of exposing this is nil, and it is what lets app.test.js check that
 * the pieces are actually joined up rather than merely constructed.
 */
globalThis.kidbored = {
  get music() { return music },
  get mode() { return mode },
  get phase() { return phase },
}
