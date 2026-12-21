# Roadmap

Captured 2026-12-20. Ideas, plus the design decisions and conflicts worked out
alongside them — the conflicts are the part worth keeping, because each one is
cheap to resolve now and expensive to retrofit.

## Decided

### Separate brush / content / mode

The wishlist "flowers, emojis, circles, random shapes, alphanumeric, multiple
choice" is three orthogonal axes in one bag:

| Axis | Meaning | Examples |
| --- | --- | --- |
| **Brush** | What gets painted | blooms, circles, random shapes, emoji |
| **Content** | What there is to learn | letters, numbers, colors, shapes |
| **Mode** | The interaction | free play, find-the-target, spell-a-word, multiple choice |

Treated as one list this becomes a combinatorial mess. Split, most of the
wishlist is nearly free: `paint.js` already isolates stamping, so a brush is a
module with a common signature, and modes already plug in via `mode.js`.

**Emoji caveat:** the look depends on `globalCompositeOperation = 'lighter'`.
Emoji are opaque, multicolor, font-dependent glyphs — under additive blending
they wash out to mush, and they render differently on every platform. If we
ship them they need their own non-additive layer and count as a separate visual
register. Glowing vector shapes fit the existing aesthetic far better.

**Options budget:** three choices on the start screen, the rest behind a "More
options" disclosure. A parent configuring this has a kid climbing on them.

### Bouquet mode, with slot snapping

Assembling a recognizable object beats abstract accretion: it gives a visible
goal state even to a toddler, gives the save-the-picture payoff something worth
saving, and provides natural structure (N slots, one press each).

**The conflict:** position currently comes from *which key* — that is the
learnable cause-and-effect. A bouquet needs *composed* positions. You cannot
have both naively.

**Resolution:** the bouquet gets fixed slots, and a keypress fills the nearest
unfilled slot to that key's x-position. Left keys still grow the left of the
bouquet, so the mapping survives, but the result is arranged rather than
scattered. Decide this before writing it.

### Chord-aware pitch, then real songs  — SHIPPED

Greensleeves and similar break the current no-wrong-notes guarantee. The
pentatonic is safe today only because the backing is a simple loop in C that is
consonant with every note the keyboard can produce. Real harmonic motion in a
minor/Dorian mode will clash against a fixed C-pentatonic mapping.

**Resolution:** keep key → **scale degree** fixed, resolve degree → **pitch**
against the chord currently playing. Spatial honesty is preserved (left low,
right high) and mashing stays correct over any progression. Roughly thirty
lines across `scales.js` and `backing.js`, and it makes arbitrary songs safe.

**Licensing:** the melodies are public domain; modern arrangements and
recordings are not. Transcribe from a clearly PD source — do not lift a MIDI of
unknown provenance.

### Name entry → spell-your-name

Higher priority than "someday": writing their own name is the *first* literacy
milestone, ahead of general letter recognition. Combined with bouquet mode this
is the strongest moment available — each letter adds a flower, finishing spells
their name beneath it, parent saves the picture.

**Hard constraint:** a child's name is personal information. It stays on the
device. No server, no analytics, never transmitted. This is another reason to
protect the zero-backend architecture — see the COPPA note in the README.

### Vocal letters off by default

Correct as an accessibility toggle, and also on quality grounds:
`speechSynthesis` voices vary wildly by platform and are often unpleasant.

**Consequence to handle:** speech is currently the main "you got it right"
signal. With it off, the fill-and-advance animation becomes load-bearing rather
than decorative, and has to be unmistakable.

## Shipped

- Custom session length on the start screen, with validation and a cap.
- Clearer wording for the background-music option, which previously read
  "Music builds as they play" and explained nothing.
- Pause screen with Continue, Restart and Back to menu. Restart and Back to
  menu are hold-gated, because a mashing toddler would otherwise instantly
  destroy the drawing they just made. Continue stays a plain click, since that
  is the desired outcome when a kid bashes the screen.

## Closed: the audio testing gap

