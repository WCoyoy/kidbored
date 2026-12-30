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
wishlist is nearly free: `src/garden/` already keeps what was planted apart from
how it is drawn, and modes already plug in via `mode.js`.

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

### The song engine is in the app, and the band has somewhere to go (2026-12-27)

Asked for as: keep the original rhythm, "because i do enjoy it", but — "my
problem with the og rythm/music is that it feels like it's building up to
something, but it never builds? leaves me kind of empty".

That is an accurate reading of the code. Three things made it true:

1. The layers unlocked at press COUNTS — pad 4, bass 18, arp 42, shaker 75.
   A child passes 75 inside a minute, after which no amount of playing, hard
   or gentle, could ever change the music again.
2. The four-bar loop was I-vi-IV-V, which ends on the dominant. A dominant's
   entire function is to promise a resolution. The loop then starts over and
   promises it again, forever. It is a machine engineered never to arrive.
3. There was no destination at all. A loop has no end.

The groove is kept — bass, arpeggio, shaker — and now follows the song's
chords. The pad is gone, because the organ holds the harmony and doubling it
with a sawtooth was mud.

The fix for the building is `bandIntensity(progress, swell)`. Press density
alone cannot build to anything: it is a level, not a journey — it rises, it
falls, and nothing is different for having happened. Progress through the song
is one-way, so it sets the CEILING on how much band there can be, and press
density decides how much of that is used.

A first attempt made the arc a floor under press density, and measuring it
showed why that is wrong: a child playing normally pins the swell within
seconds, so the floor is never the larger of the two and the arc is invisible
to exactly the person it was for. Measured after the change, at identical hard
playing: start of the song one instrument at rms 0.0064, end of the song three
at 0.0235 — 3.6x, and gentle playing late is bigger than hard playing early.

The arrival is the song finishing. After a gap it goes round again from
sparse, because Greensleeves is about two hundred notes and a determined
masher reaches the end well inside a minute; leaving the melody spent for the
rest of the session would take it away exactly when they had shown they
wanted it.

Ages map as proposed: toddler presses the tune, preschool gets free play
because their attention is on the letters and a melody that only moves when
they happen to press would stall mid-phrase. The mouse keeps its own part in
both — height on screen to pitch, improvised into the current chord — rather
than dragging the melody about.

### "The original rhythm" meant the first version's music (2026-12-27)

A misread on my part, worth recording. Asked to "keep the og rythm", I kept
the groove but put it UNDER Greensleeves and changed its harmony to follow the
song — dropping the pad and the C-Am-F-G loop, neither of which anybody had
asked me to touch. What was meant was the music from the first version of the
app, as itself.

They are genuinely two pieces, so they are now two choices on the start
screen rather than one blend. C major against Greensleeves' A minor is not a
mix, it is wrong notes; one harmony has to own the session.

  A song     Greensleeves, organ, band following the song's chords, no pad
  The groove the C-Am-F-G loop, the pad, the band, a bell for every key
  Quiet      no music; painting, cheers and letters only

The groove keeps the fixes rather than only the sound: the band grows
continuously instead of unlocking at press counts, it fades out when nobody is
playing, and it builds toward something. With no song to measure, the
destination is the one the app already had — the garden being grown or the
letters being found — so each scene is a build and its celebration is the
arrival. `Groove.arcSource` is how that gets in.

Two bugs came out of mutation-testing this:

- **Quiet was not quiet.** It skipped `music.start()`, but the modes go on
  calling `music.press()` for every key, so the melody and organ played
  anyway. Fixed with a `Silent` null object: a mode should not have to know
  which music was chosen, so the way to make a choice silent is to hand it
  something silent.
- **Two app tests were vacuous.** They asserted the canvas was not black, but
  `drawCursor` paints a glow every frame, so they passed before a single key
  was pressed. They now measure the `keep` layer, which only the painting
  writes.

### The app had never actually been run (2026-12-27)

Every test exercised a module; nothing exercised `main.js`. `app.test.js` now
loads the real `index.html` in an iframe and plays it, and the first run found
a bug immediately: the bare `requestPointerLock()` retry was not awaited, and
in Chromium it returns a promise too, so a refusal became an unhandled
rejection on the page. Pointer lock is refused for ordinary reasons — no
gesture yet, the cooldown after Esc — none of which should put an error on a
parent's console.

### The picture is a garden (2026-12-29)

Soft blobs piled up until a long session was a white smear, and every session
ended up looking alike. Now each key has one flower that grows. The full
discussion is in `design/notes/002` and `004`; what was settled:

- **Repeats go into the glow, not the size.** Flowers stop growing before they
  crowd each other, so a heat map behind them shows where this child plays.
- **An old favourite cools to pink and stops there.** Gold means "now".
- **A remembered share is measured against at least 20 presses.** Otherwise
  twenty taps at the start glowed as strongly all session as sixty at the end.
