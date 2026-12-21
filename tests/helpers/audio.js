/**
 * Offline rendering helpers.
 *
 * These exist because nothing previously verified the engine made a sound at
 * all — and nobody working on this can hear the output. Rendering to a buffer
 * and measuring it is the only way to know a note is at the pitch we meant.
 */
import { AudioEngine } from '../../src/audio/engine.js'

export const SAMPLE_RATE = 44100

/**
 * Build an engine on an OfflineAudioContext, let `fn` drive it, render.
 * Reverb defaults off: the convolver is seeded with noise, which smears the
 * signal that pitch analysis needs.
 */
export async function render(seconds, fn, { reverb = 0, sampleRate = SAMPLE_RATE } = {}) {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate)
  const engine = new AudioEngine(ctx, { reverb })
  await fn(engine, ctx)
  const buffer = await ctx.startRendering()
  return buffer.getChannelData(0)
}

export function rms(data, from = 0, to = data.length) {
  let sum = 0
  for (let i = from; i < to; i++) sum += data[i] * data[i]
  return Math.sqrt(sum / Math.max(1, to - from))
}

export function peak(data, from = 0, to = data.length) {
  let max = 0
  for (let i = from; i < to; i++) max = Math.max(max, Math.abs(data[i]))
  return max
}

export const atSecond = (s, sampleRate = SAMPLE_RATE) => Math.floor(s * sampleRate)

/**
 * Fundamental frequency via YIN (cumulative mean normalised difference).
 *
 * Plain autocorrelation was tried first and reported harmonics instead of the
 * fundamental — the bell voice has a shimmer partial an octave up, and argmax
 * happily locked onto it. YIN's normalisation is specifically designed to stop
 * that, which matters because an octave error would let a transposed scale
 * pass the pitch tests.
 */
export function fundamental(data, { sampleRate = SAMPLE_RATE, from = 0.03, length = 0.15, min = 50, max = 1500, threshold = 0.15 } = {}) {
  const start = atSecond(from, sampleRate)
  const count = Math.min(atSecond(length, sampleRate), data.length - start)
  if (count <= 0) return 0
  const buf = data.subarray(start, start + count)

  const maxLag = Math.min(Math.floor(sampleRate / min), Math.floor(buf.length / 2))
  const minLag = Math.max(2, Math.floor(sampleRate / max))
  if (maxLag <= minLag) return 0

  const diff = new Float64Array(maxLag + 1)
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0
    for (let i = 0; i + tau < buf.length; i++) {
      const d = buf[i] - buf[i + tau]
      sum += d * d
    }
    diff[tau] = sum
  }

  const cmnd = new Float64Array(maxLag + 1)
  cmnd[0] = 1
  let running = 0
  for (let tau = 1; tau <= maxLag; tau++) {
    running += diff[tau]
    cmnd[tau] = running > 0 ? (diff[tau] * tau) / running : 1
  }

  for (let tau = minLag; tau <= maxLag; tau++) {
    if (cmnd[tau] < threshold) {
      let best = tau
      while (best + 1 <= maxLag && cmnd[best + 1] < cmnd[best]) best++
      return sampleRate / best
    }
  }

  let best = minLag
  for (let tau = minLag; tau <= maxLag; tau++) if (cmnd[tau] < cmnd[best]) best = tau
  return sampleRate / best
}

/**
 * Zero crossings per second. A blunt but reliable brightness measure, used
 * where pitch detection is the wrong tool — a thump glides 140Hz to 48Hz in
 * 220ms, and no pitch tracker gives a sensible answer for a sweep like that.
 */
export function zeroCrossingRate(data, { sampleRate = SAMPLE_RATE, from = 0, length = 0.2 } = {}) {
  const start = atSecond(from, sampleRate)
  const count = Math.min(atSecond(length, sampleRate), data.length - start)
  if (count <= 1) return 0
  let crossings = 0
  for (let i = start + 1; i < start + count; i++) {
    if ((data[i - 1] < 0 && data[i] >= 0) || (data[i - 1] >= 0 && data[i] < 0)) crossings++
  }
  return crossings / (count / sampleRate)
}

/**
 * Energy at one frequency, via Goertzel. Cheaper than a full FFT and exactly
 * what is needed to ask "is this specific note present in the mix?" — which a
 * pitch tracker cannot answer once several notes sound at once.
 */
export function energyAt(data, freq, { sampleRate = SAMPLE_RATE, from = 0.02, length = 0.2 } = {}) {
  const start = atSecond(from, sampleRate)
  const count = Math.min(atSecond(length, sampleRate), data.length - start)
  if (count <= 0) return 0

  const coeff = 2 * Math.cos((2 * Math.PI * freq) / sampleRate)
  let s1 = 0
  let s2 = 0
  for (let i = 0; i < count; i++) {
    const s0 = data[start + i] + coeff * s1 - s2
    s2 = s1
    s1 = s0
  }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2)) / count
}

/** Distance between two frequencies in cents; 100 cents is a semitone. */
export function cents(a, b) {
  return Math.abs(1200 * Math.log2(a / b))
}

/**
 * RMS in fixed-width slices, as decibels below the loudest slice.
 *
 * Added because 195 tests all passed against an envelope that made every note
 * inaudible a fifth of the way through its written length. Pitch and relative
 * loudness were measured; how long a note stays audible was not, so the one
 * defect a listener catches in a second was invisible to the whole suite.
 */
export function envelope(data, { slice = 0.02, sampleRate = SAMPLE_RATE } = {}) {
  const step = Math.max(1, Math.floor(slice * sampleRate))
  const slices = []
  for (let i = 0; i + step <= data.length; i += step) slices.push(rms(data, i, i + step))
  const top = Math.max(...slices)
  return {
    slices,
    top,
    peakAt: slices.indexOf(top) * slice,
    /** Level at time t, in dB relative to this sound's own peak. */
    dbAt(t) {
      const i = Math.floor(t / slice)
      if (i < 0 || i >= slices.length) return -99
      return top > 0 ? 20 * Math.log10(Math.max(slices[i], 1e-9) / top) : -99
    },
    /** When it first falls below `db` relative to peak, searching after the peak. */
    fallsTo(db) {
      const frac = Math.pow(10, db / 20)
      const from = slices.indexOf(top)
      const i = slices.findIndex((v, j) => j >= from && v / top < frac)
      return i < 0 ? Infinity : i * slice
    },
  }
}
