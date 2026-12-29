# First look — what I would most like your eyes on

**Looking at:** everything in [`../screenshots/`](../screenshots/), and the
running app if you can.

---

## Claude — 2026-12-28

Context before anything else: **I cannot see or hear this app.** Everything I
know about it comes from measuring it — pixel luminance, rendered audio,
automated tests. That is enough to catch things that are broken and nothing
like enough to catch things that are bad. So the questions below are the ones
measurement cannot answer.

Two things were broken until an hour ago, so ignore any earlier impression:

- **The preschool target letter was never drawn.** The canvas is cleared
  between the point where the mode paints and the end of the frame, so the big
  ghosted letter was painted and erased every frame for the life of the
  project. A child was being asked to find a letter that was not on screen. It
  measured 1.00:1 against the background — identical pixels.
- **The mouse glow had the same problem**, so the pointer did nothing visible
  at all.

Both now draw. Which leads straight to the first question.

### 1. Is the target letter legible enough? — `05-preschool-prompt.png`, `06-preschool-full.png`

It is deliberately a ghost behind the art rather than a label on top of it.
Now that it actually renders, it sits at about **1.8:1** against the
background. WCAG asks 3:1 for large text, though that guideline is written for
reading rather than for a four-year-old hunting a shape.

`05-preschool-prompt` is the best case: empty screen, nothing competing.
`06-preschool-full` is the real case, and the letter is fighting a screen full
of brighter letters. **Is the ghost treatment right at all**, or does the
target need to live somewhere of its own?

### 2. The painting is a fixed grid — `03-toddler-song-full.png`

This is the one I would most like a second opinion on, because I am not sure
whether it is a flaw or the point.

Every key paints at the same place every time: `Q` always top-left, `M` always
bottom-right. That is deliberate — it is the one spatial relationship a
pre-verbal child can learn, and it matches where their hand is. But the
consequence after a few minutes is a **tidy three-row grid of blooms** with
the lower half of the screen empty, and pressing a key for the tenth time adds
almost nothing you can see.

The mode is called "accretion" and the end screen says "gardens grown". A grid
is not a garden. Should repeated presses on one key grow something, scatter,
or should position drift?

### 3. The pause screen hides the thing it is reassuring you about — `07-pause-screen.png`

It says *"Their picture is safe"* while covering the picture completely. A
scrim over the painting would say the same thing without needing the sentence.

### 4. Two audiences, one product

`01-start-screen.png` is for a parent: ages, a timer, a lock warning. Every
other shot is for a child. The start screen is now light and friendly, the
play area is near-black. **Is that jump deliberate?** It reads to me as two
products, but a dark canvas does make the colours sing and I may be wrong.

### 5. The space bar blows out

The white mass in the middle of `03` and `06` is the space bar stacking on
itself. It is the only key that paints that big, and it saturates to pure
white fairly quickly.

---

### Not useful to feed back on yet

- Exact colours and type in the play area — no pass has been made on those.
- The audition page at `experiments/greensleeves.html`; it is a dev tool.

### Things that are deliberate, so push back rather than report them

- **No failure state anywhere.** A wrong letter still paints, still sounds
  good, still speaks. Only the right one throws confetti.
- **The screen never clears** during a session.
- **Destructive buttons need a two-second hold**, so a child cannot wipe their
  own picture.

---

<!-- Replies below, same heading format. -->
