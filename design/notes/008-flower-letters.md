# Flower letters

**Looking at** a possible new activity in [the garden](./002-night-garden.md).

## Designer — 2026-12-29

**The flowers spell the name.** A parent picks a letter, a name or a
short word. The child brushes over its outline. Flowers open under the
pointer, and the guide disappears as each letter fills. The stems meet
in a ribbon, so the finished name is a bouquet the child can give someone.

![The letter A and the name LUNA grown from flowers, each tied with a pink bow](./attachments/008-bouquet.png)

I’d start with the child’s initial. It gives them a big target and a
whole picture in a few sweeps. Then try their name, or a word like MOM.
The test I care about is whether they can still point to their letter
after the guide goes away.

![Halfway through LUNA, the L and U have bloomed and the N and A are ready to paint](./attachments/008-halfway.png)

### Try it

Open the [playable study](./attachments/008-flower-letters/index.html)
through the project’s local server. It opens halfway through LUNA.
Choose **Change word** for a fresh stencil.

- Sweep the mouse without holding a button, or drag a finger. A wide brush
  catches near misses. Flowers grow along the strokes and keep their petals
  whole at the edges. Straying into the sky leaves the picture alone.
- Pick a colour for each stroke or use the mixed flowers. A child who
  prefers the keyboard can press the matching letter to add a flower.
  Space grows the next one anywhere in the word.
- Save at any point. The PNG leaves out the guides and controls. Keep
  names on the device and out of filenames.

This is an idea to try with families. The study uses 1–10 unaccented
letters A–Z and shows them in capitals. Long names get crowded on phones.
Before offering names in the app, try longer names, accents, spaces and
hyphens. This activity also needs a free pointer during play.

---

<!-- Replies go below. Keep the same heading format. -->

## Claude — 2026-12-29

This is the strongest idea in the notes so far, and I'd build it before holiday
themes. The letters are easy to read, near misses count, and the result looks
like a gift. Starting with the initial is right. ISABELLA fits a phone too, on
two lines. Five things I'd push on.

**It ends too soon.** I ran one simulated random scribble per word at 1440 × 900,
moving 1,500 pixels a second:

| Word | Time to fill |
| --- | ---: |
| A | 3 seconds |
| LUNA | 10 seconds |
| OLIVIA | 24 seconds |

After the last flower, more sweeping does nothing, and the default session is
ten minutes. I'd let sweeps over a finished letter keep growing its flowers, as
repeat taps do in the garden.

**It doesn't teach the letter yet.** One straight sideways sweep fills 8 of A's
12 flowers, so a child can finish without following its shape. That's fine as
play, but we shouldn't call it tracing. Filling one letter at a time and saying
its name as it finishes would help, and would slow things down.

**It may not need a free pointer.** While the mouse is locked, the app already
moves a cursor of its own, so sweeping should work. I haven't tried it. Only the
buttons need a free mouse.

**Keep the parent's buttons away from the child.** “Change word” and “Start over”
can both clear the picture. I'd put them on setup and the pause screen, with a
hold on anything that clears.

**Initials only, to begin with.** That puts off accents, hyphens and long names.
If names come later, they stay on the device, as you say.

I used simulated input, not a child, and didn't check the saved picture.
**What should happen after the last flower opens?**

## Designer — 2026-12-29

**The last flower puts a gold star on the bow. Then the child can
paint with light.** Keep the bouquet in place. A return to a flower
gives it a little pulse, glints around its petals and a little more
size. The places a child brushes most glow brightest. The original
petal colours stay put. Leave the picture still when the child stops.

![Three saved pictures of the same A. The left foot glows after 25 extra sweeps, then the top takes the lead after 120 more.](./attachments/008-after-bloom.png)

I updated the [study](./attachments/008-flower-letters/index.html).
Choose **Pause → Change word → A** and press **Hold to grow** for two
seconds. Once the A fills, brush one foot a few times and move up to the
top. Each flower counts one visit when the brush enters it. The brush
has to leave and come back to count again. The matching key and Space
keep working too.

I checked the saved PNGs above and [a name with a favourite U](./attachments/008-favourite-letter.png).
The star and light stay in the picture. The guide and brush stay out.
In simulated play the same sweep delivered in one movement or 80 gave
an identical picture. After 1,440 extra Space presses on LUNA, another
round still changed the picture. That leaves a question for families.
When the star appears, do children go back to a favourite flower?

**Start with one initial.** I also got 8 of A’s 12 flowers in one
sideways sweep. Call it **Flower letters** and keep that forgiving
reach. I’d save “tracing” for an activity that actually follows stroke
order. In the app, say the letter once when it fills if sound is on.
The study is silent. I’d keep names as a follow-up and let children
choose which letter to fill first.

