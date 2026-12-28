import { buildTimeline, chordAt } from './song.js'
import { Playhead } from './playhead.js'
import { PressPlayhead, DEFAULT_NOTES_PER_SECOND } from './press-playhead.js'
import { chordTonesBelow } from './pitch.js'
import { Organ } from './organ.js'
import { cancelFrom } from '../audio/param.js'
import { decayToward, gestureBump } from './swell.js'
import { midiToFreq } from '../audio/scales.js'

/**
 * Where an exponential envelope has got to at time `t`, from its breakpoints.
 * Exponential because that is how the ramps were scheduled; interpolating
 * linearly would report the wrong level and reintroduce the step.
 */
export function levelAt(curve, t) {
  if (t <= curve[0][0]) return curve[0][1]
  for (let i = 1; i < curve.length; i++) {
    const [t1, v1] = curve[i]
    if (t > t1) continue
    const [t0, v0] = curve[i - 1]
    if (t1 === t0) return Math.max(v1, 0.0001)
    return Math.max(v0 * Math.pow(v1 / v0, (t - t0) / (t1 - t0)), 0.0001)
  }
  return 0.0001
}

/**
 * Plays a song under one of two policies.
 *
 *   'press' — any key plays the next melody note, rate limited. The child is
 *             playing the tune. This is the default: free improvisation over a
 *             backing track sounded random no matter how consonant it was,
 *             because the keys were never connected to the song.
 *
 *             Keys landing together THICKEN that note instead of advancing:
 *             a poke is a single note, a palm slap is a chord. That maps the
 *             size of the gesture onto the size of the sound, which is a
 *             relationship a toddler can feel rather than infer — and it is
 *             the gesture they actually make. It also means the presses a
 *             rate limit would otherwise discard become harmony instead.
 *
 *   'time'  — the melody runs at its real tempo while the child is pressing
 *             and holds when they stop. Keeps written rhythm; the keys play
 *             free pitches alongside rather than the melody itself.
 *
 * Under both runs a continuous organ bed whose ranks are drawn out by press
 * density, so the harmony never stops — for a toddler, sound stopping reads as
 * "I broke it" — and the more keys go down, the more of it there is.
 */
export class SongPlayer {
  constructor(engine, song, {
    mode = 'press',
    grace = 2.5,
    notesPerSecond = DEFAULT_NOTES_PER_SECOND,
    melody = 0.17,
    organ = 1,
    chordVoice = 0.1,
    maxChordVoices = 4,
    release = 1.5,
    maxRinging = 12,
    swellPerPress = 0.06,
    swellFloor = 0.12,
    swellTau = 6,
    gestureWindow = 0.05,
    gestureBoost = 0.5,
    idleAfter = 8,
    idleFade = 5,
  } = {}) {
    this.engine = engine
    this.song = song
    this.mode = mode
    this.grace = grace
    this.gain = { melody, chordVoice }
    this.organ = new Organ(engine, { level: organ })
    this.maxChordVoices = maxChordVoices
    // Press mode hands the pace to the child, so notes have to ring a long
    // way to cover a slow poke. Time mode plays at the written tempo — about
    // one note every 0.28s — where a 1.5s tail would leave six notes sounding
    // at once and blur the tune. Same instinct a pianist has with the pedal.
    this.release = mode === 'time' ? Math.min(release, 0.7) : release
    this.swellPerPress = swellPerPress
    this.swellFloor = swellFloor
    this.swellTau = swellTau
    this.gestureWindow = gestureWindow
    this.gestureBoost = gestureBoost
    this.idleAfter = idleAfter
    this.idleFade = idleFade
    this.maxRinging = maxRinging
    this.ringing = []
    this.timeline = buildTimeline(song)

    this.head = mode === 'time'
      ? new Playhead({ totalEighths: this.timeline.totalEighths, eighth: song.eighth, grace })
      : new PressPlayhead({ noteCount: this.timeline.notes.length, maxNotesPerSecond: notesPerSecond })

    this.onFinish = null
    this.reset(0)
  }

  reset(now = 0) {
    this.head.reset(now)
    this.ringing = []
    this.noteCursor = 0
    this.chordTones = 0
    this.voicesOnNote = 0
    this.lastNoteAt = 0
    this.lastNoteMidi = 60
    this.lastNoteLength = 0.3
    this.lastPressAt = -Infinity
    this.announced = false
    this.started = false
    this.laps = 0
    this.swell = 0
    this.lastSwellAt = now
    this.gestureSize = 0
    this.lastGestureAt = -Infinity
    this.idle = false
    this.organ.setSwell(0, now)
    this.organ.setLevel(1, now, 0.001)
  }

