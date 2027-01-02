# Heartbeat Games: guide for AI assistants (and people)

This is the project's memory: what it is, how it fits together, the decisions made so far
and why, and the known quirks. It's written to get any AI model, or any person, up to speed.
Keep it current when something important changes. (`CLAUDE.md` just loads this file for
Claude Code; other tools look for `AGENTS.md` directly.)

## Start here

**If you can read only one file,** read [`HEARTBEAT-GAMES-BUNDLE.md`](HEARTBEAT-GAMES-BUNDLE.md). It holds
all the documentation and source code in one text file (built by `tools/make-ai-bundle.mjs`). It's a
snapshot: if it disagrees with the real files, the real files win.

Otherwise, read in this order:

1. [`README.md`](README.md): what this is, for a first-time visitor.
2. **This file:** how it all works, the hard-won hardware facts, and the decisions made.
3. **The top of [`js/app.js`](js/app.js):** the game contract, i.e. how a game plugs into the shell.
4. **[`games/fly-together.js`](games/fly-together.js) and [`games/lib/`](games/lib/):** a complete game and its shared parts.
5. **[`docs/making-games/`](docs/making-games/):** how new games are designed (from storyboards), built, tested and shipped.
6. **Only when touching the hardware side:** [`js/sensor.js`](js/sensor.js) (Bluetooth) and [`heartbeat-launcher.ahk`](heartbeat-launcher.ahk) (Windows popups).

[`llms.txt`](llms.txt) is a short index of the project in the llms.txt format.

**Working while the designer is away (holidays 2026)?** Read [`holiday/BRIEF.md`](holiday/BRIEF.md) first: the goal, the rules
(side branches only) and the tasks. **Game 4, Living City,** has a rough first version, not on the menu: [`living-city/AGENTS.md`](living-city/AGENTS.md).

## Ground rules for changing things

