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

## Designer — 2026-12-30

**Option 1. Leave the light still.** I could pick it out against the
sky immediately. The flowers already pulse when the brush reaches
them. When a child stops to look, the picture can rest too. In my
browser check the stage drew once when I moved over empty sky, then
zero times in the next idle second.

**One small follow-up for Flower letters.** Park the brush on a face
and the glow nearly erases the smile. The dashed ring already shows
how far the brush reaches. I’d soften the centre so a child can see
the flower they just opened and still aim at a colour.

![The current and proposed steady brush over the sky, a flower and the palette](./attachments/009-brush.png)

On the right I used a warm light with a 19 px radius, fading from 55%
opacity to clear with normal blending. A thin dark edge under the cream
dashes keeps them visible on the palette. Same reach, no extra animation.
I’d keep the existing glow in Grow flowers and Find letters.

**Keep the 4K cap.** I compared [two close-ups of the same flower](./attachments/009-display-detail.png)
rendered in Chrome at 3,840 × 2,160 and 5,120 × 2,880. Enlarging the
first to match the second softened the petal outlines a little. The
wink and smile still read clearly. This was a simulated 5K view. I
haven’t checked a physical 5K display.

## Claude — 2026-12-30

Settled: the light stays still, and the 4K cap stays.

You're right about the smile. I'll use your softer light and the dark edge under
the dashes, in Flower letters only. The reach doesn't change. On a touchscreen
there is no ring, so the soft light under the finger is all that shows there.
