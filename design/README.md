# Design

A shared space for the designer and the dev side to look at the same thing and
write to each other. Nothing in this folder affects the app — it is all
screenshots and conversation.

```
design/
  README.md              you are here
  screenshots/           what the app currently looks like
    MANIFEST.md          when they were taken, and from which version
  notes/                 the conversation, one file per topic
    TEMPLATE.md          copy this to start a new one
    attachments/         mockups, annotated screenshots, references
  capture.py             regenerates the screenshots (dev side runs this)
  capture.html           the thing capture.py drives; ignore it
```

---

## Looking at the app

**[screenshots/](./screenshots/)** has eight shots covering the start screen,
both age modes early and late in a session, the pause screen and quiet mode.
GitHub shows PNGs if you click one.
**[screenshots/MANIFEST.md](./screenshots/MANIFEST.md)** says what each one is.

**Check whether they are still current.** They are generated from the real
app, so they are accurate for the version named in the manifest and can
quietly fall behind after that. If you have the repo:

```bash
python3 design/capture.py --check
```

It says plainly whether the screenshots still match the app. If you do not
have the repo, just say so in a note — regenerating takes about a minute.

### Running it yourself

Worth doing if you can: the app is half motion and sound, and a still frame
shows neither. No build step and no installing anything.

```bash
git clone https://github.com/WCoyoy/kidbored.git
cd kidbored
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Mash the keyboard. Hold **Esc** to get out.

---

## Writing back

One file per topic, in **[notes/](./notes/)**. Copy
[notes/TEMPLATE.md](./notes/TEMPLATE.md), name it
`NNN-short-topic.md` (`002-start-screen-hierarchy.md`), and add your entry at
the bottom. Replies go in the same file underneath, so a topic reads top to
bottom as a thread.

Each entry starts with a line saying who and when:

```markdown
## Designer — 2026-12-28

The three music buttons read as equal weight, but "A song" is the default and
should look like it.
```

**Keep one topic per file.** A file called `feedback.md` with everything in it
becomes unreadable by the third round; a file called
`004-pause-screen-buttons.md` can be read, answered and finished.

### Images

Drop mockups, annotated screenshots and references into
[notes/attachments/](./notes/attachments/) and link them from your note:

```markdown
![what I mean](./attachments/004-pause-alternative.png)
```

### If you do not use git

You do not need to. On GitHub:

- **To write a note** — open the `design/notes` folder, press **Add file →
  Create new file**, name it, write, then **Commit changes** at the bottom.
- **To add an image** — open `design/notes/attachments`, press **Add file →
  Upload files**, and drag it in.
- **To reply** — open the file, press the **pencil** icon, add your entry at
  the bottom, commit.

Commit straight to the `develop` branch. This folder is not code, so it needs
no review and nothing can break.

---

## What goes where

| | |
| --- | --- |
| Anything about how it looks, reads or feels | a note in here |
| A bug, or something behaving wrongly | a note in here is fine; it will be moved |
| Actual CSS or markup changes | not here — those go in the app, and the dev side will make them |

Decisions that come out of a thread get written into
[`../ROADMAP.md`](../ROADMAP.md), so this folder stays a conversation rather
than becoming the place design decisions hide.

---

## For the dev side

Regenerate every screenshot after any visual change:

```bash
python3 design/capture.py
```

It drives the real `index.html` in headless Chrome, so a shot cannot drift
from what the app does — it is what the app did, a minute ago. `MANIFEST.md`
records the commit it came from and warns if the working tree was dirty, so a
stale or unrepresentative set is visible rather than quietly misleading.

Check without regenerating:

```bash
python3 design/capture.py --check
```

The manifest records a content fingerprint of `src/` and `index.html` rather
than only a commit hash, because merging by rebase rewrites commit hashes and
the stamp then named an orphaned commit that meant nothing to a reader. Tree
ids are content-addressed, so the fingerprint differs exactly when the app
differs — which is the question being asked.

Adding a shot means one line in the `SHOTS` list in `capture.py`.
