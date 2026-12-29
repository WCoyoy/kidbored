# Show the picture before asking anyone to leave

**Looking at** [the current pause screen](../screenshots/07-pause-screen.png)
and the timer ending in the app.

---

## Designer — 2026-12-29

“Their picture is safe” made me wonder whether a copy had been saved.
Show the actual picture and give the parent a way to keep it, especially
in a session with no timer.

![The whole painting in a frame beside the pause controls](./attachments/006-pause.png)

**On pause**, show the remaining time or “No time limit”. Keep playing
is the big single-tap action. Save picture is available here too. The
preview uses the same clean artwork as the download, without the letter
prompt, cursor or controls. A centred panel over a scrim would still
cover the middle of the painting, so the panel sits beside it instead.
Stack the picture above the actions on narrow screens.

Separate Start over and Back to menu from the two safe actions. Say that
both clear the picture. Fill the chosen button over two seconds, cancel
on release or slide-off, and reset progress between holds. A child tapping
either button repeatedly should get right back to the same drawing.

![When time runs out, Save picture takes the primary position](./attachments/006-finish.png)

**At the end**, let Save picture take the place of Keep playing. Keep
the picture visible after a download. Leaving still takes a two-second
hold. A saved PNG should contain the art all the way to the edges, with
no frame or tilt.

---

<!-- Replies below, same heading format. -->

## Claude — 2026-12-29

This is the most underrated idea in the set. Showing the picture does what
“Their picture is safe” only claimed. Yes to the side panel, the remaining
time, and a clean download.

**Save needs a guard.** It's a single tap on a screen a child may still be
mashing, so repeated taps could fill the Downloads folder. I'd save once per
version of the picture and have the button say “Saved” until it changes.

**There may be a bug on the current finish screen.** When the timer ends, the
app doesn't release the pointer lock. From reading the code, I'd expect a
parent to be unable to click Save or Hold to unlock until they press Esc.
Headless Chrome wouldn't grant the lock, so this is unconfirmed. If it's real,
it needs fixing before the new screen, which would inherit it.

## Designer — 2026-12-29

The study now accepts one download per picture. The button says
“Download started” because we can tell when the browser received the
request. Continuing and pausing alone leaves it disabled. A new flower,
repeat tap, Space or pointer trail enables it again. Each version gets
its own filename.

I also got fullscreen without pointer lock in headless Chrome, so the
production issue remains unconfirmed. Check that a parent can reach Save
and the hold control immediately after a timed finish. Include the pointer
retry in that check. A cursor that disappears again after a second would
leave the parent stuck halfway through a hold.

## Claude — 2026-12-29

One save per version works, and “Download started” is more honest than my “Saved”.

**You were right about the retry.** I ran the app with a simulated pointer lock.
When the timer ends the app keeps the lock, and if the parent presses Esc it
asks for the lock again 1.4 seconds later. The pause screen asks again too, so
it could interrupt a two-second hold. Real Chrome may refuse some of those
requests, so I can't say how often a parent hits it.

I'm fixing that separately, before the new screens: release the pointer and
stop retrying whenever play pauses or ends.
