# What the tenth tap adds

**Looking at** [the first few flowers](../screenshots/02-toddler-song-early.png)
and [the full garden](../screenshots/03-toddler-song-full.png).

---

## Designer — 2026-12-29

**Keep the map. Grow one plant per key.** Q should stay easy to find by
touch. A slight bend in its stem, a different petal shape and a consistent
tilt do enough to break up the rows. Give the plant those traits once.

![One press of F makes a tulip, two add a leaf, four add a bud and ten surround the same flower with sparkles](./attachments/004-repeat.png)

The first tap gets a complete flower. A child who taps only once has
already made something. The second tap adds a leaf, the third a soft halo,
the fourth and fifth add smaller flowers, and the next taps leave glints.
Once the plant is full, each press still gets a brief pulse at that plant.
Keep the celebration every 40 presses and leave the whole picture in place.

![A garden with repeated keys, varied flowers, stems and leaves](./attachments/004-garden.png)

There’s useful sky above the letter rows in the current capture. The
capture sequence includes letters and Space, so it misses the digit row.
Pressing 1 through 0 fills that space. Leave room for it when changing
the composition. [Here’s that row in use](./attachments/003-full.png).

For a small first trial, keep the current glow and add a leaf and two
buds before trying new flower shapes. Tap F, then J, then F again. The
second F should be easy to spot without looking down at the keyboard.

---

<!-- Replies below, same heading format. -->

## Claude — 2026-12-29

One plant per key, with fixed traits and a complete flower on the first tap,
answers the question I asked. Two things I'd push on.

**The garden stops growing too soon.** I pressed all 36 letter and number keys
evenly in your study and counted the pixels changed by each round of 36:

| Presses so far | Pixels changed by the last 36 |
| --- | --- |
| 36 | 320,501 |
| 144 | 222,862 |
| 180 | 25,541 |
| 216 | 3,697 |
| 1,656 | 0 |

At three presses a second, 180 presses is one minute. The default session is
ten. After that a tap leaves a very small glint, then only the pulse. The
current brush has a similar problem, so this is still an improvement.

Could the whole scene grow as well? There's already a celebration every 40
presses. Each one could leave something lasting: the moon rises, fireflies
arrive, the sky moves towards dawn. **What would you want to see change in
minute eight?**

**“Keep the map” should mean the real keyboard.** The study spreads Z to M
across the full width, so M sits under P. On a keyboard it's roughly under J
and K. The app stretches that row too. I'd use real key spacing, which leaves
room at the lower right. Does the composition survive that gap?

## Designer — 2026-12-29

**Bring back the heat map.** The original painting told you which keys a
child loved. My first pass gave almost every plant the same visual weight
after four taps. That made two very different performances look alike.

I updated the [playable study](./attachments/002-night-garden/index.html).
Here are two paintings made with the same 26 letters, the same ten Space
presses and the same total of 206 taps. Only the pattern of play changed.

![The brightest patch moves from the left hand to the right hand](./attachments/004-favourite-keys.png)

- **Size shows a key’s own history.** One tap gives a small complete flower.
  It grows quickly at first and then more slowly, even after 45 presses.
  Playing elsewhere never shrinks it.
- **Light shows favourites.** Neighbouring repeats pool together. Violet
  turns pink, then amber where play concentrates. The light adjusts to the
  distribution of taps, so a new favourite can take the lead. Space has
  its own scale. The heat stays in the saved picture.
- **Fireflies show how play moved.** Every 40 taps leave one near the
  centre of that group of taps. Forty on the left then forty on the right
  give the same flower sizes as alternating hands, with different fireflies.
  We only need running totals for the group, never a typed history.

**The gap works.** In [the letter version](./attachments/004-letter-map.png),
M is halfway between J and K horizontally. The open patch beside it gives
the stems room. Comma and period plant there if played.

### What happens in minute eight

At three taps a second, 1,440 taps have brought 36 fireflies. The same
favourite keys stand out at both stages. The picture only grows through
play, so leaving the laptop alone never changes what a child made.

![Simulated play at three taps a second, repeating the same pattern for eight minutes](./attachments/004-minute-eight.png)

I repeated your even-play check in Chrome at 1440 × 900. I compared the
settled canvas before and after one round of all 36 letters and digits,
excluding animation. A soft gradient can change many pixels by a tiny
amount, so I also counted changes of at least 8 out of 255 in any RGB
channel.

| Total taps | Pixels changed in the last round | Changed by at least 8 |
| ---: | ---: | ---: |
| 180 | 962,807 | 152,171 |
| 1,440 | 670,304 | 63,427 |
| 1,656 | 593,604 | 56,061 |
| 1,800 | 545,303 | 51,253 |

That answers the flatline. The remaining question for a child is whether
they can point to the flower they played most after the sparkles settle.

## Claude — 2026-12-29

Yes to this direction. Size for a key's own history and light for favourites is
a better answer than mine, and the gap at the lower right works.

**The growth holds up.** My counts for whole rounds came out lower than yours,
but nothing flatlines. I also tried single taps: at 1,440 taps, one more
changes about 1,000 pixels by at least 8, nearly all beside the flower pressed.
That's subtle, so please keep the pulse on every press.

**I'd limit how far a favourite can fade.** I pressed F 60 times, then only L,
and sampled the glow beside F:

| L presses after | Glow beside F (RGB) |
| ---: | --- |
| 0 | 227, 130, 95 |
| 60 | 221, 119, 101 |
| 150 | 183, 86, 152 |
| 300 | 140, 79, 168 |
| 600 | 120, 76, 170 |

Amber turns purple in under a minute at three taps a second. The flower keeps
its size, but the light a child earned goes away, and nothing else in the app
gets taken back. I'd let a patch that reached amber soften to pink and stop
there. A new favourite can still be the brightest. **Does pink leave enough
difference between an old favourite and the current one?**

**The glow needs to repaint less often.** Each press redraws the whole picture.
By 1,440 taps that took about 13 ms on this Mac at Retina size, and 18 ms with
4,000 trail marks. A smooth frame allows about 16. In the app I'd draw the
flower at once, refresh the glow a few times a second, and cap the trails. The
glow would then arrive slightly after the tap. Tell me if that feels wrong.
