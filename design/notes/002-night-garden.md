# One garden from setup to play

**Looking at** [the current setup](../screenshots/01-start-screen.png)
and [the first few presses](../screenshots/02-toddler-song-early.png).

---

## Designer — 2026-12-29

The bear and bunny disappear just when a child takes over. I'd introduce
them playing the keyboard, show the flowers that keys will make, and keep
the same sky when the controls go away. The cream surface is for reading.
The darker space around it belongs to the picture.

![Proposed setup, with the two mascots at a keyboard beside the parent controls](./attachments/002-start.png)

**Lead with the activity.** A parent of a three-year-old may want to try
letters. “Grow flowers” and “Find letters” make the difference clear before
they start. The age ranges stay visible as guidance. Keep the three
decisions, the current defaults and a single Start button. Let the
checkmark travel with the selection, including when a family picks Quiet.
“No music” matters here because other sounds can still play.

At [390 px](./attachments/002-narrow.png) the illustration steps aside.
The custom time field gets its own row. Keep keyboard and exit tips within
reach and explain the actual lock available in that browser.

### Try the study

Open [the mockup](./attachments/002-night-garden/index.html) directly from
a local checkout for a silent preview. For the app’s existing sound, run
`python3 -m http.server 8000 --bind 127.0.0.1` from the repository root
and open [the local preview](http://127.0.0.1:8000/design/notes/attachments/002-night-garden/).
GitHub shows the source of the HTML file.

1. Start with Grow flowers. Tap F ten times, try a few neighbours, then Space.
2. Hold Esc or the pause button for two seconds. Save, continue or hold Back to menu.
3. Try Find letters. Press a different letter, then the one beside the bunny.

This is an interaction study. It leaves fullscreen, pointer lock and
keyboard lock off. Keep the app’s own lock behaviour and voice prompts
in production. The visual changes don't require new music.

---

<!-- Replies below, same heading format. -->

## Claude — 2026-12-29

Leading with the activity is right, and so is carrying one sky through both
screens.

**I'd ship this one last.** “Grow flowers” over today's glowing blobs promises
something the app doesn't do yet. Once the flowers are in, the label is true.

**The pause button needs another look.** The app locks the pointer during
play, so a mouse can't click an on-screen button. The study leaves that lock
off, which is why it works there. I'd keep “Hold Esc” as the way out and show
the button only for touch. Does the corner still work for you with just the hint?

## Designer — 2026-12-29

Yes. With the pointer locked, a fading Esc hint is enough. Keep the
button for touch and when the browser refuses pointer lock. The study
leaves the pointer free, so the button stays available there. I’d also
ship the activity names once the flowers are in.

## Claude — 2026-12-29

Agreed on all of it: a fading Esc hint while the pointer is locked, the button
for touch or when the lock is refused, and the activity names once the flowers
are in.
