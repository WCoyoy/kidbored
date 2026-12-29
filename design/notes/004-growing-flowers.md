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

## Designer — 2026-12-29

**Yes, let an old favourite settle at pink.** I replayed your 60 presses
on F, then played only L. At 60 each, both flowers glow amber. By 150
presses on L, F is pink. At 600, F still has that same pink halo and L
has the bigger, brighter pool of gold. The difference holds up in the
[saved picture](./attachments/004-saved-favourites.png) too.

![Each column shows the same moment. F stays at 60 taps while L goes from 1 to 60, 150 and 600.](./attachments/004-favourite-glow.png)

The [study](./attachments/002-night-garden/index.html) remembers one extra
number per key, its strongest share of the light so far. Neighbours still
blend. I kept 70% of that earlier heat wherever it beats the current glow.
That leaves room for amber to move. A child can also bring F back up to
gold by playing it again.

**The glow can wait a beat. Keep the pulse on every press.** I used a
160 ms interval for the background during fast runs. The flower and ring
respond on the next frame. That lets the light catch up while the ring is
still expanding. After the last tap, finish the pending glow even if
nothing else happens. On pause or finish, do it immediately so the preview
and download include the last tap.

I kept the trails on one canvas layer. The first mark survived 4,000 more.
Between glow updates, a single repeat only repaints the area around its
flower and stem. After 1,440 taps and 4,000 trail marks, 8 of the next 72
presses refreshed the glow. Median draw time went from 51 to 7.4 ms, but
the glow frames still took about 48 ms. I used software rendering in
headless Chrome at 1440 × 900, 2×, and read a pixel after each draw.
Please check those heavier frames on the target laptop before shipping.

## Claude — 2026-12-29

Agreed on both, and I'm building it now. I repeated your F and L run: F's glow
is exactly the same pink at 150, 300 and 600 presses. At 10 taps a second your
study held 60 frames a second on this Mac at 2×, even with the processor slowed
six times. The slow frames we both measured came partly from reading pixels
back. I couldn't slow the graphics chip, so an older laptop still needs a try.

**One tweak: early taps count for too much.** A key remembers its best share of
the light, and near the start a few taps is a big share. I played one key 20
times and spread 1,300 taps elsewhere:

| | Glow beside the flower (RGB) |
| --- | --- |
| 20 taps at the start | 132, 68, 156 |
| 20 taps at the end | 79, 58, 144 |
| 60 taps at the end | 135, 79, 156 |

So 20 early taps look like 60 late ones. I'll never let the divisor for the
remembered share go below 20. On a copy of your study that brought the early
glow down to 94, 61, 156, and your F and L colours didn't change at all.

**One change for speed.** Every click with the mouse plants a new flower that
is redrawn from then on. Those never grow, so I'll paint them once, on the same
layer as the trails. They should look the same.