  /**
   * Start the song again from the top, keeping everything else.
   *
   * Distinct from reset(): the swell, the organ and the ringing notes carry
   * over, so a new lap begins in the room the child has already built rather
   * than in silence. Used when a lap finishes mid-session — the song is about
   * two hundred notes, which a determined masher reaches in well under a
   * minute, and leaving the melody finished for the rest of the session would
   * take the tune away exactly when they had shown they wanted it.
   */
  replay(now = 0) {
    this.head.reset(now)
    this.noteCursor = 0
    this.lastNoteAt = 0
    this.announced = false
    this.laps++
  }

  /** Position in eighths, for working out which chord is sounding. */
  get position() {
    return this.mode === 'time' ? this.head.advanced : this.lastNoteAt
  }

  get progress() {
    return this.head.progress
  }

  get finished() {
    return this.head.finished
  }

  isEngaged(now) {
    return now <= this.lastPressAt + this.grace
  }

  chordNow() {
    return chordAt(this.timeline, this.position)
  }

  /**
   * @returns {object|null} the melody note that sounded, or null in time mode
   *   and when a press was rate limited.
   */
  /**
   * Register activity that is not the tune: a mouse click, or a key in free
   * play. Keeps the bed alive and feeds the swell without moving the melody.
   */
  touch(now) {
    this.started = true
    this.lastPressAt = now
    this.bumpSwell(now)
  }

  press(now) {
    this.touch(now)

    if (this.mode === 'time') {
      this.head.press(now)
      return null
    }

    const index = this.head.press(now)
    if (index === null) {
      // Same gesture as the note already sounding, or the song is over. Either
      // way this press harmonises rather than advancing.
      this.thicken(now)
      return null
    }

    const note = this.timeline.notes[index]
    this.lastNoteAt = note.at
    this.lastNoteMidi = note.midi
    this.lastNoteLength = this.soundingLength(note)
    this.voicesOnNote = 0
    this.noteCursor = index + 1

    this.voice(midiToFreq(note.midi), now, this.lastNoteLength, 'triangle', this.gain.melody)
    this.organ.setChord(this.chordNow(), now)
    this.checkFinish()
    return note
  }

  /**
   * Add a chord tone beneath the note already sounding.
   *
   * Capped while the song runs so a long mash cannot pile up twenty voices.
   * Once it is over the cap lifts and the tones cycle, so the keyboard keeps
   * answering instead of going dead the moment the tune ends.
   */
  thicken(now) {
    const tones = chordTonesBelow(this.lastNoteMidi, this.chordNow(), this.maxChordVoices)
    if (tones.length === 0) return
    if (!this.finished && this.voicesOnNote >= this.maxChordVoices) return

    const midi = tones[this.voicesOnNote % tones.length]
    this.voicesOnNote++
    this.chordTones++
    this.voice(midiToFreq(midi), now, this.lastNoteLength, 'triangle', this.gain.chordVoice)
  }

  /** Call on a short interval. `now` is engine.ctx.currentTime. */
  update(now) {
    if (!this.started) return

    if (this.mode === 'time') {
      const position = this.head.positionAt(now)
      const { notes } = this.timeline
      while (this.noteCursor < notes.length && notes[this.noteCursor].at <= position) {
        const note = notes[this.noteCursor++]
        this.voice(midiToFreq(note.midi), now, note.len * this.song.eighth * 0.92, 'triangle', this.gain.melody)
      }
      this.checkFinish()
    }

    this.decaySwell(now)
    this.organ.setChord(this.chordNow(), now)
  }

  /**
   * Press density, as a number between 0 and 1, driving how many organ ranks
   * are drawn out. Every press feeds it, so a palm slap of five keys builds
   * five times as fast as a poke — the size of the gesture becomes the size of
   * the sound in a way that persists, rather than blooming and vanishing.
   */
  bumpSwell(now) {
    this.organ.start(now)
    this.decaySwell(now)

    // Keys landing inside one gesture build far faster than the same number of
    // separate pokes. Without this a palm slam and five unhurried taps draw
    // out the same stops, which contradicts the rest of the instrument: a slap
    // already means a chord rather than a note, and it should mean weight too.
    // A slam reaches the 16' sub — the thing that actually reads as oomph —
    // where no amount of polite tapping gets there quickly.
    this.gestureSize = now - this.lastGestureAt <= this.gestureWindow
      ? Math.min(6, this.gestureSize + 1)
      : 0
    this.lastGestureAt = now

    const bump = gestureBump(this.swellPerPress, this.gestureSize, this.gestureBoost)
    this.swell = Math.min(1, Math.max(this.swell, this.swellFloor) + bump)
    this.organ.setSwell(this.swell, now)
  }

