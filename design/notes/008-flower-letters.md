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