`AudioEngine` now takes an injected context, so tests render real audio and
measure it. This turned out to be blocked by something unexpected: Chrome's
`--virtual-time-budget` starves `OfflineAudioContext` — the first render
resolves and every later one hangs forever. The runner was rebuilt to run in
real time and have the page POST results back.

Along the way the rendered-audio tests caught two bugs that no amount of
reading would have: a pitch helper reporting octave partials, and an octave cap
in `pitchInChord` that folded the keyboard back on itself at index 15.

### Keys play the song — SHIPPED

Free improvisation over a backing track sounded random however consonant it
was, because the keys were never connected to the song. Chord-aware pitch
solved the wrong problem well.

Now any key plays the next melody note. The child is playing Greensleeves and
cannot play it wrong, and "I press, the song moves forward" is a far more
immediate cause-and-effect for a two-year-old than "left is a lower pitch".

Two things worth remembering about this decision:

- An earlier objection that one-note-per-press "destroys the tune" was too
  strong. Melodic contour, not duration, carries most of a tune's identity.
- The rate limit is load bearing, not polish. At ten presses a second a
  toddler would cross two hundred notes in twenty seconds, which is the blur
  the mechanic exists to avoid. Presses above the cap answer with a sparkle so
  nothing feels ignored.

Time-gated playback survives as the free-play mode.

### A poke is a note, a slap is a chord — SHIPPED

Keys landing together thicken the current melody note with chord tones
underneath instead of advancing it. The size of the gesture becomes the size
of the sound.

This matters more than it sounds, because a toddler's natural input is a palm
or a forearm, not a finger. Under the previous rule that gesture produced one
note and a pile of discarded presses; now it produces a chord. It also retires
the "sparkle" consolation sound — spare presses become harmony, so nothing is
thrown away and the rate limit stops feeling like one.

Deliberately capped at four added voices, and tuned so **two** keys already
sound richer than one: cheap keyboards have poor rollover and ghosting, so a
nine-key slap may only report three. Requiring five keys for the effect would
work on a good keyboard and feel broken on a school Chromebook.

## Not yet wired into the app

The song engine lives in `experiments/greensleeves.html`. The app itself still
plays the original four-bar loop in `src/audio/backing.js`. Connecting them
means deciding which age mode gets which music behaviour — the proposal on the
table is toddler to Play-the-song and preschool to free play, so the parent
makes one fewer choice.

## Settled

### Envelopes need a sustain stage (2026-12-21)

Reported by ear as "the notes sound kind of muted after pressing", and the
measurement was worse than the description: every voice ramped from peak
straight to silence across its written length, a ~65dB fall spread evenly, so
it lost about 5dB per 10% of the note. An eighth note was 20dB down by 0.14s
and silent by 0.34s against a written 0.27s. Notes were clicks; written
duration was fiction. `engine.playFreq` had the same shape — a 1.6s bell was
inaudible by 0.47s.

Now attack → decay → plateau → release, with the plateau drifting down slightly
so it reads as struck rather than switched on. Melody notes add their release
*after* the written length, so they ring on like a piano string; the pad treats
the written length as its total, because it has to step with the chords rather
than smear across them.

Two consequences worth remembering:

- Notes overlap now, so ringing voices are capped (12) and a stolen voice is
  faded over 70ms. Uncapped, the compressor pulls the whole mix down fighting
  48 oscillators — measured quieter *and* muddier than the capped version.
- Press mode rings for 1.5s because the child sets the pace and silence reads
  as "I broke it". Time mode caps it at 0.7s, because at the written tempo a
  1.5s tail leaves six notes sounding at once.

**The lesson is about the tests, not the audio.** 195 tests passed against this.
Every audio test measured pitch and relative loudness; nothing measured how
long a sound lasts, so a defect a listener catches in one second was invisible
to the whole suite. `tests/sustain.test.js` and the `envelope()` helper exist to
close that specific blind spot.

### The harmony has to build, and it has to be an organ (2026-12-21)

Asked for as: "the more buttons i press, the more it should build like or
sound like an organ and sustained". This overrules an aesthetic call made the
day before — the sustain work deliberately tilted the plateau downward so a
note would read as *struck rather than switched on*, treating organ-like
flatness as the fault. It is the target.