- **The page runs from `file:///`, with no server.** So: no ES modules (Chrome blocks them on file://), only
  classic `<script src>` tags and globals. Offline-safe: no runtime downloads except the Google font,
  which falls back to a system font.
- **Kids first:** big visuals, few words, short rounds, nothing a child can break by mashing buttons.
  **Cooperation over competition.**
- **Calibrate every round, per player.** Never assume which wrist, or how the strap sits.
- **Every tunable number goes in a "Tuning" block** at the top of its file, with a plain-English
  comment and its units. Comments are written for a curious non-programmer, and for strangers (the project is open source).
- **Test with simulated sensors** (`node tools/try-game.mjs`; see `docs/making-games/testing.md`), and
  *look at the screenshots*. Bluetooth, the launcher and real-world speed can only be checked on the
  real laptop: say so, rather than claiming they work.
- **When you ship a change:**
  - Bump `VERSION` in `js/app.js`.
  - Update this file, `README.md` (the public front door) and `READ ME FIRST.txt` (for staff).
  - Rebuild the bundle: `node tools/make-ai-bundle.mjs`.
  - Add a line to **History** at the end of this file, and keep the footer's "Built with Claude Code
    <version> (model: <model>)" credit (in `heartbeat-games.html` and the README's Licence section) current.
- **New games and big changes:** follow the playbook in `docs/making-games/` (Claude Code: the `new-game`
  skill in `.claude/skills/new-game/` points there).
- **Licences:** code is MIT and art/docs are CC BY-SA 4.0. Only add third-party material whose licence
  allows it, and credit it in the README. Never commit pictures we don't own (see "Open source" below).

## What this is

Movement games for a public drop-in **movement studio** (lots of kids). Players
wear a **Polar Verity Sense** optical sensor on the wrist; a Windows laptop runs
the games full screen in Chrome; a **Stream Deck MK.2** is the controller. It must
be simple enough for a **volunteer** to start: turn on laptop, turn on sensors,
double-click "Start Heartbeat Games", wait for "All set!".
**Since 2.33.0 the studio is moving to the Orbbec Astra 2 depth camera** (`controls: "camera"` in config.js; see
"Camera mode" below): turn on the laptop, double-click "Start Heartbeat Games", and players hold their arms out to join.

Current version: **2.36.7** (shown bottom-right on screen; set in `js/app.js`).

## Folder layout

```
README.md               the public-facing overview: keep it up to date
AGENTS.md               this guide (CLAUDE.md just loads it, for Claude Code)
llms.txt                a short index of the project for AI tools
HEARTBEAT-GAMES-BUNDLE.md  generated: every doc and source file in one text file (tools/make-ai-bundle.mjs)
LICENSE                 MIT (the code); LICENSE-ART.txt: CC BY-SA 4.0 (storyboards, art, pictures, docs)
heartbeat-games.html    page layout and styling; loads the scripts below in order
index.html              the "play online" front door (GitHub Pages opens it): opens heartbeat-games.html?keys
.nojekyll               tells GitHub Pages to serve the files as they are
images/                 the README's buttons (play-online-button.svg, download-button.svg)
config.js               SETTINGS: sensor IDs, sample rate, default round length
camera.html             opens heartbeat-games.html?camera (camera mode)
js/camera-mode.js       camera mode (an experiment): a camera watches the players' arms instead of the sensors
js/pose/                camera mode's body tracking: pose-settings.js (every setting), pose-finder.js (MediaPipe Pose),
                        pose-controls.js (skeleton → arms out, tilt, climbing; the pretend wrist sensor),
                        player-tracker.js (who's who, joining), pretend-people.js (made-up players for testing)
js/depth-source.js      camera mode with the Orbbec depth helper: each person tracked on their own cut-out
js/keyboard.js          keyboard mode (the "play online" version): keys pretend to be the sensors
js/sensor.js            Polar Bluetooth connection + accelerometer decoding (proven; change rarely)
js/app.js               shell: setup screen, menu, controller buttons, reconnection, game runner,
                        and THE GAME CONTRACT (documented at the top of the file)
js/vendor/three.min.js  three.js r158 (last version with a classic single-file build; MIT)
js/vendor/mediapipe/    camera mode's body tracker, kept so no internet is needed: @mediapipe/tasks-vision 0.10.14 (vision_bundle.mjs,
                        wasm/) and the pose models (models/: lite, full), Apache 2.0 (LICENSE, ABOUT.txt there)
games/lib/flight.js     flying-game gameplay: valley shape, Wings calibration, Launch (nest) sequence
games/lib/flight3d.js   flying-game 3D world: terrain, ecosystems, river, plants, rocks, arches, sky, birds, nest, camera
games/lib/glow.js       the soft glow round the brightest things and the darker corners (HG.glow; both 3D games)
games/lib/photo-finish.js  end-of-round photo: freeze the last frame, zoom on the players, pull back into a
                        Polaroid on the right with the game's words on the left (any canvas game can use it)
games/lib/crow.js       the realistic low-poly crow: Fly Together's birds since 2.5.0 (see "Crow model" below)
games/lib/crow-model.js GENERATED (blender/export_crow.py): the crow's version-2 skin, made in Blender
blender/                the crow's source in Blender: crow.blend (the saved scene, opens on "Crow"; textures
                        linked from textures/), build_crow.py (builds the model on the skeleton),
                        export_crow.py (writes games/lib/crow-model.js), crow-skeleton.json (joint positions,
                        from tools/crow-skeleton.cjs), textures/ (the painted feather pictures); and the same set for
                        the chameleon (chameleon.blend, build_chameleon.py, export_chameleon.py, chameleon-skeleton.json
                        from tools/chameleon-skeleton.cjs, textures/cham_*.png) and the cat (cat.blend, build_cat.py,
                        export_cat.py, cat-skeleton.json from tools/cat-skeleton.cjs, textures/cat_*.png);
                        model_kit.py (shared building helpers, used by build_cat.py) and export_model.py (the
                        shared exporter behind export_chameleon.py and export_cat.py)
games/fly-together.js   button 1: one OR two players (see below)
games/climb-together.js button 2: one OR two players (see "Climb Together" below)
games/wild-fruit.js     button 3 (since 2.36.0): opens Wild Fruit, its own page (see "Wild Fruit" below)
wild-fruit/             Wild Fruit (made in JUMP's Detection Games project; its main copy since 2026-12-18; AGENTS.md there
                        holds its full notes): wild-fruit.html (the game), wild-fruit-lab.html
                        (its Game Lab), fruit/ (all its code; settings in fruit/fruit-settings.js; heartbeat-door.js = BACK to
                        the menu), depth-bridge/ (its own depth helper, ports 8792/8793), vendor/three/ (three.js 0.170, MIT),
                        city3d/, pose/, shared/ (small helpers it shares with the Detection Games), images/ (the JUMP logo)
games/lib/climb3d.js    Climb Together's 3D world: the level data (level.SECTIONS, ledges, perches), the nine
                        sections built in code, the level camera, and the camouflage render pass
games/lib/chameleon.js  the chameleon (climbing walk, swivelling eyes, curling tail, camouflage): its skeleton and movement
games/lib/chameleon-model.js  GENERATED (blender/export_chameleon.py): the chameleon's version-2 skin, made in Blender
games/lib/cat.js        the cat (stand, walk, sit, crouch, leap; look, hiss, squint): its skeleton and movement
games/lib/cat-model.js  GENERATED (blender/export_cat.py): the cat's version-2 skin, made in Blender
games/lib/creature-kit.js  shared parts for animals: Tube (bendy bodies/tails), reach (two-bone legs), aim (point a
                        joint), limb, camoMaterial (fades into the picture behind it), skinAssets + bindSkin
                        (wrap a Blender-made skin round an animal's joints)
games/examples/         not loaded: game-template.js (start new games here), energy-bars, tilt-zone,
                        freeze (the old button-3 placeholder), retired valley-flight
games/archive/          not loaded; old prototypes kept for reference (flock-flight, game-2, valley-flight)
games/art/              pictures games show: introArt (fly-together-pose.svg, climb-together-pose.svg; plain SVG,
                        editable in any vector app) and menuArt (fly-together-menu.jpg, climb-together-menu.jpg)
docs/making-games/      the playbook: storyboards → describe back → check → build → test → ship, plus
                        storyboards.md, sensor-and-feel.md, testing.md
streamdeck/             key pictures for the Stream Deck (game-1, game-2, start, back; 144 x 144 PNG) + how to set them
storyboards/<game>/     the designer's whiteboard storyboard photos, one folder per game, named by panel, each
                        with a README saying what each panel became. unpublished/ subfolders and
                        crow-model/references/ hold photo-based or stock pictures: kept locally, never published.
heartbeat-launcher.ahk  AutoHotkey v2: opens Chrome kiosk, connects players, clicks pairing popups
setup.bat / setup.ps1   one-time install: Task Scheduler task (runs launcher as admin) + desktop shortcut
tools/depth-bridge/     the depth helper (Python + Orbbec's SDK): finds people in the play zone by depth and sends
                        them to camera mode (README.md there); its own Python is in python/ (not published)
third-party/            NOT published: Orbbec's SDK source and examples (pyorbbecsdk, OrbbecSDK_v2), for reference
tools/                  Game-Lab.html (every 3D piece and both whole levels, to look at and mark up; its parts in
                        tools/game-lab/; see "Game Lab" below), try-game.mjs (simulated-sensor test runs),
                        try-wild-fruit.mjs (the same for Wild Fruit), test-wild-fruit.mjs (its long test, on a pretend clock), test-who-is-who.py and .mjs (painted bodies for its depth helper's real code: who keeps their number and fruit), measure-cost.mjs (what a picture costs, beside an older version), make-ai-bundle.mjs, and crow-skeleton.cjs
                        (joint positions for Blender)
lab-notes/              notes the designer leaves in the Game Lab (a picture + a notes file per save); only its
                        README (how to read them) is published
.claude/skills/new-game/  a pointer for Claude Code to docs/making-games/ (the real playbook)
UIA.ahk                 NOT included (another project's file): Lib/UIA.ahk of the UIA-v2 project (Descolada, MIT)
                        on GitHub; known to work: 1.1.3. GET-UIA.txt says where to get it and where to put it;
                        setup.ps1 offers to download it, and the launcher says what to do if it's missing
```

To add a game: a new file in `games/`, a free `key`, and a script tag in `heartbeat-games.html`.

## How the pieces talk

- **Page → launcher:** the window title, e.g. `Heartbeat Games | P1:ready P2:connecting-pairing`.
  States: `idle, connecting, settling, ready, failed, reconnecting`; the part after `-` is the
  current connection step (logged by the launcher). Since 2.2.1 the page's latest problem may follow,
  numbered: `… | note 3 P2 Reconnect attempt failed - …` (colons become " -"); the launcher copies
  each new note into the log as `Page, Player 2: …`. Page errors were otherwise lost on close.
- **Launcher → page:** keyboard shortcuts (a key press counts as a user gesture for Chrome):
  `Ctrl+Alt+Shift+F1/F2` connect player 1/2, `F3` "Windows finished pairing", `F4` disconnect both.
- **Stream Deck → page:** `Ctrl+Alt+Shift` + `1..9` open game, `S` start, `B` back
  (twice during a round; the second press returns to the menu). `F9` = demo mode (fake sensors).
- **Staff (launcher):** `Ctrl+Alt+Shift+R` reconnect, `X` or `Alt+F4` tidy close (sensors back to
  normal mode), `P` pause popup helper, `D` snapshot the Pairing window into the log.

## Sensors and Bluetooth: hard-won facts

- Standard heart rate service works, but **the sensor demands pairing** before it streams.
  On the studio's **Logitech BT adapter**, permanent pairing (Windows Settings) breaks the
  connection; **temporary pairing via the popup works**. Each new connection re-pairs (~60 s).
- The pairing flow has **three popups**: Chrome's picker ("file:/// wants to pair"), Windows'
  "Add a device. Tap to set up your Polar Sense…" notification (must be tapped), and the
  "Pair Device" window (Allow; AutomationId `ButtonOk`). The launcher handles all three via
  UI Automation, **only for sensor IDs in config.js**, and needs admin rights.
- Windows doesn't expose "connection succeeded" text; pairing is done when the Pair Device window
  **switches away from the "Do you want to allow this?" question** (~60 s after Allow). Closing it
  earlier breaks the connection. The launcher hides the Pairing/Settings windows off-screen
  (not minimised: that can pause them).
- Accelerometer comes via Polar's PMD service (UUID `fb005c80-…`), documented in the
  polar-ble-sdk repo. Data arrives in **packets (~0.7 s at 52 Hz)**; that bundling is the main
  latency. **SDK mode** (fast mode) allows 104/208/416 Hz but **turns heart rate off**; the games
  use SDK mode at 416 Hz. The mode persists until told to stop or the sensor is switched off,
  hence the tidy shutdown. Verity Sense **skin contact is unreliable** (Polar says so); don't use it.
- A sensor still in fast mode sends no heart rate, so the "first reading means paired" check
  times out after 25 s and carries on anyway.
- Every Bluetooth step has a time limit (`withTimeout` in sensor.js) so a hung step becomes a
  failed attempt and is retried, never a permanent hang.
- Auto-reconnect: the page keeps the chosen sensor and retries `gatt.connect()` every 4 s
  (no picker, no click needed); the launcher handles the re-pairing popups.
- **Sleep breaks everything** (Bluetooth off, both sensors drop). Since 2.2.1 the launcher asks Windows
  to stay awake with the screen on while it runs (`SetThreadExecutionState`, like a video player;
  `KEEP_AWAKE`). This doesn't stop sleep from closing the lid or pressing the power button.
- **After a wake (2026-10-22 log), reconnects looped for 5 minutes:** Player 2's Pairing window appeared
  ~1 s *after* the launcher had given the go-ahead, the page moved on to Player 1, and when Player 1's
  attempt ended the launcher closed "its" Pairing window, which was really Player 2's, ~28 s in, which
  broke that pairing; repeat. Fixed in 2.2.1: the launcher reads which sensor a Pairing window is for
  and never closes another player's window mid-pairing (closes it once done), and waits up to
  `LATE_PAIRING_WAIT` (12 s) for a Pairing window before the go-ahead. Why Player 1's connection also
  dropped during its 25 s fast-mode wait is still unknown: the new page notes should show it.

## The game contract (summary; full version at top of js/app.js)

`HG.registerGame({ key, name, icon, colour, howTo, introArt?, menuArt?, fullScreen?, needs: "motion", roundSeconds,
countdown: false?, clock: "manual"?, start(ctx), update(ctx, dt), end(ctx), showResults(el, result)?, cleanup(ctx), warmUp()?, launch()? })`.
`launch` (since 2.36.0): instead of a START screen and a round, the button just calls it (no `update` needed): for a
game that is its own page, i.e. Wild Fruit.
`warmUp` (since 2.26.0): a list of small steps that get the game ready in the background (see "Getting ready in the
background" below).
`menuArt` (since 2.6.0): a picture on the game's menu tile instead of the emoji icon. `fullScreen` (since 2.6.0):
during the countdown and play the stage fills the screen; the title + clock shrink to the top-left and the BACK
hint to the bottom-right (white with a shadow); the player chips hide; a `.fl-hud` moves down below the title.
The menu always shows `MENU_SLOTS` tiles; numbers without a game are greyed "Coming soon", and pressing
one (e.g. button 3) shows a short "Game N is coming soon!" notice (cleared when a game opens). **Since 2.28.0** the
designer is debuting just the two games: `MENU_SLOTS` is 2, so the menu is two tiles, each half the screen (**3 since 2.36.0**, with
Wild Fruit: three tiles, each a third), and a
tile with `menuArt` (class `has-art`) is filled by its picture, with the button number in a badge of the game's
colour at the top and the name over a fade of that colour at the bottom. The pictures (`games/art/*-menu.jpg`,
1200x1000) were re-shot from the new graphics: Fly Together's birds flying up the High Desert canyon toward a stone
arch, with their shadows; Climb Together's chameleons on the sunlit bookshelf with the cat eyeing them (from a
one-off script that drives `HG.flight3d` / `HG.climb3d` directly; other candidates were the Alpine, the Deep
Desert, the plants by the window and the very top at golden hour).
`showResults` (since 2.4.0) lets a game draw its own results screen from what `end()` returned; if it's
missing or throws, the shell shows the plain headline and detail (so `end()` should still return those).
`ctx`: `stage, players, phase, elapsed, remaining, endRound(), startClock(), state`.
Player view: `n, name, colour, connected, energy() 0..1, motion() mG, tilt(), up(), latest()`.
A game that throws is stopped and the menu returns; other games keep working.

## Wild Fruit (button 3, since 2.36.0)

The designer's fruit meadow from JUMP's Detection Games project, "done for now" and brought to the studio as game 3.
Everyone the depth camera sees becomes a walking 3D fruit (apple, pear, banana, grapes, carrot) with stick limbs and a
face; holding still for 3 s turns it into a rock (it wakes as a different fruit); gestures from the skeleton's arms:
both up = singing (and a singing rock if you also hold still), one up = toothy grin, arms out = crows land on you
(the Heartbeat Games' crow, `games/lib/crow.js`). **Since 2.36.6:** a "lump" (a shape the depth camera sees that isn't a fruit or a
rock yet: someone running in, half hidden) gets a cloud of butterflies, 5 growing to 12 as it gets closer to decided
(`wild-fruit/fruit/butterflies.js`), and each new fruit or rock appears in a puff of smoke while the butterflies fly off. **Since 2.36.7:** with pretend people (no depth camera: a laptop, or online) the
mouse is a person too (`wild-fruit/fruit/mouse-person.js`): a lump while it moves fast, caught as a fruit once slow for 1 s;
hold W both arms up, A+D arms out, A or D one arm up (D is an arm then: the setup view is Shift+D). The room's tables and chairs become rocks; a little storm and a
rainbow every 2 minutes; a farm with a tractor far away. No rounds: it plays until BACK. Its full notes are in
**[`wild-fruit/AGENTS.md`](wild-fruit/AGENTS.md)** (brought over from the Detection Games project on 2026-12-18: this folder is now
Wild Fruit's main copy; the Detection Games copy is older and no longer updated), its storyboards in `storyboards/wild-fruit/`, and
every setting is in `wild-fruit/fruit/fruit-settings.js`.
- **Why its own page and helper:** it uses three.js 0.170 as a module (the games use r158 as a global), and the depth
  camera differently: a 10 m play zone (the games' is 1.2-4 m) and the room's still furniture (`things`), with its own
  version of the depth helper (`wild-fruit/depth-bridge`, ports 8792/8793; the games' is 8790/8791). Only one program
  can use the camera at a time, so the launcher swaps helpers.
- **The swap** (camera mode with the launcher): button 3 → `games/wild-fruit.js` `launch()`: stops the page's colour
  camera tracks (so the new helper can read the camera's calibration as it starts), adds `" | switch:fruit"` to the title
  (`HG.setTitleNote`), and polls `http://localhost:8793/` until Wild Fruit's helper answers, then goes to
  `http://localhost:8793/wild-fruit/wild-fruit.html?swap&back=<menu address>`. The launcher's `WatchForWildFruit` timer
  (500 ms) sees the title, stops the games' helper, sets `activeHelper := "fruit"` and starts Wild Fruit's (the same
  Python, `tools/depth-bridge/python`), showing its loading window. In Wild Fruit, `fruit/heartbeat-door.js` keeps the
  title starting "Heartbeat Games | P1:" (so `GamesWindow()`, Alt+F4 and Ctrl+Alt+Shift+R still work; R restarts
  whichever helper is active) and on BACK (Ctrl+Alt+Shift+B, 1 or 2; or 9/Esc) does the same the other way:
  `" | switch:games"`, waits for 8791, returns to the menu address. Both helpers are `depth_bridge.py`, so
  `StopDepthHelper()` (closing time) stops either. If no launcher swaps helpers (opened by hand), the menu says so
  after 40 s and reloads.
- **Elsewhere** (keyboard mode online, the wrist sensors): button 3 opens Wild Fruit straight away with pretend people
  (`?demo`); BACK returns. (`HG.playingByCamera` says which: `HG.cameraMode` becomes camera-mode.js's object.)
- **No internet needed:** three.js 0.170 is in `wild-fruit/vendor/three/` (three.module.js and OrbitControls.js for the
  Lab); the body tracker is the games' own `js/vendor/mediapipe`; the crow is `games/lib/`. Wild Fruit's helper serves
  the whole Heartbeat Games folder at 8793, and falls back to `tools/depth-bridge/camera-calibration.json` if it has
  no calibration of its own yet.
- **Menu picture** `games/art/wild-fruit-menu.jpg` (1200x1000, posed with pretend people: a singing carrot, a pear, a
  grinning bunch of grapes, the rainbow over the farm). Stream Deck key `streamdeck/game-3.png` (set up once: see
  streamdeck/README.txt). Tile colour apple red.
- **Tested** (2026-12-17, this laptop, Chrome via the browser pane): the menu's three tiles; keyboard mode 3 → Wild Fruit
  with pretend people → Esc → menu; camera mode (`?camera=pretend`) 3 → title note → Wild Fruit from its helper (run with
  `--serve-only`) with the launcher's title → Ctrl+Alt+Shift+B → `switch:games` → menu; Wild Fruit and its Lab with no
  internet requests; the launcher passes the AutoHotkey syntax check.
- **Smoothness (since 2.36.2; it stuttered on the studio computer, an HP Z2 Mini G5: i7-10700, built-in Intel graphics, 16 GB):**
  the skeleton tracker runs in a background worker (`wild-fruit/pose/pose-worker.js`, `PoseFinderWorker` in pose-finder.js;
  `trackerInBackground`, `trackerOn` in fruit-settings.js), so drawing never waits for it; the sun's shadows are drawn once per
  frame (not once per camera) and the far scenery only in its strip (finish-pass.js); and `fruit/quality.js` tests the
  `qualityLevels` when the game opens ("Getting the meadow ready…") and keeps the best that keeps up, stepping down while playing
  if frames come late. Shown in the setup view (D). **Not yet run:** the real swap by the launcher on
  the studio computer with the Astra (the helpers stopping and starting, ~15 s each way).
- **Graphics crashes (since 2.36.5):** with four players the drawing died once (white screen, little sad face; the page itself
  and the tracking kept going). `HealthReport.watchGraphics()` in js/health-report.js now watches Wild Fruit's, Fly Together's and
  Climb Together's 3D canvases: on a lost WebGL drawing it writes "GRAPHICS CRASHED" and what was happening in health-log.txt and
  reloads the page after `GRAPHICS_RELOAD_WAIT` (3 s): Wild Fruit then starts one quality level lighter (`lighterAfterCrash`);
  the games come back to the menu. With the wrist sensors the games don't reload (it would disconnect them): Chrome gives the
  drawing back by itself. Likely causes on the studio computer (not yet confirmed): built-in Intel graphics sharing memory, an
  old graphics driver, or Windows resetting the graphics after a frame over ~2 s.

## Play online: keyboard mode (since 2.30.0)

The designer wanted the games playable on the web through GitHub Pages:
**https://jack-s-urban-meeting-place.github.io/heartbeat-games/** (Pages serves the repository's `main` branch from its
root; `.nojekyll` serves the files as they are). `index.html` opens `heartbeat-games.html?keys`; without `?keys` (or
`HG_CONFIG.controls = "keyboard"`) the page is the studio version, with sensors, exactly as before.
- **Keys pretend to be the sensors** (`js/keyboard.js`, `HG.keys`): Player 1 A/D tilt and W climbs, Player 2 ←/→ tilt and ↑
  climbs (by key position, `e.code`, so other keyboard layouts work). Each player's pretend sensor sends readings like a real
  one, five at a time every 100 ms at 52 a second, made the way tools/try-game.mjs's simulated sensors make them: a tilt key
  turns "up" by `TILT_DEGREES` 25 (eased over `TILT_EASE`), and holding climb swings it `CLIMB_SWING` 35° back and forth
  `CLIMB_RATE` 1.2 times a second with extra jiggle. **So the games aren't changed:** their calibration steps learn the keys
  (pressing A at "tilt to the left" teaches "left"), who's playing is decided the same way (a player who never presses
  anything is left out), and all the tuning stays as it is.
- **Buttons:** the plain number keys stand in for the Stream Deck (app.js turns them into its Ctrl+Alt+Shift keys): 1 and 2
  open the games, 0 is START, 9 is BACK (Esc too). On-screen words name them (`START_KEY`, `BACK_KEY` in app.js).
- **No setup screen:** straight to the menu, which shows a card of the keys (`.keys-help`). Games can give `keysHowTo` and
  `keysArt` (`games/art/*-keys.svg`) for their START screens, and check `HG.keyboardMode` to word instructions for keys
  (the Fly nest checklist in flight.js, Climb's escape checklist). On a phone or tablet a note says to use a computer.
- **Tested** by serving the folder over http (like Pages) in the hidden test browser and pressing the keys: both games'
  starts, flying, steering ("In sync!"), and Climb's whole escape and climbing together, with no errors. Real speed depends on
  the visitor's computer (the 3D needs a reasonable graphics chip).

## Camera mode: playing without sensors (since 2.31.0, an experiment)

The designer got an **Orbbec Astra 2** depth camera (mounted about 81" up, above a 72" TV) and wanted Fly Together
driven by body tracking. **Orbbec has no body tracking for the Astra 2** (2026-12 research: Orbbec SDK v2 is depth/colour/IR
only; the K4A wrapper with Microsoft's body tracking is for Femto cameras only; the old Astra SDK tracker's licences are
dead; the only option found, Nuitrack, is paid and in beta for the Astra 2). So camera mode reads its **colour camera**
(standard UVC: it shows up as a webcam) with Google's free **MediaPipe Pose** in the browser. Depth isn't needed: Fly Together
only needs the slope of each player's arms.
- **Where it came from:** the body tracking (`js/pose/`) was built and tested with pretend players in JUMP's Detection Games
  project (`pose/`), designed for this; copied here (both MIT JUMP projects). Changes there may be worth bringing here.
- **How it works** (`js/camera-mode.js`, `?camera` or `camera.html`): MediaPipe finds up to 4 skeletons (`maxPeople`) once per
  camera picture; `PlayerTracker` follows who's who, ignores people too small (far away, `minShoulderWidth`), and gives a spot
  to whoever holds arms out like wings for `joinSeconds` (Player 1 on the left of the mirrored picture, Player 2 on the right),
  freeing it after `leaveSeconds` gone. `BodyControls` reads arms out, tilt (the wrist-to-wrist line, + = leaning left, as
  keyboard mode's A), climbing (hands up, reaching alternately) and flapping, in shoulder widths. `PretendSensor` turns them into
  Polar-like readings with keyboard.js's recipe, fed to `player.addSamples()`: **the games aren't changed**, and the nest's
  "hold your wings out" / "tilt to the left" calibration learns the camera like a sensor. A free spot sends "a sensor on a
  table" readings (`idleNoise`), which the games already leave out (solo).
- **The camera:** one whose name matches `preferCamera` (Orbbec/Astra) and not `avoidCamera` (depth/IR), else the usual one;
  `?camera=<part of a name>` picks another; `?camera=pretend` uses `PretendPeople` (a Fly round: stand, wings level, lean left,
  level, then bank both ways). The console says which camera it uses and lists them all.
- **On screen:** a little picture (`.camera-preview`, `previewWidth`) of the dimmed, mirrored camera with stick figures in the
  players' colours, "Player 1/2" labels, and "Arms out to join!" with a filling ring; bottom-left during play, top-right on the
  menu. `showCameraPicture: false` shows stick figures only. A menu card says how to join; number keys are the buttons
  (1, 2 games; 0 Start; 9 Back), as in keyboard mode. The player chips hide (the picture shows who's playing).
- **No internet needed (since 2.34.0)** when the page comes from a web address: the tracker and its lite and full models are kept in
  `js/vendor/mediapipe/` (Apache 2.0, unchanged copies: npm `@mediapipe/tasks-vision` 0.10.14 and Google's storage; the lite
  model's SHA-256 matches Hugging Face's listing; the full model's differs from that listing but is the file the games always used),
  and pose-finder.js uses them when `location.protocol` is http(s). The depth helper serves the games folder at
  http://localhost:8791 (`GAMES_PORT`; ThreadingHTTPServer, this computer only, .mjs/.wasm types set), and the launcher opens
  `http://localhost:8791/heartbeat-games.html?camera=depth` (falls back to the folder if the helper can't run). Checked with every
  non-localhost request blocked: all three trackers loaded (only the Google font failed, which falls back). The helper now starts
  its two servers first and waits for the camera (`CAMERA_RETRY`), and reconnects if it's unplugged (not tried: unplugging).
- Opened straight from the folder (file://), it still needs the internet: MediaPipe 0.10.14 from jsDelivr and its model from Google's storage, as in Detection
  Games), so it isn't offline-safe yet; vendoring the files would fix that. Chrome asks for the camera (from file://, each time).
- **Tested** (hidden test browser): with pretend players, joining, the whole nest start, take-off, each player steering their own
  bird both ways, "In sync!"; with Chrome's test camera, the camera opening and MediaPipe loading, no errors. **Not yet tried with
  real people or the Astra.** Things to watch then: the steep view from 81" up (tilting the camera down ~20-25°, or mounting lower,
  may help), `armsOutSpan` and `tiltMaxDegrees` for kids, and the tracker's lag. **Climb Together** (since 2.35.5): climbing = hands
  up, reaching one after the other; steering = the line from the middle of the hips to the middle of the hands (lean or reach to
  a side; `climbLeanGain` 2.5), not the shoulders (they rock with each reach). Tested whole rounds with `?camera=pretend-climb`;
  not yet with real climbers.

### The depth helper (since 2.32.0): keeping overlapping players apart

The designer saw occlusion trouble (overlapping players' skeletons merging or swapping) and asked to use the Astra's depth,
keeping in mind that a real session can be a chaotic room full of waiting people (so no "empty room" baseline).
- **tools/depth-bridge/** (Python 3.13/3.14, `pyorbbecsdk2` 2.1.3, OpenCV, websockets; `start-depth-helper.bat` sets up a
  `.venv` the first time). It reads **only the Astra's depth camera** (800x600 Y16 at 30 fps; since 2.35.4 Chrome reads the colour camera: they share it fine),
  lined up with the colour picture by astra.py itself (depth → 3D → the colour camera's view, with the camera's calibration, read at
  the start with colour on and kept in `camera-calibration.json` for restarts while Chrome has the colour camera; ~2 ms),
  worked on at a quarter size (320x180). Per picture (`people.py`): find the floor by itself (RANSAC on the lower part of the
  picture, refreshed every `FLOOR_EVERY` s; measured 1.99-2.05 m camera height on the real mount, matching 81"); keep points
  inside the **play zone** (`ZONE_NEAR`-`ZONE_FAR` along the floor, ±`ZONE_HALF_WIDTH`, `PERSON_LOWEST`-`PERSON_HIGHEST` above
  it); cut at **depth jumps** over `DEPTH_EDGE` (separates people one behind the other); leave out spots **unchanged for
  `STILL_SECONDS`** (furniture, learned as the room goes on; tolerance `STILL_TOLERANCE` per metre, as the jitter grows with
  distance; people the game confirmed are never learned); connected pieces tall (`MIN_PERSON_HEIGHT`) and big
  (`MIN_PERSON_AREA`) enough are people, nearest `MAX_PEOPLE`; ids kept by **floor position** (`MATCH_DISTANCE`,
  `KEEP_SECONDS`). Sends one binary WebSocket message per depth picture on ws://localhost:8790 (JSON people list + a
  320x180 "who's where" label map; format at the top of depth_bridge.py). `--show` opens a setup window; `--save-debug`.
- **Skeletons (since 2.35.4):** Chrome finds them in its own colour picture, exactly as with the colour camera alone (one MediaPipe
  tracker, `maxPeople` bodies). **js/depth-source.js** (`HG.DepthSource.assign()`) then gives each skeleton the depth person under
  its shoulders, hips, chest and belly (votes on the label map) as `trackId`, which `PlayerTracker` matches on first (by position
  only for someone re-found under a new id; two skeletons on one depth person: the id goes to the surer one); **leaves out**
  skeletons with nobody under them once the floor is known (outside the play zone); and marks **unseen** any joint landing on a
  person nearer the camera (hidden behind them). The page waits for the helper's first map before opening the colour camera (the
  helper reads the calibration with colour on at its start), asks for each map (`{next: true}`), and sends `{confirmed: [ids]}` at
  least twice a second (the helper forgets after 1 s). (2.32-2.34: the page ran a tracker per person on cut-outs of pictures sent by
  the helper; 2.35.0-2.35.3: the helper did that in Python: both slower to feel. Per-person cut-outs could come back in the page if
  overlapping skeletons still merge.)
- **Tested on the real Astra (no players):** floor found, 30 fps, the near furniture learned and dropped after ~20 s, the far
  furniture after the distance-based tolerance fix; the game connected, showed the Astra's picture, and confirmed a person
  walking through the room (helper id → their own tracker). **Not yet tried:** two players overlapping, joining and flying.
  Not handled yet: two people touching side by side at the same distance (one blob: one of them is tracked); a crowd at the
  front of the zone (the nearest `MAX_PEOPLE` blobs are sent). Ideas: split wide blobs; pick players by arms-out among more
  candidates; record real sessions to tune `DEPTH_EDGE`, `STILL_SECONDS` and the zone.
- **The desktop shortcut does it all (since 2.33.0, for the studio docent):** `controls` in config.js ("camera" or
  "sensors"; the address's `?sensors`, `?keys` or `?camera` overrides it, and tools/try-game.mjs uses `?sensors`). With
  "camera", heartbeat-launcher.ahk: skips UIA.ahk, sensor IDs and the pairing-popup watchers; starts the helper hidden
  (`tools\depth-bridge\python\python.exe depth_bridge.py`, window hidden, else a .venv's, else start-depth-helper.bat in a window
  for a first-time setup); waits until
  it answers at `HELPER_URL` (WinHttp; ~13 s on the real camera; `HELPER_WAIT` 25 s); opens Chrome's kiosk at
  `heartbeat-games.html?camera=depth` (with `--use-fake-ui-for-media-stream`); Ctrl+Alt+Shift+R restarts the helper; Alt+F4 /
  Ctrl+Alt+Shift+X close Chrome and stop the helper (also on the launcher's exit). With `?camera=depth` the page waits for
  the helper (retrying every few seconds) instead of falling back to the colour camera, and if the helper stops, it
  reconnects by itself. setup.ps1 skips UIA.ahk with "camera". Checked: the launcher loads (`AutoHotkey64.exe /ErrorStdOut
  /iLib nul` loads without running: the way to syntax-check), its helper start/check/stop code on the real camera, and the page
  waiting then connecting. **Not yet run end to end:** the desktop shortcut itself (it asks for admin and opens a kiosk).
- **Order matters (when starting by hand):** start the helper before opening camera.html (it owns the camera; camera mode falls back to the colour
  camera, i.e. the Astra itself, if the helper isn't found).

## Getting ready in the background (since 2.26.0)

The designer saw little stutters on the studio laptop after the lighting work. Most came from things the graphics
card prepares the first time they're seen (a shader for each kind of surface and light, each picture uploaded): the
start of a round, the first cat or crow, the first hide (camouflage draws the world a second way), the first
desert, the valley. Now, while the sensors connect, `warmUpGames()` in app.js runs each game's `warmUp()` steps one
at a time (`WARM_UP_FIRST` 1.5 s after the page opens, then `WARM_UP_PAUSE` 150 ms apart; never during a round; a
failing step skips the rest of that game's). `HG.climb3d.warmUp()` builds the scene and draws it in a hidden
full-size view from each part of the climb, with the cat, the crow, hiding, the very top and the valley;
`HG.flight3d.warmUp()` draws the nest and a stretch of each ecosystem. About 10 s in tests; when done, `HG.warm`
is true and the console says "games ready".
**The catch, found by measuring:** the browser puts drawing off until it must show it, so the warm-up's drawing
was all done in one go when the first round started (a 13 s frame in tests, worse than none). So each step reads
one dot back from the graphics card (`gl.readPixels`), which forces the drawing to happen then; `gl.finish()` was
not enough. Measured in the test browser (software drawing, so slow overall): Climb Together's start went from a
4 s frame to 0.7 s, the hitch at the first hide (1.3-1.9 s) is gone, and Fly Together starts with none.
`?nowarm` on the page's address skips it (for comparing). `try-game.mjs` has `--warm` (wait for it before opening
the game), `--no-warm`, and `--frames` (frame times and any frame over a second, with when).
Also: Climb Together's soft-light strengths are set on a list of materials gathered once per round, no longer by
walking the whole scene each time the light changes.

## Fly Together (button 1)

- **START screen** (since 2.3.0): `games/art/fly-together-pose.svg`, redrawn from the Player_wearable
  storyboard: both players (orange, purple) standing arms out, sensor on top of one wrist (pulsing
  ring), green seesaw arrows, arms gently tilting together. Shown on a white card left of the howTo
  text (`introArt`); games without introArt keep the centred text layout.
- **Full screen during play** (since 2.6.0; `fullScreen: true`), and a cropped screenshot on its menu tile.
- **Nest start** (from storyboards): birds in a nest on a branch; checklist: hold wings out
  (steady 1.5 s, learns "level"), tilt to the left (learns "left", so either wrist works),
  wings level… 3, 2, 1 (waits until wings are level, the fix for "launching while leaning").
  Take-off: camera pulls back to a wide shot, birds fly off, tree and nest pass beneath.
  The round clock starts at take-off.
- **Who's playing** is decided at the tilt step: a player who never tilts is left out.
  If their sensor barely moved all round (on a table, peak energy < 0.2) the wait is ~1.2 s;
  if it moved, up to 5 s. Nobody tilts → keep everyone. Shows "Flying solo!".
- **The birds** (since 2.5.0) are the crows from `games/lib/crow.js`, solid orange and solid purple for
  readability, 6.6 m wingspan (game-sized). They flap in bursts with glides between (`FLAP_BURST`,
  `GLIDE_TIME`, `FLIGHT_FLAP`), glide more in hard turns, flap hard at take-off, and hold their wings out
  in the nest (sitting up on the rim, a little apart, P1 slightly higher so inner wings don't cross).
- **Two players:** close together → tiny white hearts stream out from halfway between the birds and arc
  down to both sides, growing as they drift toward the camera; they start after 2 s together, at 2 per
  second, plus 0.75 more per second for each second of the streak, up to 15 (halved in 2.5.1 at the
  designer's request; `HEARTS_*`). (The old glowing link and sparkles are gone.) Plus a speed boost that
  keeps growing with the "together streak" (drains when apart, reset by a bump); gentle magnet within 6 m;
  birds pass over/under each other (no collisions); camera centres and zooms to frame both;
  leaning the same way together banks the whole view ("In sync!"). Team score.
- **Solo:** speed grows the whole time you avoid walls; a bonk resets to starting speed.
- **Bonk:** besides the BONK! flash, a puff of feathers in the bird's colour tumbles out behind it toward
  the wall side (`BONK_FEATHERS`). Hearts and feathers are drawn on the 2D effects layer over the 3D view.
  (Both effects came from photo-based concepts kept in `storyboards/fly-together/unpublished/`, which are
  described in that folder's README.)
- The valley **narrows with distance flown**: 15 → 9 m half-width over 2,600 m, then keeps
  narrowing more and more slowly toward 6 m (never closes).
- **Ecosystems** (since 2.2.0), 1,000 m each, the last 200 m of each blending into the next, looping:
  **Alpine** (pines, grassy slopes, snowy peaks) → **High Desert** (tan rock, boulders, sage bushes,
  3 natural stone arches spanning the valley) → **Deep Desert** (sand floor, red layered rock, cactus,
  long stretches of sheer vertical cliffs with mesa tops) → Alpine again. Sky haze, distant ranges and
  sunlight warm up in the deserts. All of it is looks only: walls bump by valley width as before, and
  the arches are scenery (23 m high; the camera never goes above ~14 m). A normal round reaches
  2,000-2,500 m, so most players see all three; only strong teams loop back to Alpine.
- The camera is kept over the valley floor, so on sharp bends it never ends up inside a cliff.
- **End screen** (since 2.4.0, from `storyboards/fly-together/End_screen_concept.png`): when time runs
  out the last frame freezes (copied at 2x sharpness, without the score overlay), zooms in to frame the
  birds, then pulls back into a tilted Polaroid on the right. On the left, fading in line by line:
  "JUST TWO BIRDS / LOOKING FOR A NEW LIFE / TOGETHER" (solo: "JUST ONE BIRD / LOOKING FOR / A NEW LIFE"),
  "YOU FLEW" + the distance, then AS A TEAM % (solo: LONGEST CLEAN RUN), BONKS, TOP SPEED. House style,
  not the concept's black/red: cream background, the page font, values in the orange→purple player
  gradient (solo: that player's colour). About 4.5 s; START works at any moment. Timings: `PHOTO_*`
  in fly-together.js. Stopping a round with BACK still goes straight to the menu.
- Tuning numbers are at the top of `games/fly-together.js`, `games/lib/flight.js`
  (steering, nest timing, solo detection) and `games/lib/flight3d.js` (look, light, performance).
- **Light (since 2.27.0, the designer asked for a graphics pass like Climb Together's):** in flight3d.js's "Light"
  block. **Real shadows** (`SHADOWS`): the sun casts shadows in a long box that follows the birds (in the nest,
  round the nest): since 2.27.1, at the designer's request after the laptop test (at first 18 m round the birds,
  so shadows only showed close to the camera), `SHADOW_BEHIND` 15 m behind them to `SHADOW_AHEAD` 150 m ahead,
  `SHADOW_WIDE` 50 m either side, `SHADOW_DETAIL` 2048 dots. The sun's view is turned so "up" points down the
  valley (`shadow.camera.up`), making the box's long side run ahead; sideways it sits halfway between the birds and
  the valley's middle 90 m on, so it stays on the valley round bends. Cost in the test browser: shadows went from
  about 11 to 27 ms a frame (79 to 94 ms in all). The shadows: the birds' own wing-shaped shadows (they replace the grey blobs, which
  stay only when shadows are off), and those of trees, bushes, cactus, rocks, arches and the nest. The ground itself
  doesn't cast (the walls' shadows stopped in a hard line at the box's edge). The sun was raised (`SUN_FROM`, from
  [-0.55, 0.65, -0.5]) so the birds' shadows fall close under them instead of off the bottom of the screen.
  **Ground:** small lighter and darker patches (`GROUND_SPECKLE`) and **creases** (`CREASES`): darker where the
  ground dips below the ground three columns either side (the foot of the slopes, gullies, the river banks), worked
  out across the valley only so the 60 m sections still match. **Sky light:** the hemisphere light's lower colour is
  the light bounced off each ecosystem's floor (`BOUNCE`, blended like the sky). **The river** mirrors the sky
  (`SOFT_LIGHT`: a blurred picture of the sky dome, `this.skyPicture`, given to the river and, at half strength, the
  birds; smoother water). **Measured, and trimmed for the laptop:** giving that soft sky light to the whole scene
  (as in Climb Together) tripled the drawing work in tests (the whole screen is valley), so only the river and birds
  have it; the glow (`GLOW`, shared with Climb Together in games/lib/glow.js) is off here by default (the sun is
  never in view, so it showed little, and it was the next biggest cost). In the test browser a frame went from about
  60-67 ms to 79 ms (shadows about 11 ms of that).

## Climb Together (button 2, since 2.8.0)

From the storyboards in `storyboards/climb-together/` (its README says what each panel became).
- **The story:** two chameleons (orange, purple) escape from a tank on a bookshelf and climb to safety.
  The climb, bottom to top, about 11 m: bookshelf → potted plants → through the open window → along the
  alley floor to the boxes → brick wall with two pipes → broken windows → wooden crates on the roof → big
  rocks with grass → giant tree. Both reaching the top (`level.TOP`, 11.16 m) wins; otherwise the round is 90 s.
- **The very top (since 2.18.0, at the designer's request):** after both reach `level.TOP`, they climb on by
  themselves (`FINALE_SPEED`) up the trunk through the leafy crown (three rings of clumps; the ones in front hide
  them for a moment) to a level bough across the very top (`CROWN` / `level.LOOKOUT`; the route goes round its
  front and a little way back across it, so they sit side by side, `FINALE_SPOTS` apart, facing away, eyes on the
  view). They slow down over the last `FINALE_SLOW` and sit, perfectly still (`c.sat`; since 2.18.2, at the
  designer's request: before, the view turned while they were still stepping round the bough, which looked like
  walking on the spot). Once both have sat for `SIT_SECONDS`, the camera rises, steps back and tips down
  (`VALLEY_RISE`, `VALLEY_BACK`, `VALLEY_LOOK` in climb3d.js) over `VIEW_SECONDS`, holds `VIEW_HOLD`, then the
  photo. The peaceful valley (`buildValley()`: meadows, a winding river, patches of little pine trees, snowy
  mountains; one height function, `valleyHeight()`) only shows then: it fades in (eased) as the town skyline fades
  out, and the haze and camera range open up so the mountains show. Its materials are see-through from the start
  and its shaders are prepared when the scene is built, so it doesn't stutter or pop in when it appears
  (it did in 2.18.0). The end photo is of that view.
- **Through the window (since 2.14.0, from the zoom_thru_open_window storyboards):** the room's window opens
  onto a real alley. Everything from the alley up is built in its own group, moved back `ALLEY_DEPTH` 1.4 m and
  down `OUT_DY` (so the alley floor is level with the sill); `level.SECTIONS`, `TOP`, perches, boxes and pipes
  are all shifted by it (`BOXES_AT` / `PIPE_AT` keep the unshifted numbers the builders use). The chameleons
  crawl over the sill and along the alley floor (`level.ALLEY`) to the boxes. The game passes the camera a
  depth (`cam.z`, eased toward the chameleons by `CAM_DEPTH_SPEED`); in climb3d.js the camera goes in through
  the opening after them (`WINDOW_PASS`), stops just past the wall (`WALL_THROUGH`), and turns to look straight
  on as it passes. The light gets brighter outside. The potted plants fade (`PLANT_FADE`) while both
  chameleons are at sill height, so the leaves don't hide them.
- **The movement:** hands up, climbing on the spot. `Climber` (in the game file) reads each sensor:
  `effort` from how much they move (`CLIMB_START` 0.45 → `CLIMB_FULL` 0.78), and `lean` from the arm's
  direction averaged over `LEAN_SMOOTHING` (0.8 s, because a climbing arm swings a lot), measured from
  the arm's average direction *while climbing* ("centre") along a learned "left". Speed `CLIMB_SPEED`
  0.26 m/s; leaning climbs sideways. Climbing within `TOGETHER_NEAR` 0.35 m of each other is twice as fast
  (`TOGETHER_BOOST` 1; raised from 0.15 by the designer in 2.18.0, after playtesting: it felt good).
- **Hearts (since 2.18.0):** within `HEARTS_NEAR` 0.25 m (the designer asked for 0.2, but side by side they're
  nudged to stay 0.2 apart, so 0.2 would hardly ever show), tiny white hearts trail out from between them and
  drift down behind in a single, gently wavering stream (since 2.18.1, at the designer's request; at first they
  went out to both sides as in Fly Together): `HEARTS_START` 3 a second plus `HEARTS_PER_SECOND` more for each second
  close, up to `HEARTS_MAX` 8. Not shown in the finale (they'd be in the photo).
- **The start (the escape), per round, per player:** hands up, hold still → climb on the spot (learns the
  centre; the tank rocks; **who's playing is decided here**, like Fly Together's tilt step) → climb to the
  left (learns "left", averaged while leaning) → climb to the right (since 2.18.3, at the designer's request:
  players sometimes got stuck drifting left) → freeze → the escape. **Why the right step matters:** a climbing
  arm swings forward and back, and "left" learned from a left lean alone picks up part of that swing (in tests
  about a third), so the swing itself read as leaning left and a right lean read short (-7° for a 25° lean).
  `finishRight()` takes "left" as the line from the right lean to the left lean (the swing cancels out) and moves
  straight-up halfway to the middle between them, so an arm that drifted during "climb on the spot" doesn't
  steer all round. In the right step only a lean away from the left one counts (`rightDegrees()`); if the left
  step timed out, either way does. With no right lean (it timed out), the left step's numbers stay. Tested with
  simulated sensors only, including an arm drifting 8° during the centre step: straight read within ±4°,
  25° leans read about 19-23° both ways. The escape (`ESCAPE_SECONDS` 1.8): the tank shakes as
  they shove its front, which pops off, tips forward off the shelf and lands flat on the floor (since 2.18.0, at the
  designer's request; before, the whole tank fell over). The tank stays, open at the front (inside: gravel and a little plant; its stick was taken out in 2.18.3). The clock starts at
  the escape. In the tank the route goes up its back glass to `TANK.leapFrom` and leaps out through the open front
  to the shelf above; until then the game keeps them inside the tank's sides.
- **Hiding:** still (`STILL_ENERGY` 0.32) for `HIDE_AFTER` 0.25 s → the chameleon camouflages: its skin
  shows the picture behind it (slightly bent, with a faint glassy rim) and only its eyes, in the
  player's colour, stay visible. Its shadow goes too. How: `climb3d.js` draws the world without the
  animals (they're on layer 1) into a half-size picture first, and the chameleon's materials
  (`HG.kit.camoMaterial`) mix that in by screen position. Only done while someone is hiding.
- **Visits** (numbers as tuned by the designer in 2.18.0 after playtesting): a cat (below `CROWS_ABOVE` 5.85 m: the
  roof) or a crow (above) comes every `VISIT_EVERY` 5-8 s (first after `FIRST_VISIT` 3 s). It arrives on a spot from `level.ledges` /
  `level.perches` in the top part of the view (`VISIT_HIGH`; lower down only if there's nothing up there), off
  to the side (`VISIT_ASIDE`), at about the chameleons' depth, and at least `VISIT_CLEAR` sideways from any
  chameleon at its height; `WARNING` 1.4 s later it starts looking for `LOOK_SECONDS` 2.4 s (since 2.10.1 there's no
  "Shh… it's looking!" message or 👀 over it, at the designer's request: just the cat or crow looking about).
  Anyone moving for `SPOT_SECONDS` 0.5 s is caught: the cat crouches and pounces (the crow pecks), the
  chameleon slides `FALL_BACK` 0.6 m down, the view pulls back. Nobody moved: "Phew! You hid!".
  **The warning is generous on purpose:** holding still only registers about a second after a player
  stops (the sensor measures over half a second and its readings arrive about half a second late).
  **Warier higher up (since 2.17.0, at the designer's request):** each visit gets a `wary` 0..1 from the team's
  average height (tank to `level.TOP`), and in between by it: the next visit comes after `VISIT_EVERY` [5, 8] s at
  the bottom down to `VISIT_EVERY_TOP` [2, 5] s at the top; it looks for `LOOK_SECONDS` 2.4 → `LOOK_SECONDS_TOP`
  1.0 s; it spots a moving chameleon after `SPOT_SECONDS` 0.5 → `SPOT_SECONDS_TOP` 0.3 s; it arrives and leaves
  up to `QUICKER_TOP` 1.2x faster. `WARNING` (1.4 s to freeze) stays the same everywhere, because of the sensor
  lag above. `VISIT_ASIDE` is 0.1 m. (Still to check with real kids: whether 1.4 s is enough time to freeze,
  given that lag.) The crows' tree perches are halfway
  along each branch, near the trunk (further out they were too far to the side ever to be chosen).
- **The tree's branches** (fixed in 2.17.1: they floated just off the trunk) are each a line from a root sunk
  inside the trunk to a tip (`branchLine()` in climb3d.js, thickness `BRANCH_RADIUS`); the leaf clumps and the
  crows' perches use the same line.
- **Staying together:** above `GAP_WARN` 0.6 m apart, "Wait for your friend!" over the leader; above
  `GAP_MAX` 0.95 m, the leader loses its grip and slides to just above its friend. If a sensor drops out
  mid-round, that chameleon tags along just below its friend.
- **The climbing map (since 2.12.0; the whole climb since 2.16.0):** the big solid shapes are plain numbers in
  `climb3d.js` (`level.SHELF`, `BAYS`, `BOOKS`, `POTS`, `SILL`, `WIN`, `BOXES`, `PIPE`, `WINDOWS`, `ROOF`, `CRATES`,
  `ROCKS`, `TRUNK`; the outdoor ones also as built, before the alley shift: `BOXES_AT`, `PIPE_AT`, `WINDOWS_AT`...),
  and the 3D scene is built from them.
  Books are pushed back so the front third of each shelf (`CAT_WALK`) is clear for the cat; the gap from the books
  up to the shelf above is `BOOK_GAP`. `level.route(x)` gives the path a chameleon climbs at sideways position x:
  back across the plinth, up the books' fronts (each book's own height), **leap** to the front edge of the shelf
  above, over the edge and back across the cat walk to the next books; on top, back to a pot, up it, over the rim,
  up its plant's stems and leap to the window sill (between pots: up the wall and leap out to the sill). Then
  (since 2.14.0) back across the sill and out along the alley floor to the boxes, up the boxes (leaping to the
  stacked box where it overhangs a shorter one; a chameleon within half a body-width of a box's side counts as on
  it, so it never hides inside), across the top to the wall, and up the brick wall, climbing round the front of
  each pipe. **Above the brick wall (since 2.16.0, from the `All_levels_zoom_out_marked_*` storyboards):** a
  staircase stepping back from the camera, with a short walk (`STEP` 0.4 m, about 1.5 s) back across each top:
  over a broken window's sill, up inside it (on the dark glass, over its cross bar) and out under its top frame;
  over the parapet's cap and back across the flat roof; up a low crate and back across it; up a tall crate (two
  stacked) and back across it; up three rows of big rocks (two side by side in each row, rounded lumpy blocks
  whose fronts and tops stay nearly flat: `rockBlock()`), back across each; back across the top rock to the giant
  tree, up its flaring roots (`ROOTS`) and round its trunk. The brick wall has holes for the windows. The whole
  route is now about 17 m (at the designer's choice the climbing speed and 90 s round stay as they were, so
  reaching the tree is an achievement). `choices(x)` lists what's at each sideways position (book, pot, sill,
  boxes, pipes, window, crates, rocks, and a 5 cm slice of the round trunk); positions with the same choices
  share a cached route. `level.surface(y)` is now only a rough fallback (the tank, perches).
  The game moves each chameleon by distance along its route (`c.s`); `level.at(x, s)` gives its height, depth
  and segment; `level.tilt(x, s)` the angle of the surface around it, averaged a little ahead and behind, so it
  tips forward over edges and back up onto faces (eased by `TILT_SPEED`; the 3D scene turns it by `pitch`).
  **Bending (since 2.15.0, from the Bend_up_at_right_angle and climb_over_ledge storyboards):** the game also
  passes each chameleon's `s` (null while leaping or before the escape); `surfaceFor()` in climb3d.js turns the
  route around it into the chameleon's `controls.surface`, with corners rounded by `BEND_ROUND`, so its back half,
  chest, head, each foot and the tail each lie on the route where they are: at an inside corner the front climbs
  the new face while the back and tail stay on the floor; over an outside edge the body curls over it.
  Reaching a leap segment starts `cham.leap()` automatically (players just keep climbing); the leap commits once
  started and arcs out by `LEAP_LIFT`. Moving sideways onto a different book or pot re-finds the same spot on its
  route (`level.project`). Catches, falls and "too far apart" are measured along the route (`s`), not in height.
  Cat ledges (`level.ledges`, built from the map): the cat walks (`z` mid-strip), the bookcase top in front of
  the pots, the window sill, the alley floor, the box tops, and along the tops of the pipes (marked `pipe: true`).
  Crow perches (`level.perches`, also from the map): the roof in front of the crates, every crate and rock top,
  and the tree's branches.
- **The camera** stays level (two-point perspective, as on the Base_Geometry storyboard), looking at the
  climb `VIEW_FROM_SIDE` 17° from one side, framing both chameleons (`VIEW_HEIGHT` 1.2 m of climb).
- **The world** is built in code from boxes, tubes, lathes, lumpy balls and rounded rock blocks, with painted-in-code
  textures (plaster, wood, books as one instanced shape, bricks, cardboard, crates, bark, rock); soft
  shadows from a sun that follows the view (`SHADOWS` in climb3d.js to turn off). Sections blend into
  each other over `BLEND` 0.22 m (their names are what the end screen says was reached); the chameleons
  follow the climbing map's routes, not the sections.
- **The room's light (since 2.19.0, the first step of a lighting pass the designer chose to start here):**
  late-afternoon sun through a window off to the left (off screen). Three parts, all numbers in "the light
  in the room" in climb3d.js's Tuning: a warm spotlight (`roomSun()`, `ROOM_SUN_*`) whose light is shaped by a
  painted picture of a six-pane window with faint leaf shadows (`TEX.sunbeam`, as the spotlight's `map`), so a
  window-shaped patch with the bars' shadows falls across the wall, bookshelf and books, and it casts its own
  shadows (shelves shade the bays, the chameleons cast shadows in it); soft light from all round
  (`roomEnvironment()`: a simple warm room with a bright window, blurred by three.js's PMREMGenerator into the
  scene's `environment`, strength `ROOM_BOUNCE`); and dust specks drifting in front of the shelf (`buildDust()`,
  `DUST`; its own random numbers so the rest of the level is unchanged). The old even light is turned down in
  the room (`ROOM_FILL`, `ROOM_FRONT`). All of it fades out with `outside` as the camera goes through the
  window (the soft light's strength is set on every material, only when it changes).
- **The alley's light (since 2.20.0, the second step):** cool blue shade below, warm evening sun across the top
  of the brick wall, so the chameleons climb out of the shade into the sun (the edge falls between the two
  pipes). Numbers in "the light in the alley" in climb3d.js's Tuning. The sun is a second `sunbeam()` spotlight
  (`ALLEY_SUN_*`) whose picture (`TEX.alleySun`) is bright above and dark below: the shadow of the room's own
  building behind the camera, its roofline with a step and an aerial. Soft light from all round comes from
  `alleyEnvironment()` (blue sky above, red bricks, damp grey ground); the plain lights turn down and cooler
  (`ALLEY_FILL`, `ALLEY_FRONT`, `ALLEY_SHADE`). The ground is damp concrete with faint puddles (`M.alleyGround`:
  a colour picture and a matching "where it's wet" roughness picture, `alleyPuddles()`, own random numbers).
  **How the moods mix:** in `frame()`, `inside` (the room), `alley` (outside, below `ALLEY_UP`) and `open`
  (daylight above; its own mood since 2.21.0, below) add up to 1 (since 2.22.0 `open` splits into `open` and `gold`). The soft light switches from the room's picture to
  the alley's halfway through the window, fading to nothing and back so there's no jump. Each sunbeam's shadows
  are only drawn while it's lit (`shadow.autoUpdate` off, `needsUpdate` set each frame), so the extra lights
  cost little where they're not used.
- **The light in the open (since 2.21.0, the third step: the roof, the rocks and, for now, the tree):** a sunny
  afternoon. The sun that follows the view moves round to where the afternoon sun is (`OPEN_SUN_FROM`: from the
  right, above, a little in front), so crates throw shadows to the left across the rocks and the trunk is lit on
  its right; warmer sunlight (`OPEN_SUN_COLOUR`, `OPEN_SUN_STRENGTH`); the plain even light turned well down
  (`OPEN_FILL`, from 1.3) and soft light from all round instead (`openEnvironment()`: blue sky overhead, paler
  at the horizon, green below, a bright sun patch; `OPEN_BOUNCE`). The rocks are tinted a little warm
  (`M.rock` colour). The soft light picks whichever mood is strongest (`moods` in `frame()`), fading to nothing
  at each halfway point where its picture changes. Checked: the climb from the alley onto the roof, and the
  finale's valley view.
- **Golden hour at the tree top (since 2.22.0, the fourth step):** a fourth mood, `gold`, taking over from open
  daylight as the view rises through `GOLD_UP` (the tree's trunk, up to the finish), so the finale is all golden.
  Numbers in "golden hour at the tree top" in climb3d.js's Tuning. A lower, deeper-orange sun (`GOLD_SUN_*`), a
  golden soft light (`goldEnvironment()`), warm hemisphere colours; the sky picture is repainted toward
  `GOLD_SKY` (`paintSky()`, only when the amount has changed by a 40th), the haze turns `GOLD_HAZE` and the
  distant town/hills picture is tinted warm. At the very end, as the view turns out over the valley, the
  setting sun appears just above the far mountains (`this.sunset`: a glowing sprite 200 m out along
  `SUNSET_FROM`, fading in with `view`; it shows once the camera's range has opened up), and the light swings
  `SUNSET_TURN` of the way round to come from it.
- **The end, polished (since 2.23.0, at the designer's request):** the valley no longer waits for the view to
  turn: it fades in (`reveal` in `frame()`, the larger of `view` and how far the view has climbed through
  `VALLEY_SHOW`) while the chameleons are hidden in the leaves, so when they come out on the bough it's already
  there, with the setting sun just above the mountains. The light's swing toward the sun, the haze and the
  camera's range follow `reveal` too. Added: golden pollen drifting round the bough (`POLLEN`, the same
  `buildDust()` as the room's dust, which now takes its box, size and colour) and a loose line of birds gliding
  across far out over the valley, flapping now and then (`buildBirds()`, `BIRDS`, `BIRD_*`: dark "v" shapes,
  one shape for all, its points moved each frame). The end photo now frames the setting sun too
  (`scene.sunScreen`, added to the photo's focus in `end()`), so the Polaroid shows the chameleons, the sun,
  the birds and the valley.
- **Shading in creases (since 2.24.0, the fifth step):** soft dark gradients wherever two surfaces meet, so things
  sit into each other instead of floating ("contact shading", a cheap stand-in for ambient occlusion). Each crease is
  the soft shadow of a shape on a flat surface beside it: a rounded-rectangle outline that fades out over `soft`
  metres, drawn by a tiny shader (`CREASE_SHADER`, `creaseSet()`: `add()` for one, `step()` for a box stepping up
  from the one in front: on its top at the back and on the face behind at the bottom). All of a set is one shape,
  one draw. Laid out from the climbing map's own numbers (`roomCreases()`: floor along the wall, the bookcase on
  the floor and wall, in front of the books and under each shelf, the tank, the pots, the sill, the picture;
  `outdoorCreases()`, in the outdoors' own layout: the alley's ground and wall, each box on the ground or the box
  below and against the wall, the pipes, the window sills, the parapet, the crates on the roof, every crate-to-crate,
  crate-to-rock and rock-to-rock step, and the tree on the top rock, kept off the rocks' rounded edges).
  `CREASES` turns it off, `CREASE_DARK` (1.7) sets how dark. A screen-space ambient occlusion pass was considered
  and not used: three.js's is a module (not loadable from file://) and it would cost a full extra render each frame.
- **Glow (since 2.25.0, the last step of the lighting pass):** a soft bloom round the brightest things (the patch
  of sun in the room, the setting sun, sunlit snow) and slightly darker corners (a vignette). Hand-written, as
  three.js's add-on is a module: `HG.glow.make()` in games/lib/glow.js (in climb3d.js until 2.27.0, when it was
  shared with Fly Together). `draw()` renders the world into a picture
  (`glow.world`: half-float, 4x multisampled for smooth edges), then `glow.show()` keeps only what is brighter
  than `GLOW_FROM` at quarter size, blurs it there and again at an eighth (a 9-tap blur in 5 looks, `GLOW_SPREAD`),
  and lays both over the picture on the way to the screen (`GLOW_STRENGTH`, `VIGNETTE`). **Two three.js quirks it
  works round, so the picture looks exactly like drawing straight to the screen (checked pixel by pixel):**
  three.js only finishes colours for a screen (tone mapping, then screen colours) when drawing to the screen, so
  the picture is marked `isXRRenderTarget` with an sRGB colour space, which makes it finish them the same way;
  and drawn into any picture, three.js hands the haze (fog) its colour unconverted, so in `frame()` the fog colour
  is converted to screen colours first (`convertLinearToSRGB()`) while the glow is on. The pre-compile at start-up
  draws into the picture too, so nothing has to be prepared mid-game. `GLOW` false goes back to drawing straight
  to the screen. Camouflage (its own picture of the world) is unchanged. Not yet checked: speed on the studio laptop.
- **End screen:** Fly Together's Polaroid: "JUST TWO CHAMELEONS / CLIMBING TO FREEDOM / TOGETHER" (solo:
  "JUST ONE CHAMELEON / CLIMBING TO / FREEDOM"), "YOU CLIMBED" + height (or "YOU MADE IT TO / The top!"),
  then hid from, caught, and the section reached. Reaching the top, the photo is the view from the very top.
- **Tuning:** the top of `games/climb-together.js` (climbing, hiding, visits, start, camera) and of
  `games/lib/climb3d.js` (look, sizes, shadows).

## Chameleon and cat (made in code; meant for future games too)

- **`HG.Chameleon({ colour })`** (`games/lib/chameleon.js`): lies on a wall (its z = 0), head up +y,
  back toward +z; 1 unit = snout to tail base. Controls each frame: `velocity [x, y]` (body lengths per
  second; feet stay planted on the wall and step when stretched, in diagonal pairs), `camo` 0..1, `fall`
  0..1 (legs flailing), `lookAt` (a point, or null for each eye roaming on its own). Legs use `HG.kit.reach`.
  - **Leap (since 2.11.0):** `cham.leap(seconds)` (default `LEAP_SECONDS` 0.9): coil (feet drawn in, chin down),
    spring, fly stretched out (front feet reaching ahead `LEAP_REACH`, back legs pushed out behind `LEAP_PUSH`, tail
    straight, both eyes fixed ahead), catch with the front feet, swing the back legs in, settle. The chameleon poses
    itself; whoever moves `cham.root` carries it from start to landing spot with `HG.Chameleon.leapPath(cham.leapProgress)`
    → `{ along, lift }` (stays put while coiling, springs off fast and slows at the catch; `lift` = off the wall).
    Meant for gaps a climb can't cross (top of the books to an overhanging shelf edge, plant to sill, rock to rock),
    triggered automatically by the game while the players just keep climbing: used by Climb Together since
    2.12.0 on the bookshelf (books to shelf edge) and plants (to the sill). See it in the Game Lab (Chameleon, "Leap").
  - **Skeleton (since 2.9.0):** named joints in `cham.joints`: `body`, `chest` (since 2.15.0: the front half, so
    the body can bend), `head`, `eye.0/1` and `look.0/1` (the eye turrets turn with "look"), `tail.0`-`tail.15`,
    and `leg.0`-`leg.3` `.upper/.lower/.foot` (leg 0 = front left; the front legs hang from the chest). `pose()`
    sets them all each frame; `bindPose()` is the pose the model is built in (feet at rest, tail straight down,
    eyes ahead).
  - **Bending round corners (since 2.15.0):** `controls.surface` = null (a flat wall) or `{ at(d) → { y, z, a },
    turn }`, the surface's middle line d body lengths ahead of (or behind) the root, in the root's space. `pose()`
    works out the pose flat, then lays each stiff part on the surface where it is (`onSurface`, `bendFrame`): the
    back half at `HIPS_ON`, the chest at `CHEST_ON`, the head at `HEAD_ON`; each foot where it stepped (legs reach
    after that); each tail point. It eases in and out (`BEND_SPEED`) and goes flat while leaping. In the model
    the body blends from `body` to `chest` from `CHEST_FROM` over `CHEST_BLEND` (build_chameleon.py).
  - **Version 2 (since 2.9.0): its look is made in Blender**, the same way as the crow's, from panther-chameleon
    references and the designer's choices (`storyboards/chameleon-model/README.md`): a tall, rounded body about
    twice a real one's width from behind (1.5x at first; widened in 2.9.1 at the designer's request so it reads
    from across the room: `BODY_WIDTH`, `HEAD_WIDTH`, `TAIL_WIDTH` in build_chameleon.py), a spiky back ridge, a low rounded helmet head with a ridge over each
    eye and a pale lip line in a mouth groove, turret eyes with rings of scales, thin legs with mitten feet, a
    tapering tail. About 7,000 triangles after smoothing, in 8 skinned meshes (one per material) on one skeleton.
    Skin pictures (grey, one-channel PNGs painted in code): soft scale bumps everywhere, the pale stripe of
    blotches along each side and faint tail bands. The game tints them in the player's colour: the colour is
    brightened by `SKIN_SHADE` first so the skin comes out in the player's colour with lighter markings;
    `SKIN_BUMPS` sets how strongly the scales stand out. The eyes are never camouflaged.
  - **How it's made:** `node tools/chameleon-skeleton.cjs . blender/chameleon-skeleton.json` (if the skeleton
    changes), then in Blender `blender/build_chameleon.py` (shape numbers at its top; works in its own
    "Chameleon" scene, saved as `blender/chameleon.blend`), then `blender/export_chameleon.py` (writes
    `games/lib/chameleon-model.js`, ~600 KB). Check it in `tools/Game-Lab.html`. Without the model file,
    or with `{ model: "v1" }`, the old shapes built in code are used.
- **`HG.Cat()`** (`games/lib/cat.js`): stands on y = 0 facing -z; 1 unit = chest to hips. Controls:
  `mode` stand/walk/sit/crouch/leap (blended), `speed`, `look` -1..1, `hiss` 0..1, `squint` 0..1.
  Drawn from the Cat_walking and Cat_jumping storyboards.
  - **Skeleton (since 2.10.0):** `cat.joints`: `body`, `neck`, `head`, `jaw`, `ear.0/1`, `eye.0/1`, `lidU.0/1` and
    `lidL.0/1` (eyelids that swing over the eye), `tail.0`-`tail.13` (scaled fatter when it hisses: `TAIL_PUFF`),
    and `leg.0`-`leg.3` `.upper/.lower/.paw` plus `.hock` on the back legs (legs 0-1 front; 0 and 2 its left).
    `pose(p)` sets them from a blended pose; `bindPose()` is the model's pose (standing, tail out behind).
  - **Version 2 (since 2.10.0): its look is made in Blender**, from cat references and the designer's choices
    (`storyboards/cat-model/README.md`): a fluffy-faced grey tabby with painted fur: mackerel stripes down the
    sides breaking up a little, a dark spine stripe, leg bars, tail rings to a dark tip, an "M" on the forehead,
    dark lines from the eyes, a pale muzzle, chin, chest and belly (colour pictures, painted in code); fringes of
    fur round the cheeks (the storyboard's zigzag cheeks); almond yellow-green eyes with slit pupils and lids;
    thin pointed ears with pink insides; a chin and lower mouth on the jaw, with fangs that show when it hisses.
    ~3,700 triangles before smoothing, 13 skinned meshes on one skeleton; whiskers stay plain lines.
    One shared fine-fur bump picture (`FUR_BUMPS`). Chest tufts were tried and dropped: they looked like teeth.
  - **2.10.1 fixes (designer's notes):** a face closer to a real cat's (flatter face, short nose bridge, a pink
    triangle nose, two round whisker pads, soft brows over the eyes); the ears' bases run down inside the head
    and the cheek fur grows from just inside the cheek surface, so neither floats off the head; in a leap the
    ears go flat back (`LEAP_EARS`) and the back legs stretch straight out behind (poses can now set `ears` and
    the back legs' `hock`); and nothing goes through the floor: the sit and crouch heights were raised
    (`SIT_HEIGHT`, `CROUCH_HEIGHT`), elbows and knees bend a little upward, and the tail lies along the floor
    where it would otherwise go through it.
  - **How it's made:** `node tools/cat-skeleton.cjs . blender/cat-skeleton.json` (if the skeleton changes), then
    in Blender `blender/build_cat.py` (shape and colour numbers at its top; its own "Cat" scene, saved as
    `blender/cat.blend`), then `blender/export_cat.py` (writes `games/lib/cat-model.js`, ~650 KB). Without the
    model file, or with `{ model: "v1" }`, the old shapes built in code are used.
- Try the chameleon, the cat and the crow in `tools/Game-Lab.html` (`?asset=cat&action=leap&t=1&freeze=1&ui=0` for
  screenshots; see "Game Lab" below).

## Crow model (Fly Together's birds; meant for future games too)

- `games/lib/crow.js` (`new HG.Crow({ accent, style })` black with colour accents (the Game Lab's "Black with colour" look);
  `new HG.Crow({ colour })` solid colour, as in the games), built in code (no model files): wingspan 1 unit,
  proportions from reference photos (kept locally, see `storyboards/crow-model/README.md`): wingspan ≈ 2.2×
  body length, broad inner wing, five separated "finger" primaries, rounded fan tail, heavy beak. Rig:
  shoulder/elbow/wrist per wing; tertials, 8 secondaries and 8 primaries that fan and fold with the joints;
  coverts that slim as the wing folds; head that stays level when the body tilts; tail that fans/twists;
  legs that tuck in flight.
- Driven by controls each frame: `crow.controls = { mode: "fly"|"land"|"perch", flap: 0..1, bank: -1..1 }`,
  then `crow.update(dt)`; it eases between them. Since 2.8.0 (for Climb Together's crows), when perched:
  `controls.look` (turn the head to an angle instead of glancing about), `controls.peck` 0..1 (stab down,
  beak open) and `crow.caw()`; in the Game Lab as "Peck" and "Stare". The wingbeat is six key poses read from a four-frame
  reference (the key realism: on the upstroke the wrist folds and the hand trails back). Perched idle:
  quick head turns, an occasional caw. The perched fold angles came from a numeric search that keeps
  every feather inside the body outline.
- Look: black with a cool blue-purple gloss (strong warm highlights made it look pale from behind);
  player colour on wing leading edges and finger tips (`setStyle`: edges+tips, tips, edges, none).
- Test it in `tools/Game-Lab.html` ("Crow": actions, colour, model v1/v2, black or solid look, speed;
  `?asset=crow&action=flap&t=1.2&freeze=1&ui=0` for screenshots; `lab.setCamera()` from scripts).
- **Version 2 (since 2.7.0): the crow's look is made in Blender**; the skeleton and movement are unchanged.
  - **What it is:** a smooth one-piece body/neck/head (a loft, skinned to the body and head joints so
    it bends at the neck), a hooked two-part beak, inset eyes, flight feathers and two rows of covert
    feathers per wing bone with painted textures (vane lines, darker edges and tips; soft body
    plumage), and legs. ~2,000 triangles in 7 skinned meshes (one per material) sharing one skeleton.
  - **Why it's faster:** a frame went from 232 to 107 draw calls with two birds.
  - **How it's made:**
    - `blender/build_crow.py` builds every part exactly on the skeleton, placed from
      `blender/crow-skeleton.json`: crow.js's joints in the bind pose (`BIND_POSE`: wings straight,
      fingers spread, tail half fanned, legs down).
    - Each part carries a `bone` property naming its joint, e.g. `wing.1.primary.4`
      (wing 0 = left), or vertex groups for smooth blending.
    - `blender/export_crow.py` writes `games/lib/crow-model.js` (`HG.crowModel`: base64 triangles per
      material, joint pairs and weights per corner, the textures as embedded PNGs).
  - **How the game uses it:** `crow.js` names its joints (`crow.joints`), poses them in `BIND_POSE`,
    binds `THREE.SkinnedMesh`es and maps the model's materials onto its own (so colours, styles and
    `setStyle` still work). It falls back to the built-in shapes if the model isn't loaded, or with
    `{ model: "v1" }`. The model is decoded once and shared by both birds. Tucked legs are shrunk to
    nothing (skin can't be hidden part by part).
  - **To change the look:**
    1. Edit the numbers at the top of `build_crow.py`, or sculpt the parts by hand in Blender
       (keep each part's `bone` property).
    2. Run `export_crow.py`.
    3. Check it in the Game Lab.
  - **If crow.js's skeleton changes:** run `node tools/crow-skeleton.cjs . blender/crow-skeleton.json`
    first, then rebuild.
  - **Blender access:** Blender is driven through the Blender MCP connector, which needs
    `UV_PYTHON=3.13`: its `pywin32` dependency has no Python 3.15 build yet.
- Speed on the studio laptop: Fly Together runs smoothly (the designer's check, 2026-10-30).

## Game Lab (since 2.29.0)

`tools/Game-Lab.html`, asked for by the designer as part of "how we make games": every 3D piece on its own, both
whole levels, and a 3D highlighter for saying what should change. It replaced `creature-lab.html` and `bird-lab.html`.
How the designer uses it is in `docs/making-games/README.md` ("Looking at and marking up 3D pieces").
- **Layout:** a side menu of assets in groups (Animals; Climb Together: parts; Fly Together: pieces; Whole levels),
  the view in the middle, and a panel on the right (view buttons, the asset's actions and options, "Go to" places
  in the whole levels, the highlighter, notes, Save for Claude).
- **The parts** (in `tools/game-lab/`, loaded with classic script tags like the games): `orbit.js` (drag to turn, scroll
  to zoom toward the spot under the mouse, right-drag or shift-drag to slide, double-click to look at a spot, W A S D Q E
  and arrows; three.js's OrbitControls is a module, so this is a small one of its own), `stages.js` (where things are
  shown), `catalog.js` (the list: one entry per asset; add new pieces there), `marks.js` (the highlighter), `lab.js`
  (the page, and the address settings: `asset`, `action`, `t`, `freeze`, `ui=0`, `cam=x,y,z,turn,tilt,distance`,
  `marks=0`).
- **Three stages:** the *studio* (a plain backdrop: the animals, as in the old labs, and Fly Together's pine, bush,
  cactus and boulders); *climb* (Climb Together's own scene, `HG.climb3d.get()`, in the game's own light for where
  the view looks); *fly* (Fly Together's own scene with the whole 3 km canyon built, `buildRange()`). The game scenes
  are used as they are, through small hooks added for the lab: `f.lookFrom` (the lab's camera), `f.beforeDraw`
  (e.g. show one part), `f.keepTerrain` (Fly), and names: `tagged()` in climb3d.js labels each part of the climb
  (`userData.part`: room, shelf, plants, alley, boxes, pipes, windows, roof, crates, rocks, tree, creases, sky; and the
  tank and valley), and both files name their materials and Fly's shapes, so marks can say what they're on.
  The lab's canyon is always the same one (made with a fixed seed, `CANYON_SEED` in stages.js), so notes still match.
- **The highlighter** (`marks.js`): 🖌 Paint (round dabs laid flat on the surface, one shape drawn many times),
  📍 Pin (numbered, always drawn on top, each with a note), 🧽 Erase; Look to move again (Esc). Animals hold still
  while marking. Marks are kept per asset in the browser (`localStorage`), with a pink dot in the menu.
  **Save for Claude** writes `<date>_<time>_<asset>.png` (the view with the marks) and `.json` (the notes: each pin's
  and the paint's `on`: part, material, shape, the animal's nearest joint and action, copy number, metres down the
  canyon and ecosystem; positions; the view; a `reopen` link) into a folder picked once (the project's `lab-notes/`,
  remembered by the browser), or Downloads. **When the designer says they left notes:** read the newest pair in
  `lab-notes/` (or ask where they saved them), look at the picture, follow `lab-notes/README.md`, and describe back
  what you understood before changing anything.
- Tested with the hidden test browser (software drawing): every asset opens without errors; painting, pins, notes and
  saving work. Not checked on the studio laptop (it's a design tool, meant for any computer with Chrome).

## Decisions and preferences

- Kids first: big visuals, few words, short rounds, nothing a child can break by mashing buttons.
- **Cooperation over competition** is the goal for games.
- Calibrate per round, relative to each player; never assume which wrist or strap orientation.
- Prefer "wait for the players, with time limits" over fixed timers.
- Offline-safe: no runtime downloads except the Google font (falls back to a system font).
- Changes ship as a zip extracted over `C:\HeartbeatGames` (keeps UIA.ahk); bump `VERSION`.
- Stylized-realistic 3D look (three.js), low-poly, warm light, haze.

## Open source

- **Licences (chosen by the designer):** code under the **MIT License** (`LICENSE`, "Copyright (c) 2026
  Jack's Urban Meeting Place (JUMP)"; it was GPLv3 until 2.28.1, switched to match JUMP's standard for all its
  projects); storyboards, art, pictures and docs under **CC BY-SA 4.0** (`LICENSE-ART.txt`). Both are official texts, and the README's Licence section
  explains which applies where. Third-party parts keep their own licences (three.js MIT, the font OFL,
  UIA-v2 separate). Anything added must be compatible and credited.
- **`README.md` is the public front door.** This file is the detailed memory, and the bundle is the
  everything-in-one copy. Keep all three current.
- **Never commit pictures or files we don't own.** `.gitignore` leaves out `UIA.ahk`,
  `storyboards/crow-model/references/` (stock and web photos), `storyboards/chameleon-model/references/`
  and `storyboards/cat-model/references/` (Wikimedia Commons photos, credited in their `CREDITS.txt`)
  and every `storyboards/**/unpublished/`
  (photo-based concepts, e.g. the two `Realistic_Birds_*.png`). Write down what was learned from them instead.
- **On GitHub (since 2.28.1):** published as a public repo in the Jack-s-Urban-Meeting-Place organization.
  `.gitignore` also leaves out Chrome's data, the launcher's log, the test tools and test output, and the
  comparison screenshots saved in the main folder while working (`/*.png`).
- **The credit footer:** setup and menu screens show, small in the bottom-right corner beside the version,
  "Free and open source under the MIT License (linked to `LICENSE`) · Built with Claude Code <version>
  (model: <model>)". It hides on the game screen (`body:has(#game.active)`), so it never covers a game.
- **Write code and comments for a stranger:** no personal names, emails, or studio-only paths.
- **Made for AI readers too:** this file (`AGENTS.md`) is the vendor-neutral entry point, `llms.txt` is the
  index, and `HEARTBEAT-GAMES-BUNDLE.md` is the one-file copy. Nothing important lives only in a hidden
  (dot) folder, because some upload tools skip them.

## Working with the designer

The games are designed by an artist and studio lead, not a programmer. They share game ideas as
whiteboard storyboard photos with a short description (colour-coded: pink world, blue characters,
green movement, black body/text). Always describe the storyboards back and confirm before building.
Follow `docs/making-games/README.md` for any new game or big change. Speak plainly and show screenshots.

## Known quirks and open items

- 3D performance: both games run smoothly on the studio laptop (the designer's check, 2026-10-30,
  version 2.18.3). If a later change makes one slow: lower `AHEAD`,
  `PLANTS_PER_CHUNK`, `BOULDERS_PER_CHUNK`, or the pixel-ratio cap in flight3d.js.
  The deserts draw about as many triangles as the Alpine (~200k in tests).
- Sheer cliff faces are one smooth colour gradient (the ground is a height map, so a vertical face
  has no points in between for rock layers); the layers show on slopes and mesa tops.
- The studio laptop's own Bluetooth may behave differently from the Logitech adapter
  (maybe no popups, maybe permanent pairing works). The launcher copes either way.
- Hand-off detection (sensor taken off one kid, put on another) is unsolved: drift over 5 s
  was the most promising signal; not yet built into the games.
- heartbeat-log.txt grows forever (no trimming yet).
- **Climb Together is tested only with simulated sensors.** Still to check with real kids: whether the
  climbing motion's movement levels match `CLIMB_START` / `CLIMB_FULL` / `STILL_ENERGY`, whether leaning
  a climb steers reliably (the lean is measured while the arm swings), whether the freeze warning is
  long enough, and how long a good team takes to reach the top (aimed at 70-85 s of a 90 s round).
- **Climb Together's length:** the route to the top is about 17 m since 2.16.0 (it was 12 m of height when
  `CLIMB_SPEED` was set). The designer chose to keep the speed and the 90 s round; check with real kids how far
  teams get. The cat still appears on a ledge rather than walking between walkways.
- Climb Together uses its own 3D drawing surface (graphics context), separate from Fly Together's; both
  are made once and reused. It ran smoothly on the studio laptop (2.18.3, 2026-10-30), before the room's
  and alley lighting (2.19.0, 2.20.0) added two shadow-casting spotlights (only one drawn at a time) and soft
  image-based light, and the glow (2.25.0) draws the world into a picture first; if that's slow, set `GLOW` false, lower
  `DUST`, or turn off `SHADOWS` or lower `CAMO_DETAIL` in climb3d.js.
- Ideas: a game for button 3, a laminated instruction sheet, heart-rate games (would need switching
  sensors out of fast mode), birds of prey, sparkling river, sunset option, arches as a bonus to fly
  through. (The mesa-canyon storyboard is now the Deep Desert.)

## Testing

`tools/try-game.mjs` (Node.js + Playwright) replaces `PolarSensor` with simulated sensors, plays a
movement timeline in game time (`app.gameTime`), prints events and saves screenshots. See
`docs/making-games/testing.md`. The launcher/AutoHotkey parts can only be tested on the real laptop:
check `heartbeat-log.txt`.

## Glossary

| Term | Meaning |
|---|---|
| **shell** | `js/app.js`: everything around the games (setup, menu, buttons, reconnection, running rounds) |
| **game contract** | the object a game passes to `HG.registerGame`, documented at the top of `js/app.js` |
| **player view** | what a game sees of each player: `energy()`, `up()`, `tilt()`, `motion()`, `connected` |
| **energy** | 0 to 1: how much a player is moving right now (half-second window) |
| **up()** | the direction of "up" for the sensor, used for tilt; meaningful only after calibration |
| **SDK mode / fast mode** | the Verity Sense mode that streams motion at up to 416 Hz but turns heart rate off |
| **PMD** | Polar Measurement Data, the Bluetooth service that carries the motion data |
| **Wings** | the per-player calibration in `flight.js`: learns "level", then "left" |
| **Launch / nest start** | the start of a Fly Together round: checklist in the nest, 3-2-1, take-off |
| **solo** | one player: decided at the tilt step (a player who never tilts is left out) |
| **together / streak** | Fly Together: how close the birds are (0 to 1), and how many seconds they've stayed together |
| **bonk / bump** | hitting the valley wall: costs speed and resets the streak |
| **ecosystem** | Alpine, High Desert or Deep Desert: the 1,000 m looks the valley loops through |
| **chunk** | a 60 m section of 3D valley, built just ahead of the birds and dropped behind |
| **introArt / menuArt** | a game's picture on its START screen / its menu tile |
| **photo finish** | the end-of-round freeze → zoom → Polaroid effect (`games/lib/photo-finish.js`) |
| **launcher** | `heartbeat-launcher.ahk`: starts Chrome, connects sensors, clicks Windows' pairing popups |
| **episode** | in the launcher's log: one player's connection attempt, from "connecting" to finished |
| **settling** | the page waiting for Windows to finish pairing before starting motion |
| **demo mode** | Ctrl+Alt+Shift+F9: simulated sensors, for trying the games without hardware |
| **escape** | the start of a Climb Together round: the checklist in the tank, then its front pops off |
| **lookout / finale** | Climb Together's end: on up through the leaves to the bough at the very top, looking out over the valley |
| **climber / effort / lean** | Climb Together: how one player's sensor is read; effort = how hard they climb (0 to 1), lean = steering (-1 to 1) |
| **camo** | camouflage: a hiding chameleon shows the picture behind it, all but its eyes |
| **visit** | a cat or crow coming to look: arrive → look → (catch) → leave |
| **ledge / perch** | where a cat can stand / a crow can land (`level.ledges`, `level.perches` in climb3d.js) |
| **storyboard** | a photographed whiteboard drawing of a game idea; colours: pink world, blue characters, green movement, black body/text |

## History

Version, date and what changed (newest first). Exact dates were only noted from 2.18; earlier versions
were all made in October 2026. The sections above say more about each.

| Version | Date | What changed |
|---|---|---|
| 2.36.7 | 2026-12-18 | **Wild Fruit: play with the mouse and keys** (the designer's idea, to try new features on a laptop without the
  depth camera or the TV, like keyboard mode for the other games). With pretend people (`?demo`, no depth helper, and the online
  version), the mouse is a person standing where the pointer meets the grass (`wild-fruit/fruit/mouse-person.js`): moving fast it's a
  lump with butterflies; slower than 0.8 m/s for 1 s and the pretend tracker catches it, a fruit in a poof. Hold W: both arms slowly
  up (singing); A+D: arms out (crows land); A or D: one arm up (grin); let go and they come down. Off the page and it leaves. A
  line in the help box; D is an arm then (setup view: Shift+D). Checked in a test browser driving the mouse and keys: lump with 14
  butterflies while zigzagging, grapes after stopping, singing, crows on the outstretched arms, grin, rock after holding still,
  gone when the mouse left; no errors (one found and fixed: the depth-camera confirm line ran without a depth camera). |
| 2.36.6 | 2026-12-18 | **Wild Fruit: butterflies for the "lumps"** (the designer's idea: people who aren't a fruit yet got no answer from the
  meadow). A shape the depth camera sees with no skeleton yet (running in too fast, half hidden, or a chair that may become a rock)
  gets a little cloud of butterflies that follows it: 5 at first, more as it gets closer to decided, 12 at most
  (`wild-fruit/fruit/butterflies.js`; `FruitWorld.lumps()`, `takePoofs()`). When it becomes a fruit or a rock: a puff of smoke, the
  fruit or rock appears in it, and the butterflies fly off in all directions; every new fruit now appears in a poof. Pretend
  people arrive as lumps too, some leave and come back, and a runner dashes across now and then, so the demo and the online
  version show it. Also in the Wild Fruit Lab. Checked in a test browser with real graphics: arrivals → butterflies → poof →
  fruit; a runner's cloud grew 6 → 10 and flew off when it left; a still lump → 12 → poof → rock; 60 frames a second at "best",
  no errors. **Not yet seen** with real people and the depth camera. |
| 2.36.5 | 2026-12-18 | **The graphics crashed in Wild Fruit with four players** (a white screen with a little sad face; pressing
  D still showed bodies being tracked, so only the 3D drawing had died: Chrome loses a page's WebGL drawing when the graphics chip
  is reset or runs out of memory). New `HealthReport.watchGraphics()` (js/health-report.js), used by Wild Fruit, flight3d.js and
  climb3d.js: logs "GRAPHICS CRASHED" with what was happening (Wild Fruit: quality, fruit, rocks, crows) and reloads after 3 s
  (not with the wrist sensors); Wild Fruit then starts one quality level lighter (`lighterAfterCrash`). Checked by losing the
  drawing on purpose (`WEBGL_lose_context`): Wild Fruit went white like the studio's, reloaded and came back at "high"; Fly
  Together came back to the menu; both lines in health-log.txt; Climb Together still runs. **Not yet known:** what crashed it in
  the studio (the log will now say how often, and at what quality and crowd). |
| 2.36.4 | 2026-12-17 | **Wild Fruit stopped making fruit after a few hours** (the designer's photo: the meadow running, rocks and
  crows, but standing in front of it made no fruit; standing still made a table-like rock). The depth camera still worked; the
  skeleton path had stopped, and with `requireSkeleton` a person with no skeleton is treated as a table. Found: if the background
  tracker (2.36.2) ever stopped answering (a crash, running out of memory, a freeze), `PoseFinderWorker` stayed "busy" forever and never
  sent another picture. Now: a **tracker watchdog** (no answer to a picture within `STALL_MS` 4 s, or the worker crashes → shut it down,
  clear the bodies, start a fresh one; `restarts`, `quietFor`), a **camera watchdog** in skeleton-arms.js and in camera-mode.js (the
  colour picture unchanged for 5 s, or the track ended → reopen the camera), and a **fallback**: while `skeletons.healthy` is false,
  everyone may become fruit (no table-rocks). The health log now says how the camera and tracker are doing (last answer, restarts,
  camera picture age, reopenings, "NOT WORKING"). Checked by breaking them on purpose (Chrome's stand-in camera): a silently killed
  tracker was replaced after 4 s and answered again; a stopped camera was reopened at once, in Wild Fruit and in the games page.
  **Still unknown:** why it stopped in the studio (the health log will show the next time: restarts and reopenings). |
| 2.36.3 | 2026-12-17 | **Jitter after hours** (the designer left Wild Fruit on in the studio for a few hours; it got jittery again). Looked
  for build-up: Wild Fruit's fruit, rocks, notes and crows are freed when gone, and the depth helper's furniture memory relearns spot by
  spot with capped lists. A fast-forwarded busy day (~145 pretend visitors in 6 minutes, furniture moving, a storm a minute; real
  graphics) showed no growth: memory, drawn pieces, pictures and objects rose and fell with the crowd. So the cause must be on the studio
  computer (heat slowing it down, Windows' background work, Chrome itself after hours, or the real tracker), and there's now a way to
  see it: **health-log.txt** in the HeartbeatGames folder (gitignored), a line a minute from the helper (`tools/depth-bridge/health_log.py`:
  processor busy %, its speed as % of normal from typeperf, which drops when it throttles, free memory, depth pictures a second; shared by
  Wild Fruit's helper) and from each page (`js/health-report.js`, POSTed to /health: frames a second, typical and worst frame, late
  share, memory, plus the page's own: quality, fruit, rocks, tracker speed, depth map age), kept across restarts (trimmed past 2 MB).
  And a **quiet refresh**: after `refreshAfterHours` (2; config.js for the games, fruit-settings.js for Wild Fruit) a page reloads the
  next time nobody is playing for a minute (the menu showing; the meadow empty). Checked: the log's lines from the helper and both pages,
  and the refresh. **Not yet seen:** what the studio computer's log shows after hours. |
| 2.36.2 | 2026-12-17 | After the first run on the studio computer, at the designer's request: **no camera picture on the menu** (only
  during the games). **The Stream Deck didn't work:** in camera mode nothing brought the kiosk window to the front (with the wrist
  sensors, connecting them did), so its keys went to another window; the launcher now activates the games window when it opens and
  after a Wild Fruit swap, and every 2 s if only the desktop, taskbar or nothing is in front (`KeepGamesInFront`; never over a
  program someone is using). Button 3 is Ctrl+Alt+Shift+3 (`streamdeck/game-3.png`). **Wild Fruit stuttered** (studio computer:
  i7-10700, built-in Intel graphics). Measured here (Intel Arc, real graphics in Chrome): the skeleton tracker held up a frame by ~31-34
  ms each camera picture (and 0.5-5.5 s the first time), so frames alternated quick and late. Now it runs in a background worker on
  the processor (drawing waits 0.4 ms; the tracker ~80 ms a picture, so arms update ~12 a second, eased by the fruit; on the graphics
  card in the worker it was slower, 135-160 ms; the worker needs a stand-in importScripts, since MediaPipe uses it and module workers
  don't have it). Also: shadows drawn once per frame instead of twice, the far scenery only in its strip, and quality levels tested at
  the start (`fruit/quality.js`). Before, a 4K TV was drawn up to 3840 across (`maxPixelRatio` 1.5); here, "best" (1920 across)
  took 33 ms a frame and "high" (1600) kept up at 60 a second, so the studio computer will settle lower by itself. Checked: the test
  picks a level, the storm and the lowest level look right, no errors; the menu, both other games and the launcher. **Not yet run on
  the studio computer.** |
| 2.36.1 | 2026-12-17 | **Ready for the studio computer**, at the designer's request (all three games): a zip
  `HeartbeatGames-studio-2.36.1.zip` (built beside the project folder, not published) holding the project's files plus the depth
  helper's own Python (`tools/depth-bridge/python`, gitignored, so nothing has to be installed there), extracted over
  `C:\HeartbeatGames` (steps in READ ME FIRST: "Updating the studio computer"). The helper's Python was slimmed from 553 to ~450
  MB: mediapipe and what only it needed (matplotlib, sounddevice, fonts, pillow...) removed, opencv-python reinstalled (it shared the
  `cv2` folder with mediapipe's opencv-contrib). `showDelay` is off (the testing readout). Checked: the menu's three tiles; 1 and 2
  start their rounds with pretend camera players and BACK returns; 3 opens Wild Fruit (keyboard mode) and Esc returns (~8 s in the
  slow test browser); the wristband version (try-game) still plays; the launcher loads. **Not yet run on the studio computer.** |
| 2.36.0 | 2026-12-17 | **Wild Fruit is game 3** (the designer's fruit meadow from the Detection Games project, "done for now"): `wild-fruit/` (its page, Lab, code, own depth helper and three.js 0.170), `games/wild-fruit.js` (menu tile; `launch()` swaps over), the menu now shows three tiles, `launch()` in the game contract, `HG.setTitleNote`/`HG.playingByCamera`/`HG.showNotice`; the launcher swaps depth helpers when the page's title asks (`WatchForWildFruit`); Stream Deck key picture `game-3.png` and how to add the key; menu picture. Credit: Claude Code 2.1.347. |
| 2.35.5 | 2026-12-10 | **Climb Together with the camera** (the designer's next ask). pose-controls.js: with hands up, the tilt
  (steering) comes from the hips-to-hands line × `climbLeanGain` (2.5), since the shoulder line rocks with each reach. pretend-people.js:
  `?camera=pretend-climb` plays two pretend climbers (join with arms out, the escape's checklist, climbing, steering both ways, stops);
  `HG.cameraMode.pretend.now` says what they're doing. Tested whole rounds in the test browser (which ran the game at about a fifth
  of real speed): the escape's checklist passes (a sideways reach read 17° for "Climb to the left", which needs 12°; with gain 1.5 it
  read 10° and the step only timed out), the tank opens, both climb the shelf, steer both ways (left reads stronger than right, as
  with the sensors), hearts, the cat comes; no errors. Also committed 2.31-2.35.4, and a Claude Code skill,
  depth-camera-body-tracking (in the designer's own skills folder), holds the Astra lessons. |
| 2.35.4 | 2026-12-10 | **Chrome reads colour, the helper reads depth.** After 2.35.3 the designer found depth mode usable but still
  not as snappy as colour alone, and said small depth pictures are fine, as depth is for basic things like who's behind whom. The
  earlier "the SDK takes the whole camera" (2.35.0) turned out to be the depth-camera-first bug of 2.35.2: checked now, the helper
  streaming depth and Chrome streaming colour run side by side at a steady 30 fps each (20 s test; also restarting the helper while
  Chrome streams). So: the helper reads depth only (astra.py; calibration saved in `camera-calibration.json`, gitignored) and sends
  the people and the label map, no pictures (`poses.py` and the preview removed; mediapipe dropped from requirements.txt);
  camera-mode.js finds the skeletons in Chrome's picture as in colour-only and `HG.DepthSource.assign()` adds who's who, who's in front
  and who's outside the zone. Checked on the Astra: Chrome's and the SDK's 1280x720 colour pictures are identical (feature match: scale
  1, shift 0), so the lining up holds; a seated person got their depth id; tracker 21 ms (colour alone: 19), the depth map 38 ms old.
  Also: a test Chrome left open by a crashed test held the camera ("Device in use"): if the camera won't open, look for leftovers. |
| 2.35.3 | 2026-12-10 | **Found the depth delay.** Colour alone (2.35.2) felt snappy to the designer, so the delay was in the depth path.
  Measured on the Astra: the SDK paired each colour picture with a depth picture and **held the pair until both had arrived: 90-210 ms**,
  different at each start (the camera's own timestamps are all the same number, 4294967296, so it can't really match them by time;
  earlier delay measurements used the colour picture's arrival time and so missed the wait). And the 1600x1200 depth (RLE, the default)
  waited ~60 ms to be unpacked. Now: frame sync off (`disable_frame_sync`), 800x600 Y16 depth (`DEPTH_WIDTH`, `DEPTH_HEIGHT`,
  `DEPTH_STEP` in settings.py; ~22 ms), the skeleton uses each colour picture the moment it arrives, and the newest depth (a frame or so
  older: fine for who's where) is lined up with it by astra.py's own code instead of the SDK's `AlignFilter` (which needs a pair).
  Measured: colour reaches the helper ~7 ms after arriving; camera picture → game **15 ms median, 90% under 31 ms** (with two real people
  and their skeletons). Checked the lining up on a real person walking by. config.js is back to `depthCamera: true`. |
| 2.35.2 | 2026-12-10 | At the designer's request, to find where the delay comes from: **`depthCamera` in config.js** (true: the depth
  helper as before; false: the colour camera alone, read by Chrome, as in the first camera version). With false, the launcher starts
  the helper with `--serve-only` (it only serves the games, so no internet is needed, and doesn't touch the camera) and opens
  `?camera=colour`. **Fix:** Chrome's first-choice camera was the Astra's depth camera, which times out ("Timeout starting video
  source"); camera-mode.js now picks the camera by name (straight away if Chrome already knows the names). The delay readout shows
  "colour only · tracker N ms". Checked on the real Astra: its colour camera opens, tracker ~19 ms. Set to false for the test. |
| 2.35.1 | 2026-12-10 | At the designer's request: **a loading window** after the double-click (camera mode; the ~20 s start felt like nothing
  was happening): `ShowSplash()` / `HideSplash()` in the launcher, an always-on-top window with "Getting ready…", "Starting the depth
  camera…", "Opening the games…" and a bar, closed when the games window appears (shown in a 4 s test; the camera-mode start also
  skips the sensors' 2.5 s wait). **The corner camera picture lagged:** depth-source.js dropped each decoded preview if a newer
  update had arrived meanwhile (most of them, at 30 a second); now the newest decoded one is shown (measured: 30 changes a second). |
| 2.35.0 | 2026-12-10 | **Snappier: the helper finds the skeletons itself.** The designer still felt more delay than the first colour-only
  version. Sending whole pictures to the page (pack, send, unpack, then track) was the cost. Sharing the camera (Chrome colour + SDK depth)
  isn't possible: the SDK takes the whole camera ("Device in use"). So now `tools/depth-bridge/poses.py` runs MediaPipe Pose in Python
  (`mediapipe` 1.3.0 from pip, the same .task models as js/vendor/mediapipe/models; measured on this laptop's processor: 10-14 ms a
  person, lite or full) on each person's cut-out with others greyed out, rejects joints on other labels, and the helper sends only the
  points (33 [x, y, seen] per person) plus a 384-wide preview JPEG; `js/depth-source.js` just turns them into bodies (no tracker in the
  page in this mode, so the game draws more smoothly too). astra.py now takes the camera's frames through a callback that keeps only the
  newest (no queue). Measured: updates reach the game ~46 ms after the camera picture reaches the computer, 30 a second; in the slow test
  browser during a round, 29 ms median when used. Settings moved to tools/depth-bridge/settings.py (`POSE_MODEL`, `POSE_TRACKERS`,
  `CROP_PAD`, `PREVIEW_WIDTH`). Checked: a skeleton found on a real person (shoulders where they are). Not yet tried: real players. |
| 2.34.0 | 2026-12-10 | **Delay (the designer found camera mode laggier than before):** measured on the Astra, the helper's work is small
  (per picture: ~13 ms waiting for the camera, ~10 ms lining depth up with colour, ~10 ms finding people and making the JPEG; it keeps
  up with 30 fps), but it **pushed every picture whether or not the game was ready, so they piled up** on the way (seconds behind in
  the slow test browser). Now the game asks for each picture (`{"next": true}` once it has decoded the last) and the helper sends its
  newest: nothing piles up. **showDelay** (pose-settings.js, or `&delay` in the address; on while testing) shows on the little
  picture how old the camera picture is when the game uses it (from when it reached the computer: the helper sends `captured`, the
  colour frame's system timestamp) and the game's frame time: 77 ms on the menu in the test browser. Next steps if it's still felt:
  the `lite` model, a smaller colour picture, or hardware alignment (not yet working: the 1600x1200 profile it offered gave a
  mismatched buffer). |
| 2.34.0 | 2026-12-10 | **Fix, found by the designer's first double-click:** the helper's Python (.venv) had been built on a Python kept
  in the Claude desktop app's private storage (packaged apps' AppData is redirected), which other programs can't see, so the
  launcher's helper never started ("Python venv launcher ... did not find executable"). The helper now has its own complete Python in
  `tools/depth-bridge/python/` (a copy of python-build-standalone 3.13.9 with its packages; its EXTERNALLY-MANAGED marker removed;
  not published), started as python.exe with its window hidden (pythonw.exe stopped as the SDK started), and writes
  `depth-helper-log.txt`. The launcher's "is it up?" check waits up to 2 s (the helper is busy for a moment while the camera
  starts). **Lesson:** never point anything the launcher runs at the Claude app's own AppData (uv's Pythons live there). |
| 2.34.0 | 2026-12-10 | No internet needed for camera mode: the body tracker and its models are kept in `js/vendor/mediapipe/` (Apache 2.0, credited), the depth helper serves the games at http://localhost:8791 and the launcher opens them from there. The helper waits for the camera (and reconnects if it's unplugged) instead of stopping. |
| 2.33.0 | 2026-12-10 | The desktop shortcut starts everything for camera mode: `controls: "camera"` in config.js (now the studio's setting); the launcher starts the depth helper hidden, waits for it, opens the games (which wait for the depth camera and reconnect by themselves), restarts it with Ctrl+Alt+Shift+R and stops it at closing time. No UIA.ahk or sensor IDs needed for the camera. Volunteer steps in READ ME FIRST. |
| 2.32.0 | 2026-12-10 | The depth helper (`tools/depth-bridge/`, Python + Orbbec's SDK) and `js/depth-source.js`: camera mode uses the Astra 2's depth to find people in a play zone (floor found automatically, furniture learned, no empty-room photo), cut apart people at different distances, and track each person with their own body tracker on a cut-out of them, so overlapping players stay apart. Credit: Claude Code 2.1.341. |
| 2.31.0 | 2026-12-09 | Camera mode (an experiment, `camera.html` / `?camera`): the Orbbec Astra 2's colour camera (or any webcam) and Google's MediaPipe Pose read the players' arms instead of sensors, using the body tracking from JUMP's Detection Games project (`js/pose/`). Join with arms out; Player 1 left, Player 2 right; a little camera picture with stick figures. Credit: Claude Code 2.1.341. |
| 2.30.0 | 2026-11-17 | Play online: keyboard mode (`js/keyboard.js`, `index.html`) and GitHub Pages. Keys pretend to be the sensors (P1 A/D/W, P2 ←/→/↑), number keys are the Stream Deck (1, 2 games; 0 Start; 9 Back), key hints and key pictures on screen. README: Play online and To install buttons (`images/`). Credit: Claude Code 2.1.321. |
| 2.29.0 | 2026-11-10 | The Game Lab (`tools/Game-Lab.html`) replaces the creature and bird labs: every 3D piece and both whole levels, a side menu, drag to turn and scroll to zoom, and a 3D highlighter (paint, numbered pins, notes) that saves a picture and a notes file for Claude into `lab-notes/`. Small hooks in climb3d.js and flight3d.js for it (named parts and materials, the lab's camera); the games themselves are unchanged. |
| 2.28.1 | 2026-11-04 | Brought up to JUMP's project standard: code now under the MIT License (art and docs stay CC BY-SA 4.0); open-source credit footer on the setup and menu screens; one-line `CLAUDE.md`; this History; published on GitHub. Clear help for getting `UIA.ahk` (not included): `GET-UIA.txt`, the README and READ ME FIRST give the link and where to put it, `setup.bat` offers to download it, and the launcher shows a message if it's missing. |
| 2.28.0 | 2026-10-30 | The menu shows just the two games, each half the screen, with new pictures shot from the new graphics. |
| 2.27.0-2.27.1 | 2026-10-30 | Fly Together graphics pass: real shadows (reaching 150 m ahead since 2.27.1), ground creases and speckle, sky-coloured bounce light, the river mirroring the sky. Glow shared in `games/lib/glow.js`. |
| 2.26.0 | 2026-10-30 | Games get ready in the background while the sensors connect (`warmUp()`), to stop first-time stutters. |
| 2.19.0-2.25.0 | 2026-10-30 | Climb Together lighting pass: window-shaped sunbeam and dust in the room, shade and evening sun in the alley, afternoon sun in the open, golden hour at the tree top, the valley loading while hidden in the leaves, creases, glow. |
| 2.18.0-2.18.3 | 2026-10-29 | Climb Together after playtesting: the finale on the very top and the valley view; hearts (one stream since 2.18.1); chameleons sit still at the top (2.18.2); a "climb to the right" step and no stick in the tank (2.18.3). |
| 2.17.0-2.17.1 | October 2026 | Visits get warier higher up; the tree's branches fixed. |
| 2.14.0-2.16.0 | October 2026 | Through the window into the alley; chameleons bend round corners; the whole climb mapped above the brick wall (windows, roof, crates, rocks, tree). |
| 2.11.0-2.12.0 | October 2026 | The chameleon's leap; the climbing map (bookshelf, plants, sill). |
| 2.8.0-2.10.1 | October 2026 | Climb Together (button 2); the chameleon's and the cat's looks made in Blender. |
| 2.5.0-2.7.0 | October 2026 | The crow model (made in Blender since 2.7.0); full-screen games and menu pictures. |
| 2.2.0-2.4.0 | October 2026 | Fly Together's ecosystems; the launcher's pairing fix after a wake (2.2.1, from the 2026-10-22 log); the START-screen picture; the Polaroid end screen. |
