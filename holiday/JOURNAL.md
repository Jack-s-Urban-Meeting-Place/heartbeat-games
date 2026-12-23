# Holiday journal

What each run asked, tried and learned. Newest run first. How it works: [`BRIEF.md`](BRIEF.md).

## Notes from the designer

These outrank everything except the brief's rules. Mark each one done, with the run's number. (None yet.)

## Pushes

At most 5 a day, 2 for each run. Add a line **before** each push, so it's counted in it.

| Date | Run | Push of the day | What it holds |
|---|---|---|---|
| 2026-12-23 | 1 (trial) | 1 | Section D (free passes) in the brief; a check that pushing from the cloud works |
| 2026-12-23 | 1 (trial) | 2 | Wild Fruit clean-up, first part (two files), and this journal |

## For the designer

Decisions, and things to watch for with real people or the studio hardware. 

- **Websites:** the cloud computer can search the web and open GitHub, but not dev.to or arxiv.org (its network settings
  don't allow them), and its page reader refuses Reddit. If forum posts matter for the daily look, dev.to and arxiv.org can be
  allowed in the cloud environment's network settings. Reddit may stay closed: the reader itself refused it.
- **Far fruit lose their heads in the demo:** with pretend people, fruit about 6-7 m away are cut off by the top of the screen
  (seen before and after this run's change). Not looked into. Does it happen at the studio too?

## Open questions

Best first. A run with no task left takes the top one.

1. (A1, next part) Wild Fruit works out every person's outline from each depth picture, for an older project's towers, and
   nothing seems to read it. Can it go, proven with a pretend depth helper?
2. In the demo, why are far fruit cut off at the top of the screen, and is it only the demo's camera angle?
3. In Living City, can one person alone reach the full city by running between spots? (If so, where does the need for
   others come from?)
4. In Wild Fruit, what could happen *between* two people that neither could make happen alone?

## Finds

New ideas from the daily look online, newest first.

| Date | Find and link | Licence | What it could change here | Tried? |
|---|---|---|---|---|
| 2026-12-23 | [MediaPipe 1.5.0](https://github.com/google-ai-edge/mediapipe/releases), 18 December: the body tracker's newest version (the games use 0.10.14). No pose changes are listed for it | Apache 2.0 | Little for now: no reason to update seen in this version's notes. The versions between weren't read | No |

## The map

Ideas tried, and areas nobody has looked at yet.

| Area | Tried | Result |
|---|---|---|
| Clean-up of `wild-fruit/` | Run 1: `pose/pose-drawing.js`, `draw-helpers.js` | About 150 unused lines gone, nothing looks different |

## Runs

Copy this for each run:

> ### Run N, date, branch
> **Question:**
> **Possible answers** (one unlikely):
> **Trying:** ... **It fails if:** ...
> **What happened** (with screenshots):
> **Not checked:**
> **Next question, and why:**

### Run 2 (trial), 2026-12-23, `claude/holiday-2026`
**Question (task A1, next part):** Wild Fruit works out every person's outline from each depth picture. Can that go, along with the
unused parts of `city3d/floor-mapper.js`, without the game getting different people?

**Possible answers** (written before building):
1. Yes: nothing reads the outlines, and the people come out exactly the same without them.
2. Yes, but the time saved is too small to notice.
3. No: the setup view (D) or the Game Lab uses them in its depth mode, which the demo never shows.
4. (Unlikely) Making the outlines holds the page up enough to change when fruit appear, so removing them changes the game's timing.

**Trying:** a pretend depth helper that lives inside the test page and sends messages in the real helper's format (people, tables, and a
"who's where" map that isn't empty). Feed the same messages to the old and new code and compare every person, then play the game with it.
**It fails if:** any person differs in anything but the outline, any page reports a new error, the setup view's coloured map
changes, or no fruit appear from the pretend helper (then the test proves nothing).

### Run 1 (trial), 2026-12-23, `claude/holiday-2026`
**Question (task A1):** is anything in `wild-fruit/` left over from the Bluetooth sensors or older projects, and can the first of
it go without changing what the game draws?

**Possible answers** (written before building):
1. Yes: drawing code for a "pretend sensor" test page is still loaded, and nothing calls it.
2. Yes, but only comments and names; the code itself is all in use.
3. The leftovers are used by the Game Lab or the setup view (D), not the game, so they look unused but aren't.
4. (Unlikely) A leftover changes how the game looks, for example by using up random numbers, so removing it moves the flowers.

**Trying:** two files only, `pose/pose-drawing.js` and `draw-helpers.js`: search for every use of each function, remove the unused ones
one file at a time, and run the game, the setup view and the Game Lab before and after.
**It fails if:** any page reports a new error, a removed name is mentioned anywhere, the stick figure in the setup view is
drawn differently by even one dot, or the meadow looks different.

**What happened:** answer 1. No Bluetooth code is left in `wild-fruit/`, but a graph of "pretend sensor" readings and a tilt dial
from an old test page were still loaded, and so were a cartoon face and shadow tools from an older project. Removed, one commit per file:
- `pose/pose-drawing.js`: `sensorGraph`, `tiltDial`, `label`. Kept: `skeleton`, which the setup view uses.
- `draw-helpers.js`: `drawCuteFace`, `groundShadow`, `fillEllipse`, `easeOutBack`, `SCENES`. Kept: `makeRandom`, used all over.

No other script or page in the project mentions the removed names (the bundle is only a copy). Before and after, in a hidden Chrome:

| Check | Before | After |
|---|---|---|
| New page errors: game, setup view, Lab | none | none |
| Fruit, table rocks, 3D pieces at the same moment | 2, 2, 111 | 2, 2, 111 |
| Place of the first flower | same | same |
| Stick figure, dot for dot | same | same |
| Time per frame, drawn in software | 650 ms | 588 ms |

The frame times are one short sample each, with the Lab open alongside: **not a speed-up**, just noise. This is tidying, not speed.
The pictures showed the same meadow, rocks and flowers; the kinds of fruit differ because they're picked at random.

**Found, not removed yet:**
- `city3d/depth-people.js`: `outlineOf()` goes through the whole "who's where" map for each new depth picture. Its result
  (`outline`, and `along`) isn't read by the game or the Lab. Both pass `buildOutline: false`, which nothing reads.
- `city3d/floor-mapper.js`: `loadCalibration`, `DEFAULT_CALIBRATION`, `setTilt`, `angleBetween`, `floorPoint`, `pictureSpot` and `heightAt`
  have no callers; `cameraRay` and `rayDirection` are only used by those.
- `wild-fruit-lab.html`: a comment says three.js comes from the internet; it's in `vendor/`.
- Outside `wild-fruit/`: not searched for sensor leftovers yet (list only, don't remove).

**Not checked:** the depth camera, a real camera picture with real skeletons in the setup view (the stick figure was tested with
made-up points), real speed, and the studio computer. `HEARTBEAT-GAMES-BUNDLE.md` wasn't rebuilt: it still holds the old copies.

**Next question, and why:** open question 1, the outlines. Unlike this run's pieces, that code *runs* for each depth picture, so
removing it saves a little work at the studio, and proving it needs a pretend depth helper, which task A2 needs too.

**Trial checks**
- **Browser:** yes, Chrome 159 started and drew the game in software, about half a second or more per frame at 640x360.
- **Slowest step:** the browser check, 93 s before and 82 s after (game and Lab at the same time). A scan of mine also hung for
  2 minutes because of a typing slip, and was stopped.
- **Push:** the first worked first time. The second is this one; the run's closing summary says whether it arrived.
- **In the way:** the websites above. A safety check also refused to delete an empty stray file that slip had made on the
  cloud computer, outside the project; it goes when that computer does. The daily look was cut to one search, on request, to save time.
- **Change in the brief or setup:** (1) allow a few more websites, or drop forums from the daily look; (2) A2 should add a
  small test script for Wild Fruit to `tools/`: `try-game.mjs` only plays the other two games, so each run writes its own;
  (3) test at 640x360 or smaller, since bigger is very slow without a graphics chip.
