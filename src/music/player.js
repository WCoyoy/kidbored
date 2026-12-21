import { buildTimeline, chordAt } from './song.js'
import { Playhead } from './playhead.js'
import { PressPlayhead, DEFAULT_NOTES_PER_SECOND } from './press-playhead.js'
import { voiceChord, chordTonesBelow } from './pitch.js'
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
 * In both, the pad is deliberately NOT gated. For a toddler, sound stopping
 * reads as "I broke it", so the harmony keeps breathing underneath and a pause
 * sounds like a held breath rather than a fault.
 */
export class SongPlayer {
  constructor(engine, song, {
    mode = 'press',
    grace = 2.5,
    notesPerSecond = DEFAULT_NOTES_PER_SECOND,
    melody = 0.17,
    pad = 0.045,
    chordVoice = 0.1,
    maxChordVoices = 4,
    release = 1.5,
    maxRinging = 12,
  } = {}) {
    this.engine = engine
    this.song = song
    this.mode = mode
    this.grace = grace
    this.gain = { melody, pad, chordVoice }
    this.maxChordVoices = maxChordVoices
    // Press mode hands the pace to the child, so notes have to ring a long
    // way to cover a slow poke. Time mode plays at the written tempo — about
    // one note every 0.28s — where a 1.5s tail would leave six notes sounding
    // at once and blur the tune. Same instinct a pianist has with the pedal.
    this.release = mode === 'time' ? Math.min(release, 0.7) : release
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
    this.spanCursor = 0
    this.padsPlayed = 0
    this.chordTones = 0
    this.voicesOnNote = 0
    this.lastNoteAt = 0
    this.lastNoteMidi = 60
    this.lastNoteLength = 0.3
    this.lastPressAt = -Infinity
    this.lastPadAt = -Infinity
    this.announced = false
    this.started = false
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
  press(now) {
    this.started = true
    this.lastPressAt = now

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
    this.emitSpansUpTo(note.at, now)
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
      this.emitSpansUpTo(position, now)
      this.checkFinish()
    }

    const bar = this.song.meter * this.song.eighth
    if (!this.isEngaged(now) && !this.finished && now - this.lastPadAt >= bar) {
      this.pad(this.chordNow(), now, bar * 0.96)
    }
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

  emitSpansUpTo(position, now) {
    const { spans } = this.timeline
    while (this.spanCursor < spans.length && spans[this.spanCursor].at <= position) {
      const span = spans[this.spanCursor++]
      if (!span.downbeat) continue
      this.pad(span.chord, now, (span.until - span.at) * this.song.eighth * 0.96)
    }
  }

  checkFinish() {
    if (this.finished && !this.announced) {
      this.announced = true
      if (this.onFinish) this.onFinish()
    }
  }

  pad(chordName, when, dur) {
    this.lastPadAt = when
    this.padsPlayed++
    for (const midi of voiceChord(chordName)) {
      this.voice(midiToFreq(midi), when, dur, 'sawtooth', this.gain.pad, true)
    }
  }

  /**
   * One voice, with a real sustain stage.
   *
   * The envelope used to ramp straight from peak to silence across the whole
   * note. In log terms that is a ~65dB fall spread evenly over the duration,
   * so the note lost about 5dB per 10% of its length: a measured eighth note
   * was 20dB down by 0.14s and silent by 0.34s against a written length of
   * 0.27s. Every note was a click, and the written duration was fiction.
   *
   * `hold` means different things for the two voice types, because they have
   * different jobs:
   *
   *   melody/chord — `hold` is the PLATEAU. The release tail is added on top,
   *                  so a note rings on past its written length the way a
   *                  piano string does. Presses overlap; that is the point.
   *
   *   pad (soft)   — `hold` is the TOTAL. The pad is a harmonic bed that has
   *                  to step with the chord changes, so letting it ring past
   *                  its span would smear one chord over the next.
   */
  voice(freq, when, hold, type, peak, soft = false) {
    // An exponential ramp to zero is invalid, so a muted part is simply not
    // built. Lets tests isolate the melody from the pad.
    if (!(peak > 0)) return
    const ctx = this.engine.ctx
    const [dry, wet] = this.engine.destinationPair

    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq

    const attack = soft ? Math.max(0.09, hold * 0.22) : 0.006
    const decay = soft ? 0.004 : 0.085
    const release = soft ? Math.max(0.2, hold * 0.33) : this.release
    // Plateau. A dead-flat hold reads as an organ, so it drifts down slightly
    // across its length — enough to sound struck rather than switched on.
    const body = soft
      ? Math.max(0.03, hold - attack - decay - release)
      : Math.max(0.03, hold - attack - decay)
    const sustain = peak * (soft ? 0.88 : 0.62)
    const settled = sustain * (soft ? 0.92 : 0.72)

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

    if (soft) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 760
      osc.connect(lp).connect(env)
    } else {
      osc.connect(env)
    }

    env.connect(dry)
    if (!soft) env.connect(wet)

    osc.start(when)
    osc.stop(endsAt + 0.03)

    if (!soft) this.ring({ env, osc, when, endsAt, curve })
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
      voice.env.gain.cancelScheduledValues(now)
      voice.env.gain.setValueAtTime(levelAt(voice.curve, now), now)
      voice.env.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
      voice.osc.stop(now + 0.09)
    } catch {
      /* already stopped */
    }
  }
}