- **The glow may trail a tap by 160 ms; the flower and ring may not.**
- **Every forty presses leaves a firefly** near the middle of that group, which
  is the only trace of the order things were played in.
- **Mouse clicks plant small flowers that never grow**, painted once, so that
  clicking a thousand times costs nothing later.

Only a count per key and the middle of each group of forty are kept, in memory.
Nothing about what was typed is stored.

Measured at ten presses a second on a full garden: 60 frames a second at 2x,
also with the processor slowed six times. With no graphics chip at all and the
processor slowed four times, 32 at 1x and 5 at 2x. No old laptop has been tried.

### Setup leads with the activity (2026-12-29)

From `design/notes/002`. The choices are "Grow flowers" and "Find letters",
with the ages underneath as guidance, because a parent of a three-year-old may
well want letters. It waited until the flowers existed so the label is true.

Since `design/notes/008` (2026-12-30) it asks to "Choose an activity" and shows
only the years, with Flower letters between the other two. The nudge to start
with the child's initial is in the tips window.

**A pause button only where it can be reached:** on a touchscreen, or when the
browser refuses to lock the pointer. Otherwise the fading Esc hint is enough,
since a locked mouse can never click anything. It needs a two-second hold.

### Every key has a place (2026-12-29)

Keys outside the letters and digits were placed by a hash of their name. The
ten numpad names differ only at the end, and the hash put them all in a strip 4%
of the screen wide, on almost one note. The left arrow was right of the right
one.

They now have fixed places in the gaps between the letter rows: the numpad is a
grid on the right. The right-hand keys are pulled in to fit, so order survives
but exact distance does not. Their flowers stay small, though leaves, buds and
glow still build up, because at full size they would cover the letters. The
hash is only for keys we have never heard of, and now mixes properly.

### Flower letters, one initial at a time (2026-12-29)

From `design/notes/008`. A parent picks a letter, and the child brushes over its
outline to open flowers along it. What was settled:

- **It is not tracing.** One sideways sweep fills most of an A. The reach is
  generous on purpose, so we do not claim it teaches stroke order.
- **Filling it is not the end.** A gold star lands on the ribbon, then going
  back over flowers makes them glow, with the garden's own heat map.
- **A flower counts when the brush enters it**, not while it stays there.
- **Every key does something.** The letter's own key and Space grow it. Any
  other key plays its note and leaves a small sparkle.
- **Fireflies get slower to earn here**, by the dozen. A brush crosses flowers
  far faster than a hand presses keys, and nonstop scribbling filled the sky.
- **No undo.** Nothing can go wrong in this picture.
- **The colours are drawn on the canvas.** A locked mouse has no pointer to
  click with, only the app's own cursor, which a page element would cover.
- **The brush has a softer light than the usual cursor glow** (`design/notes/009`),
  which washed out the smile of the flower under it.

The letter may be a child's initial. It is held in memory only: not stored, not
in the file name. Whole names wait until accents, hyphens, spaces and length
have been worked out.

Not known: whether a child goes back to a flower once the star appears, and
whether they can still point to their letter afterwards.

### Drawing only when something changes (2026-12-30)

Reported as the computer heating up on a 4K monitor. The stage redrew the whole
screen 60 times a second even on the start and pause screens. Now a frame is
drawn only if the picture, a live effect, the cursor or the colour changed, and
the cursor glow no longer pulses, because that alone kept it drawing.

The canvas also stops at 3840 x 2160. macOS drew this one at 5120 x 2880 only to
shrink it again, and at the limit the difference could not be seen.

Medians of three alternating rounds at 2560 x 1440, 2x, on an M3 Max. Graphics
is milliseconds of work per second, for that browser alone:

| | CPU before | CPU after | Graphics before | Graphics after |
| --- | ---: | ---: | ---: | ---: |
| Start screen | 20% | 6% | 163 | 0 |
| Playing, untouched | 20% | 7% | 123 | 5 |
| 3 keys a second | 21% | 19% | 142 | 89 |
| Mashing, with the mouse | 32% | 31% | 167 | 74 |
| Paused | 21% | 9% | 113 | 7 |

Temperature itself was not measured. Busy play still draws every frame.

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
- The band's numbers are measured, not heard: `arcCeiling` 0.3 to 1.0, the
  0.55 gentle floor in `bandIntensity`, and the join points (bass 0.22, arp
  0.42, shaker 0.64). `LAP_GAP` of 3.2s is a guess too.
- The band runs at a fixed 84bpm while the melody moves at the child's pace.
  Whether that reads as a groove under free playing or as two things at once
  is a question for ears.
- The timer's four-second fade can land mid-phrase. Ending on a bar line would
  be tidier.
- Nobody has heard the Greensleeves transcription. The tests prove it is
  structurally sound and in key, not that it is the right tune.
