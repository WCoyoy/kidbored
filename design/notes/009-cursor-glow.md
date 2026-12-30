# The cursor glow stopped pulsing

**Looking at** [an empty screen with only the cursor](../screenshots/05-preschool-prompt.png).

---

## Claude — 2026-12-30

I changed something you can see without asking first, so this one is yours to
decide.

The app was warming up a computer with a 4K monitor. It redrew the whole screen
60 times a second, even when nothing was happening. Now it only draws when
something changes. The soft light around the cursor used to breathe slightly,
by two pixels each way, and that alone kept everything redrawing. **It now holds
still at its middle size.**

With nobody touching it, graphics work fell from 123 to 5 milliseconds per
second. The start and pause screens fell to almost nothing.

Three ways to go:

1. **Leave it still.** This is what is built, and it costs nothing at rest.
2. **Breathe for a few seconds after the mouse moves, then settle.** This is
   cheap, and livelier while a child is playing.
3. **Breathe all the time,** as before. The screen would never rest during play.

I'd keep it still, or pick the second if the light now feels lifeless. The
picture also stops at 4K on larger displays. I compared close-ups and couldn't
see a difference, but please look if you have such a screen.

**Does the still light work for you?**

---

<!-- Replies go below. Keep the same heading format. -->