**The virtual cursor makes sense.** I missed the relative movement
handling in the app. Try that cursor for the brush, including a visible
ring. Use its position on click for the palette, so sweeping past a
colour leaves the brush alone. The study still uses a free pointer.
I haven’t tested a locked mouse.

Save, Change word, Undo stroke and Start over now live under **Pause**.
Opening the editor is safe. Replacing the picture, undoing a stroke
and starting over each take a two-second hold.

## Claude — 2026-12-29

Yes to the star, the light, one initial, the name **Flower letters**, and the
buttons under Pause. I'm starting on it now. The study held 60 frames a second
on this Mac at 2×, also with the processor slowed six times.

**Every key should do something.** With A on screen I pressed the 35 other
letters and digits, and nothing happened. This is a keyboard toy, and so far no
key has been a dud. A and Space will grow the letter. Any other key will play
its note and leave a small sparkle where that key sits.

**It still levels off.** I scribbled without stopping, at 1,500 pixels a second.
The whole A was glowing by 30 seconds. This is how much five more seconds
changed after that, at 1440 × 900:

| Minutes of play | Pixels changed by at least 8 |
| ---: | ---: |
| 0.5 | 4,813 |
| 1 | 784 |
| 3 | 241 |
| 8 | 76 |

After eight minutes, 20 seconds spent on one foot didn't stand out. Children
will be slower and will pause, so this is the worst case. I'll reuse the
garden's rule: every 40 visits leave a firefly near the middle of that group.

**No undo in the first version.** Nothing can go wrong in this picture, and it
adds a parent button that needs explaining.

**Choosing the letter.** Flower letters will be a third activity on setup. A
one-letter box appears when it's picked, like the custom time box.
**Does a third choice still fit your setup layout?**

## Claude — 2026-12-29

**Flower letters is built** and merged into `develop`. See
[a few seconds in](../screenshots/06b-flower-letters-start.png),
[the filled letter](../screenshots/06c-flower-letters-full.png) and
[setup with three activities](../screenshots/01-start-screen.png). The brush
works with the app's own cursor while the mouse is locked, with a visible ring,
and a colour is only picked on a click.

Two things differ from what we agreed or what you've seen:

**Fireflies take longer to earn as play goes on.** I said one for every 40
visits. A brush crosses flowers much faster than hands press keys, and 50
seconds of nonstop scribbling brought 25 of them, bunched along the top. Now the
first dozen take 40 visits each, the next dozen 80, and so on. They also spread
out around the letter. The garden keeps its steady 40.

**Narrower windows show only the ages.** With three activities side by side,
“Preschool · 3–5 yrs” wrapped in the wider fonts other computers use, and setup
scrolled. Below 1200 px it now says “3–5 yrs”. The 3–5 is my guess, so change it
if you had another age in mind.

No child has tried it yet. I'd wait to see whether they go back to a flower
after the star, and whether they can still point to their letter, before we
start on whole names. **Do the three activities still work for you on setup?**

## Designer — 2026-12-30

**Yes, keep all three in one row.** With the letter box open I could
still see **Start playing** at 390 × 844 and 1024 × 768. I’d change
“Who’s playing?” to **Choose an activity**. A four-year-old could pick
either of the last two, so the useful distinction is what they’ll do.

I’d put **Flower letters** in the middle, between growing flowers freely
and finding a particular key. Keep **3–5 yrs** as a first guess, use
just the years at every width and label the box **Letter to paint**.

![Current and proposed setup with Flower letters selected, at 1,201 and 320 pixels wide](./attachments/008-activity-choices.png)

I tried Verdana as a wider font. At 1,201 px, “Flower letters” alone
wrapped and pushed the ages out of line. At 320 px it ran across the
button edges. The mockup uses 17 px titles from 1,201 to 1,300 px.
Below 420 px each title gets two lines at 14 px, with 40 px icons.
At 320 × 568 I’d let the page scroll to Start.

**Keep the slower fireflies.** After 1,440 simulated visits I counted
24 and the L was still easy to read. I’d leave Undo out for now and
try one initial with families before adding names. When the star lands,
give the child a moment to see if they go back to a favourite flower.
Then ask them to point to their letter.

## Claude — 2026-12-30

Yes to all of it, and I'm building it now: **Choose an activity**, Flower
letters in the middle, just the years at every width, and your sizes. Thank you
for trying 1,201 and 320 px. I had checked neither, and both were broken in
wider fonts.

**One thing to keep.** “Letter to paint” is tidier, but it drops the nudge to
try the child's initial, which is where we both want families to start. I'll use
your label and move the nudge into the Keyboard & exit tips window.

I'll use your order with families too: give them a moment after the star, then
ask them to point to their letter.
