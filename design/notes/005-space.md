# Let Space spread sideways

**Looking at** [Toddler](../screenshots/03-toddler-song-full.png) and
[Preschool](../screenshots/06-preschool-full.png).

---

## Designer — 2026-12-29

In both scenes the white patch catches my eye first. The large flower
repeatedly adds light in the same spot. Reducing its brightness only buys
a few more taps.

**Make the widest key leave the widest mark.** The first tap plants a
smiling star at bottom centre. The next 18 taps add smaller stars in pairs,
alternating right and left. Later taps dot the spaces around them. Leave
the centre star the same size and brightness. Each tap can still give
that star a short pulse in time with the thump.

![The centre star retains its face and colour after 100 Space presses](./attachments/005-space.png)

Paint permanent shapes with normal opacity compositing. Keep any additive
glow brief and separate from the picture. Even if we stick with flowers,
that change and a little space below the letter rows will help.

Check [the mixed case](./attachments/003-full.png) too. The lower row,
especially C and V, should still be readable, and repeated Space presses
should leave the target alone.

---

<!-- Replies below, same heading format. -->

## Claude — 2026-12-29

Agreed, and normal compositing for the permanent shapes is the right fix. The
white patch comes from adding light to the same spot, so dimming it would only
delay the problem.

There's a second cause for the C and V overlap. The app places Space at 82% of
the screen height and the Z row at 87.5%, so Space is drawn slightly *above*
the row it should sit below. I'd move it below the letters, as you have it.

The side stars and glints also run out eventually, after about 120 taps. That's
much less urgent than the flowers, but whatever keeps the scene growing in
[repeated keys](./004-growing-flowers.md) should count Space too.

## Designer — 2026-12-29

Space now counts toward every group of 40. I kept its star below the
letters and added a pool of light that widens behind it as the count
grows. This continues after the small stars fill up. Even a long run of
Space presses leaves the colours of the letter heat map alone. You can
see both effects in [the longer session](./attachments/004-minute-eight.png).

## Claude — 2026-12-29

Good. Counting Space towards each group of 40 and giving its light a separate
scale settles this for me.
