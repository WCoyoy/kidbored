# KidBored

[![CI](https://github.com/WCoyoy/kidbored/actions/workflows/ci.yml/badge.svg)](https://github.com/WCoyoy/kidbored/actions/workflows/ci.yml)

A keyboard-mashing playground for young kids that *accumulates* instead of just
flashing. Every key press permanently paints the screen and plays a note; the
music grows layers as they play; a timer winds the session down gently and hands
control back to a grown-up.

## Run it

No build step, no dependencies, no Node. It's plain ES modules:

```sh
cd kidbored
python3 -m http.server 8000
```

Then open <http://localhost:8000>. (It must be served over http, not opened as a
`file://` path — ES modules are blocked on `file://`.)

## Tests

```sh
./tests/run.sh          # headless, exits non-zero on failure
```

About 390 tests, no Node and no dependencies. `tests/run.sh` runs two passes:

1. `tests/check-static.py` — a sub-second pass with no browser, verifying that
   every import resolves to a real export, that relative specifiers keep their
   `.js` extension, and that every element `main.js` reaches for exists in
   `index.html`. This covers `src/main.js`, which no test imports and which
   would otherwise ship a broken import unnoticed.
2. The browser suite, through headless Chrome.

Point it at another browser with `CHROME=/path/to/chrome ./tests/run.sh`, or
add flags with `CHROME_FLAGS="--no-sandbox" ./tests/run.sh` for containers.
CI (`.github/workflows/ci.yml`) runs exactly the same script on every push.

### Why the runner works the way it does

`tests/runner.py` serves the repo, launches Chrome, and waits for the page to
**POST its results back**. That is more machinery than dumping the DOM, and the
reason is specific: `--virtual-time-budget` starves `OfflineAudioContext`. The
first `startRendering()` resolves and every later one hangs forever, so audio
could not be tested at all. The suite therefore runs in real time.

### Testing audio

`AudioEngine` takes an optional context, so tests hand it an
`OfflineAudioContext`, render, and measure actual samples — pitch via YIN
(plain autocorrelation locked onto the bell's octave partial and would have let
a transposed scale pass), loudness via RMS, brightness via zero-crossing rate
for sounds like the spacebar thump, which glides and has no stable pitch.

You can also just open <http://localhost:8000/tests/> in a browser to watch them
run.

Tests execute against **real** Canvas, WebAudio and `KeyboardEvent` rather than
fakes, because nearly all of this code is thin glue over browser APIs — a
jsdom-style stub would happily accept calls a real canvas rejects. The mode
tests use a real `Stage` with a spy audio engine, so the canvas paths in
`src/garden/` are genuinely exercised.

What's covered, in rough order of how much it matters:

| Suite | Guards |
| --- | --- |
| `scales.test.js` | That the pentatonic really contains no semitone or tritone — the thing that makes mashing sound good. Octave maths, A4 = 440, usable frequency range. |
| `keys.test.js` | Auto-repeat, bare modifiers and modifier combos produce nothing. x rises left→right, y rises top→bottom, pitch never falls rightward, the number row outranks the Z row. Unmapped keys stay deterministic and on screen. |
| `stage.test.js` | The particle pool is hard-bounded at 1400 under 20,000 spawns, slots don't leak state when recycled, physics ages and retires particles, live effects stay out of the saved picture, and leaving fullscreen and coming back gives the identical picture. |
| `garden.test.js` | One plant per key, always the same one, that only ever grows. A single press still shows after eight minutes; an old favourite cools to pink and stays there; twenty early taps are not remembered as a favourite; the flower never waits for the glow; the prompt stays clear. |
| `modes.test.js` | Toddler celebrates once per 40 presses; preschool never repeats a target, and **a wrong letter is never punished** — no score change, no fanfare, but still a note and still spoken. |
| `app.test.js` | Loads the real `index.html` in an iframe and plays it: Start begins a session with fullscreen refused, keys paint pixels on the canvas, ordinary keys are swallowed and Escape is not. The only test that exercises `main.js`. |
| `band.test.js` | The arc: the same hard playing is bigger at the end of the song than the start, playing harder always does something, the band fills out across a session, and a finished lap goes round again. |
| `organ.test.js` | Drawbar thresholds and ordering; a slap builds more than the same keys poked separately; the bed glides between chords instead of restarting; swell recedes to a floor during play and the whole bed fades out once nobody is playing; and, measured in the render, playing hard puts 20x the energy at 55Hz. |
| `sustain.test.js` | How long a sound stays audible — the property that pitch and loudness tests miss entirely. A note holds across its written length, rings past it, and still stops; a slow poker hears no silence; the pad dies before its bar; ringing voices are capped and faded rather than cut. |
| `shell.test.js` | `engage()` degrades gracefully when every lock is refused; hold-to-unlock fires on a sustained hold, and *doesn't* on a tap, a slide-off, or twenty mashed presses. |

The cancel tests assert the progress ring was genuinely filling before they
cancel it, so they can't pass just because the hold never started.

## How it works

| Path | Role |
| --- | --- |
| `src/input/keys.js` | Maps a physical key to a screen position *and* a scale degree. Left key → left of screen → low note. This spatial honesty is the one thing a pre-verbal kid can actually learn here. |
| `src/audio/scales.js` | C major pentatonic. No two notes clash, so mashing twelve keys still sounds deliberate. |
| `src/audio/engine.js` | Synthesised bell voices, capped at 14 with oldest-stolen, compressed. No audio files. Strike → ring → release, so a note billed as 1.6s is audible for 1.5s of it. |
| `src/music/groove.js` | The first version's music as its own choice: the C–Am–F–G loop, the band, and a bell for every key — with the build fixed and the idle fade added. |
| `src/music/silent.js` | No music, as a null object. The flag version was wrong: the app skipped `start()` but modes still called `press()`, so Quiet was not quiet. |
| `src/music/swell.js` | The two formulas behind "how hard is this being played", shared so the song and the groove cannot drift apart. |
| `src/music/music.js` | Everything a session hears, in one place: the song, the organ under it, the band around it. Modes talk to this rather than to the engine and the backing separately. |
| `src/music/layer.js` | The shared fade curve, and `arcCeiling` / `bandIntensity` — how much band the song has earned so far, times how hard they are playing now. |
| `src/music/organ.js` | A drawbar organ bed. Seven ranks, drawn out by press density; continuous oscillators that glide between chords and never retrigger, so a hundred presses a second move seven gain values instead of spawning a hundred voices. |
| `src/audio/param.js` | `cancelFrom`: stops an AudioParam's automation while keeping where it got to. `cancelScheduledValues` removes the whole ramp, elapsed part included, which live is invisible but offline erases a fade retroactively. |
| `src/audio/backing.js` | The band: lookahead-scheduled pad, bass, arpeggio and shaker. `standalone` decides who owns the harmony — its own C–Am–F–G loop with the pad, or a chord handed in by a song with the pad left off. Each instrument fades in on a continuous intensity rather than unlocking at a press count. |
| `src/render/stage.js` | Two canvases: `keep` (the picture, drawn by a garden or a bouquet) and the frame buffer. 1400 pooled particles. |
| `src/garden/garden.js` | What the child has made, as plants rather than paint: one per key with a count, so it can grow, relight and redraw at any size. A single repeat repaints one column; the glow follows within 160 ms. |
| `src/garden/glow.js` | The heat map behind the flowers. Violet, pink, then amber where play concentrates, measured against the session's own spread. |
| `src/garden/space.js` | Where each press of Space lands: a big star, pairs working outward, then glints. |
| `src/garden/bouquet.js` | One big letter grown from flowers, for Flower letters. Counts each time the brush enters a flower, one brush per finger. |
| `src/garden/alphabet.js`, `bow.js` | The letters as strokes, and the ribbon, stems and guide around them. |
| `src/garden/fireflies.js` | One firefly for every forty presses, near where they were made. Shared by both pictures. |
| `src/garden/setup.js` | The scene behind the parent's controls, on its own canvas so the last picture never shows through. |
| `src/garden/draw.js`, `sky.js` | How each thing looks. No state, so the same garden always draws the same picture. |
| `src/modes/toddler.js` | Ages 1–3. Pure accretion, celebration every 40 presses. No goals. |
| `src/modes/preschool.js` | Ages 4–5. Same accretion plus a "find the letter X" target. **No failure state** — a wrong key still paints and still sounds good. |
| `src/modes/letters.js` | Flower letters: brush over an initial and flowers open. Going back makes them glow. Other keys still play and leave a sparkle. |
| `src/shell/lock.js` | Fullscreen + keyboard lock + pointer lock, all feature-detected. |
| `src/music/pitch.js` | Resolves a key's scale degree into the chord currently sounding. Key → degree never changes, so left stays low and right stays high; only degree → pitch moves. |
| `src/music/press-playhead.js` | **Default.** Any key plays the next melody note, so the child plays the tune and cannot play it wrong. Rate limited to ~5 notes/sec, without which a mashing toddler tears through 200 notes in 20 seconds of blur. Keys landing together thicken that note into a chord instead of advancing — a poke is a note, a palm slap is a chord. |
| `src/music/playhead.js` | The alternative: time-gated. The melody runs at real tempo while they press and holds when they stop. Keeps the written rhythm, but the keys improvise alongside the tune rather than playing it. |
| `src/music/player.js` | Binds song + playhead + engine, in either mode. The melody waits for them; the pad keeps breathing, because for a toddler silence reads as "I broke it". |
| `src/music/song.js` | Song format and validator. |
| `src/music/songs/` | Songs as data. |

## What the lock can and cannot do

A web page **cannot** become a kiosk. Be honest with yourself about this:

| Keys | Status |
| --- | --- |
| Esc, Tab, F11, Ctrl+T/W/N, browser shortcuts | Captured in fullscreen with keyboard lock |
| Alt+Tab / Cmd+Tab | Platform-dependent — never rely on it |
| Ctrl+Alt+Del, power button, Caps Lock, macOS trackpad space-switch | **Never blockable from script, at any permission level** |

Keyboard lock also turns Esc into hold-to-exit, which doubles as the parent
escape hatch. The result is *toddler-resistant*, not toddler-proof.

Pointer lock, not screen dimming, is what keeps the mouse from wandering onto a
second monitor — it's more reliable and works in every browser.

## Adding a song

Songs are data. Drop a file in `src/music/songs/`:

```js
export const mySong = {
  id: 'my-song', title: 'My Song', key: 'Am',
  eighth: 0.28,          // seconds per eighth note
  meter: 6,              // eighths per bar
  scale: [0, 2, 4, 5, 7, 8, 9, 11],   // pitch classes the melody may use
  sections: {
    A: { pickup: 1, chords: ['Am', 'G'], melody: [[69, 1], [72, 2], /* ... */] },
  },
  form: ['A', 'A'],      // play order; the song's length is this one line
}
```

`validateSong()` rejects bars that do not add up, unknown chords, notes off the
piano or outside the declared scale, and a form naming a section that does not
exist. Add the song to the validation test and a bad transcription fails CI
instead of limping in front of a four-year-old.

Chords available to `chords:` are in `src/music/chords.js`. Each one carries a
pentatonic that mashed keys resolve into, chosen so no two of its notes clash.

## Truly locking it down (parent setup)

**Chrome kiosk mode** — the real answer on a laptop or desktop:

```sh
# macOS
open -na "Google Chrome" --args --kiosk --app=http://localhost:8000

# Windows
chrome.exe --kiosk --app=http://localhost:8000
```

**iPad** — Settings → Accessibility → Guided Access, then triple-click the side
button once the page is open.

**Windows shared PC** — Settings → Accounts → Other users → Set up a kiosk
(Assigned Access).

## Deploying

Every release to `main` is published to <https://wcoyoy.github.io/kidbored/> by
the `publish` job in `.github/workflows/ci.yml`, once the tests pass. Only
`index.html` and `src/` go up. To undo a bad release, revert it on `main`.

It is only static files, so any other host works the same way:

- **Cloudflare** if it is ever sold or gets very popular. GitHub Pages is not
  for running a business, and has a soft limit of 100 GB a month.
- **AWS** (S3 + CloudFront) works too, with more setup for the same result.

Keeping it fully static with no accounts, no analytics IDs and no ad targeting
means there is no personal information to collect, which keeps COPPA out of
scope entirely. That's an architectural decision worth protecting.