  /**
   * Falls back toward a floor rather than to nothing. If it reached zero the
   * room would go silent, which to a toddler reads as "I broke it"; and if it
   * never fell, the organ would saturate after twenty presses and pressing
   * would stop meaning anything. It has to be able to recede for building it
   * up to feel like something.
   */
  decaySwell(now) {
    const dt = Math.max(0, now - this.lastSwellAt)
    this.lastSwellAt = now
    if (dt > 0 && this.swell > 0) {
      const floor = this.started ? this.swellFloor : 0
      this.swell = decayToward(this.swell, floor, dt, this.swellTau)
      this.organ.setSwell(this.swell, now)
    }
    this.followIdle(now)
  }

  /**
   * Fade the bed away once nobody has played for a while, and bring it back on
   * the next key.
   *
   * The floor exists so a pause does not fall silent — to a toddler, silence
   * reads as having broken it. That holds for a few seconds of hesitation, not
   * for a room nobody is in, where a root and fifth humming on indefinitely is
   * just something to be irritated by. So the floor is a floor for *recent
   * play*, and below that the whole bed goes.
   */
  followIdle(now) {
    if (!this.started) return
    const idle = now - this.lastPressAt > this.idleAfter
    if (idle === this.idle) return
    this.idle = idle
    // Out slowly so it is a departure rather than a cut; back quickly, because
    // a key should feel like it did something immediately.
    this.organ.setLevel(idle ? 0 : 1, now, idle ? this.idleFade : 0.12)
  }

  /** Hush everything now: for a pause screen, where no update loop is running. */
  silence(now) {
    this.organ.setLevel(0, now, 0.4)
    this.idle = true
  }

  /**
   * Written duration, clamped. Keeping it means relative note lengths still
   * come through — long notes feel long — even though absolute timing is the
   * child's to decide.
   */
  soundingLength(note) {
    const written = note.len * this.song.eighth * 0.95
    return Math.min(Math.max(written, 0.18), 1.6)
  }

  checkFinish() {
    if (this.finished && !this.announced) {
      this.announced = true
      if (this.onFinish) this.onFinish()
    }
  }

  /**
   * One struck voice: a melody note, or a chord tone under a slap.
   *
   * The envelope used to ramp straight from peak to silence across the whole
   * note. In log terms that is a ~65dB fall spread evenly over the duration,
   * so the note lost about 5dB per 10% of its length: a measured eighth note
   * was 20dB down by 0.14s and silent by 0.34s against a written length of
   * 0.27s. Every note was a click, and the written duration was fiction.
   *
   * `hold` is the PLATEAU; the release tail is added on top, so a note rings
   * on past its written length the way a piano string does. Sustaining the
   * harmony underneath is the organ's job, not this one's.
   */
  voice(freq, when, hold, type, peak) {
    // An exponential ramp to zero is invalid, so a muted part is simply not
    // built. Lets tests isolate the melody from the harmony.
    if (!(peak > 0)) return
    const ctx = this.engine.ctx
    const [dry, wet] = this.engine.destinationPair

    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq

    const attack = 0.006
    const decay = 0.085
    const release = this.release
    // Plateau. It drifts down slightly across its length so the note reads as
    // struck; the organ is what holds flat.
    const body = Math.max(0.03, hold - attack - decay)
    const sustain = peak * 0.62
    const settled = sustain * 0.72

    // Kept as data as well as scheduled, so a stolen voice can be faded from
    // wherever its envelope actually is. Reading AudioParam.value cannot do
    // that: before automation starts it reports the node's default of 1, so
    // damping slammed the voice to full volume before fading it — a 0.69
    // waveform step where an untouched mix steps 0.03.
    let t = when
    const curve = [[t, 0.0001]]
    const step = (value, seconds) => curve.push([(t += seconds), value])
    step(peak, attack)
    step(sustain, decay)
    step(settled, body)
    step(0.0001, release)
    const endsAt = t

    env.gain.setValueAtTime(0.0001, when)
    for (const [at, value] of curve.slice(1)) env.gain.exponentialRampToValueAtTime(value, at)

    osc.connect(env)
    env.connect(dry)
    env.connect(wet)

    osc.start(when)
    osc.stop(endsAt + 0.03)

    this.ring({ env, osc, when, endsAt, curve })
  }

  /**
   * Ringing notes overlap now, so they need a ceiling. A sustained mash could
   * otherwise stack dozens of oscillators into mud, and the compressor would
   * pump the whole mix down trying to hold it.
   */
  ring(voice, now = voice.when) {
    this.ringing = this.ringing.filter((v) => v.endsAt > now)
    this.ringing.push(voice)
    while (this.ringing.length > this.maxRinging) {
      const oldest = this.ringing.shift()
      this.damp(oldest, now)
    }
  }

  /** Fade a stolen voice out over 70ms rather than cutting it, which clicks. */
  damp(voice, now) {
    try {
      cancelFrom(voice.env.gain, now)
      voice.env.gain.setValueAtTime(levelAt(voice.curve, now), now)
      voice.env.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
      voice.osc.stop(now + 0.09)
    } catch {
      /* already stopped */
    }
  }
}