The per-bar pad could not deliver it. It re-attacked every bar and decayed
away, so however hard a child played, the backing was identical. It has been
replaced by `src/music/organ.js`.

An organ is the right instrument for "more", and not only in timbre: a real
one gets bigger by adding **ranks of pipes** rather than turning anything up,
so more means more harmonics, more octaves, more body — which is what oomph
actually is. Pulling stops out maps directly onto press density. It is also
the only mechanism that sustains without drowning: the oscillators run
continuously and never retrigger, so a hundred presses a second move seven
gain values instead of spawning a hundred voices.

Measured, after six seconds of play: gentle play (1/sec) draws 3 ranks; hard
play (8/sec) draws all 7, is twice the RMS, and has **23x the energy at 55Hz**.
The 16' sub is what reads as weight, and nothing else in the mix goes near
that register.

Swell rises per press and decays toward a floor, never to zero. Both halves
matter: silence reads to a toddler as "I broke it", and an organ that only
ever saturates makes pressing meaningless after twenty keys. It has to be able
to recede for building it up to feel like anything.

That floor was then over-applied, and reported as: "my only grief is the root,
when nothing happens, a hum playing that doesn't go away, i could see get
annoying." Correct. "Silence reads as I broke it" covers a few seconds of
hesitation; it does not cover a room nobody is in. So the floor is a floor for
*recent play*: eight seconds after the last key the whole bed fades out over
five, and any key brings it back in 0.12s. The oscillators keep running at
zero — seven of them cost nothing, and it means coming back mid-fade continues
rather than restarts.

Chasing that turned up a genuine Web Audio trap. `cancelScheduledValues` does
not hold a parameter where it is; it deletes the ramp event, elapsed part
included, so the value reverts to whatever was last set before the ramp began.
Live this is invisible, because the past has already been played. Under an
`OfflineAudioContext` the whole buffer is computed at once, so cancelling a
fade halfway deleted the fade entirely and the render disagreed with what a
listener would hear. `src/audio/param.js` wraps `cancelAndHoldAtTime`, with a
fallback for Firefox, which still lacks it.

Keys landing inside one gesture (50ms) build much faster than the same number
of separate pokes, so a palm slam reaches the sub where polite tapping does
not. That is the same poke-versus-slap distinction the chord thickening
already uses, applied to the bed.

## Open questions

- Multiple-choice mode: what does a wrong answer do, given the no-failure-state
  rule? Probably "the other options gently fade" rather than any negative mark.
- Does the bouquet persist across sessions, or is a fresh one the point?
- Is there a reason to keep the free-form scatter brush once bouquet mode
  exists, or does it become the toddler default and bouquet the preschool one?
- Branch protection on `main` is still convention rather than an enforced
  ruleset.
- Instrumentation now has two plausible drivers: song structure (verse adds
  bass, refrain adds shaker) and press density. They compete for the same slot.
- Should a press also fill a bouquet slot, so melody progress and visual
  progress are one number and finishing the song finishes the picture?
- Melody and mashed keys are two musical voices and can muddy each other.
  Ducking the mash voices slightly under melody notes is untried.
- The ring cap is 12 and the release 1.5s, both picked from measurements rather
  than listening. They are the first two numbers to tune by ear.
- So are the organ's numbers: `swellPerPress` 0.06, `gestureBoost` 0.5,
  `swellTau` 6s, and each rank's `from` threshold. The shape is right; where
  exactly each stop comes in is a judgement nobody has made by ear yet.
- The organ glides between chords (70ms portamento). A real organ snaps. The
  glide is smoother under a toddler's chaos but may sound synthetic — worth
  hearing both.
- `src/audio/backing.js`, the app's original four-bar loop, still exists and is
  what the app itself plays. The organ lives in the song engine. They should
  probably become one thing when the song engine is wired in.
- The timer's four-second fade can land mid-phrase. Ending on a bar line would
  be tidier.
- Nobody has heard the Greensleeves transcription. The tests prove it is
  structurally sound and in key, not that it is the right tune.
