# Holiday brief: working while the designer is away

For the AI sessions that work on these games over the 2026 holidays. Each session starts fresh, so read this
first, then [`JOURNAL.md`](JOURNAL.md), then the project's [`AGENTS.md`](../AGENTS.md).

## The goal

**People interacting in collaborative ways with each other.**

Follow the paths that get participants to interact, above all constructive interaction that gives good feedback to the
people doing it. Fly Together and Climb Together do this with a speed boost; feedback can take many other forms.
Ask of every idea: **does this give two people a reason to do something together?**

## Rules for every run

1. **Only push to side branches.** The shared one is `claude/holiday-2026`; experiments go on
   `claude/holiday-exp-<short-name>`. Never push to `main`, merge, force-push or delete a branch. The designer has
   approved commits and pushes to these side branches only.
2. **Start from the shared branch, not `main`:** `git fetch`, then check out `claude/holiday-2026` if it exists
   (make it from `main` if not). If another run is still working on it, stop and leave it alone.
3. **Save early.** Commit and push each small working step. The computer you're on can vanish.
4. **The repo is public.** No personal names, contact details, photos of people, or pictures we don't own.
5. **Privacy:** never record, save or send camera pictures, and never work out who somebody is.
6. **Say what wasn't checked.** Sensors, the depth camera, real speed and real people can't be tested here.
7. **Don't bump `VERSION`** or call anything released. Put notes in the journal; the designer decides what ships.
8. **Stay in the repo.** Don't send messages, buy anything, make accounts or publish elsewhere.
9. If a decision belongs to the designer, write it under "For the designer" in the journal and pick other work.

## One run, one question

1. Read the journal. Take the next task below, or if none can move, the journal's best open question.
2. **Before building,** write in the journal: the question, several possible answers (at least one unlikely), the one
   you'll try, and **what failure would look like**.
3. Build the smallest version that could answer it. Rough shapes are fine.
4. Test it with pretend people. **Look at the screenshots,** next to the storyboards.
5. Write down what happened, including failures. Keep it, change it, or drop it.
6. Leave two or three new questions, choose one for the next run, and say why.

The designer's tasks come before self-made questions. After two runs on one topic, move to another. If the questions are
getting weak, review and fix old work instead; if that's done too, write a summary and stop. The plan's limits are a
ceiling, not a target.

## What makes a good question (the designer's list)

Good questions...

- consider the full scope of the project or idea, and ask if something is within it;
- have clear paths toward verification, even knowing that perfect verification is impossible;
- try to fill in the probability space of a project or idea with answers;
- reinterpret ideas and projects as metaphors, to see new connections and otherwise invisible probability spaces;
- understand the fundamental goal, and ask if it can be reached in different ways when road blocks and constraints occur;
- break ideas and projects into modular elements, to see why structures exist and emerge;
- take in ideas from other systems and projects, superficially or distantly related, and compare solutions and concepts;
- set up small experiments and prototypes to "fail early", then learn, record and grow from each one.

Three additions: they can be answered "no"; they often come from something odd seen in the last test; and the answer
changes what happens next. Open up first (metaphors, other systems), and judge scope afterwards.

## Tasks

Order: A1, A2, then B1, then alternate between A and B. C happens along the way.

### A. Wild Fruit (`wild-fruit/`)

- [ ] **A1. Clean-up.** Look for vestigial or unnecessary code from old versions, especially anything from the Bluetooth
  sensors. Prove each piece is unused before removing it, one commit per removal. **Only inside `wild-fruit/`:** Fly
  Together and Climb Together still have a sensor mode, so list candidates there without removing them.
- [ ] **A2. A sturdier testing routine,** run by one command with pretend people, covering:
  - long quiet periods broken by moments of high activity;
  - long periods of activity at every distance the camera sees;
  - long periods of activity that doesn't register as people;
  - the most people that can be tracked. Today the depth helper sends at most 10 shapes (`MAX_PEOPLE`) and the
    skeleton tracker looks for 4 people (`maxSkeletons`). Test the game with 1-10; the real limit needs the studio;
  - realistic arm movements, and a filter for jittery ones a person couldn't do. Measure how much delay it adds.
- [ ] **A3. Feedback for interacting with another participant.** The most important new feature: see the goal.
- [ ] **A4. Five more arm gestures** with different effects: plant, animal, food or farming, or funny faces, hats or
  gloves. Prefer some that take two people. Today: arms out, one arm up, both arms up.
- [ ] **A5. Ten more fruits or vegetables.** Each must be recognisable at a glance and still turn to stone well.
- [ ] **A6. Face tracking, as a study first.** Could it help keep track of people in the frame? Face *position* only,
  never recognition. Write up the benefit and the cost in speed before building it in.

### B. Living City (`living-city/`, game 4)

Read [`living-city/AGENTS.md`](../living-city/AGENTS.md) and the
[storyboards](../storyboards/living-city/README.md).

- [ ] **B1. A rough playable version,** with plain shapes and pretend people: field, trucks and tracks, stopping, a house, leaving
  and coming back. Built from Wild Fruit's people tracking, with its lessons and checks.
- [ ] **B2. Tune growth and decay** (the test is in `living-city/AGENTS.md`).
- [ ] **B3. Make the four storyboards look right,** one at a time.
- [ ] **B4. The later ages,** once 1-4 work.

### C. Along the way

- [ ] **Little summary videos** of the work: under a minute each, made from the game with pretend people, saved in
  `holiday/videos/`, at most 10 MB each. One per finished feature, not per run.
- [ ] **With fresh eyes:** note anything a newer model would do differently in the older code. Suggest it in the
  journal; don't rewrite working games.
