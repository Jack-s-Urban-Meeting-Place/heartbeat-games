# Holiday journal

What each run asked, tried and learned. Newest run first. How it works: [`BRIEF.md`](BRIEF.md).

## Notes from the designer

These outrank everything except the brief's rules. Mark each one done, with the run's number. (None yet.)

## Pushes

At most 5 a day, 2 for each run. Add a line **before** each push, so it's counted in it.

| Date | Run | Push of the day | What it holds |
|---|---|---|---|
| 2026-12-23 | 1 (trial) | 1 | Section D (free passes) in the brief; a check that pushing from the cloud works |

## For the designer

Decisions, and things to watch for with real people or the studio hardware. (Nothing yet.)

## Open questions

Best first. A run with no task left takes the top one.

1. In Living City, can one person alone reach the full city by running between spots? (If so, where does the need for
   others come from?)
2. In Wild Fruit, what could happen *between* two people that neither could make happen alone?

## Finds

New ideas from the daily look online, newest first.

| Date | Find and link | Licence | What it could change here | Tried? |
|---|---|---|---|---|

## The map

Ideas tried, and areas nobody has looked at yet.

| Area | Tried | Result |
|---|---|---|

## Runs

Copy this for each run:

> ### Run N, date, branch
> **Question:**
> **Possible answers** (one unlikely):
> **Trying:** ... **It fails if:** ...
> **What happened** (with screenshots):
> **Not checked:**
> **Next question, and why:**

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
