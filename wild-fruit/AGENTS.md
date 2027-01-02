# Wild Fruit: notes for AI assistants (and people)

Game 3 of the Heartbeat Games. **This folder (`HeartbeatGames/wild-fruit/`) is Wild Fruit's main copy** since 2026-12-18: the
designer keeps all game work in one place. Wild Fruit was made in JUMP's Detection Games project (`Desktop/Detection Games`,
`fruit-field.html`), and these notes were brought over from that project's AGENTS.md; the copy there is older and no longer
updated. How Wild Fruit fits into the Heartbeat Games (the menu tile, the helper swap, the launcher) is in the main
[AGENTS.md](../AGENTS.md), section "Wild Fruit".

In this copy the files are named `wild-fruit.html` (was `fruit-field.html`) and `wild-fruit-lab.html` (was `Game-Lab.html`);
three.js 0.170 is kept in `vendor/three/`, the body tracker is the Heartbeat Games' own `../js/vendor/mediapipe`, and the crow is
`../games/lib/crow.js`. Wild Fruit's depth helper is `depth-bridge/` (ports 8792/8793), run with the Heartbeat Games' Python
(`../tools/depth-bridge/python`).

## Files

| File | What it does |
|---|---|
| `city3d/floor-mapper.js` | Lines the 3D camera up with the real one: its height, tilt and how wide it sees. |
| `wild-fruit.html` | **Wild Fruit** (was "Low Hanging Fruit"), the fruit meadow game: people become walking fruit in a sunny meadow; hold still 3 s and you turn into a rock; tables and chairs are rocks. Depth camera (or pretend people, `?demo`). |
| `wild-fruit-lab.html` | The Game Lab for the fruit meadow: TV view, fly around, fruit line-up with a fruit → rock slider, people moved by clicking / wandering / depth camera, meadow sliders. Uses an import map for three.js + OrbitControls. |
| `fruit/fruit-settings.js` | Every setting for the fruit meadow (camera, fruit, rock timing, grass, hills, mountains, sky, screen). |
| `fruit/fruit-shapes.js` | Fruit and rock shapes made in code: every body is the same sphere pushed into shape, so a fruit can morph into a rock (morph targets for position, normal and colour). |
| `fruit/fruit-skin.js` | Realistic fruit skins painted in the shader from each spot's place on the fruit: apple streaks, pale dots, calyx star, waxy clearcoat; pear speckles and russet; banana sugar spots; grape bloom and sheen; carrot rings and root-hair dots; fine bumps; fades into grainy rock as the fruit turns to stone (`setFruitRock`). |
| `fruit/fruit-character.js` | One fruit character: morphing body, face (eyes, blink, smile), stem/leaf/carrot top, stick arms and legs with drawn-style hands and feet, walking, turning to stone. |
| `fruit/fruit-world.js` | The game's rules: a random fruit per person, following them, stillness → rock → back to fruit, rocks for tables and chairs (`things` from the depth helper). |
| `fruit/landscape.js` | The meadow: shader-bent swaying grass (70,000 blades, one draw, parted by fruit), patchy ground, rolling hills, snowy mountains, sky with sun glow, clouds, flowers, pollen. |
| `fruit/weather.js` | Now and then a little storm: dark clouds roll in, the light dims and the wind picks up, it rains for a few seconds (streaks, splashes, a soft flash), then it clears and a rainbow comes out. Made and updated by the landscape. |
| `fruit/farm.js` | A little farm far off on the hills: red barn, silo, farmhouse, trees, a patchwork of fields (wheat, ploughed, green rows) and a red tractor driving round the wheat field. Far scenery layer. |
| `fruit/finish-pass.js` | The final photo-filter pass: ACES tone curve, gentle S-curve, slight desaturation, warmth, vignette, dither. |
| `fruit/tv-view.js` | The TV view's two cameras: near (exactly the real camera, for the meadow and fruit) and far (looking at the horizon, for hills, mountains and sky). |
| `fruit/skeleton-arms.js` | Fruit arms copy people's arms: Chrome opens the Astra's colour camera (chosen by name), MediaPipe finds skeletons, each is matched to a depth person by voting on the helper's label map under its torso, and the upper-arm and forearm angles (mirrored, on screen) go to that person's fruit. |
| `fruit/crows.js` | When and where crows come: now and then one (sometimes two) glides in and lands on the grass or a rock, pecks, hops, turns, caws; flies off away from anyone within `crowScareDistance` or when its rock turns back into a fruit. The crow itself is the Heartbeat Games' `HG.Crow`. |
| `shared/load-heartbeat-creatures.js` | Loads the Heartbeat Games' own creatures (crow, cat, chameleon) from `../games/lib/` into the page, after three.js (they expect a global `THREE` and put themselves on `HG`). |
| `fruit/music-notes.js` | Music notes (♪ ♫ ♬ pictures as sprites) floating up out of singing fruit's mouths; their own small scene, drawn on top of everything (`FinishPass.drawOnTop`). |
| `fruit/butterflies.js` | (since 2.36.6) Butterflies round the "lumps" (shapes not yet a fruit or a rock; `FruitWorld.lumps()`), 5 growing to 12 as each gets surer; a puff of smoke when one is decided or a fruit appears (`FruitWorld.takePoofs()`), and the butterflies fly off. Drawn as three instanced shapes (right wings, left wings, bodies), unlit; the smoke in its own scene drawn on top. |
| `fruit/garlands.js` | (holiday 2026, not released yet) A garland of flowers grows between two people who move their arms in time. `InTime` is the rules, with no drawing in it; `Garlands` draws them. |
| `fruit/garland-show.js` | (holiday 2026, not released yet) While the meadow is empty, two pretend fruit show how a garland is made, and leave when a real person comes. |
| `fruit/ladybird-bridge.js` | (holiday 2026, not released yet) Two neighbours who each hold out the arm nearest the other get a bridge of grass, with a ladybird that walks to the higher arm. `Reaching` is the rules; `LadybirdBridges` draws them. |
| `fruit/mouse-person.js` | (since 2.36.7) With pretend people, the mouse is a person: where the pointer meets the grass (a ray from the TV's near camera); a lump (`hasSkeleton: false`) until slower than `catchSpeed` for `catchSeconds`; arms from held keys (W both up, A+D out, A / D one up; eased at `armSpeed`) given as `armsById` like the skeleton tracker's; off the page = gone, back = someone new. Its numbers are in `MOUSE_PERSON` at its top; `mousePerson` in fruit-settings.js turns it off. |
| `fruit/pretend-players.js` | Made-up wandering people (and two tables) for trying the meadow without the depth camera. Each arrives as a lump for a few seconds (`hasSkeleton: false`), some walk out and come back as someone new, and a runner dashes across now and then (a lump the whole way). |
| `fruit/fruit-main.js`, `fruit/game-lab.js` | The game's and the Game Lab's main loops. |
| `city3d/depth-people.js` | People from the Orbbec Astra 2 depth helper: measured floor spots and heights, the real floor's tilt and camera height, the setup view's "who's where" map. |
| `fruit/quality.js` | (since Heartbeat Games 2.36.2) Tests the quality levels when the game opens and keeps the best that keeps up; steps down while playing if frames come late. |
| `pose/pose-worker.js` | (since 2.36.2) The skeleton tracker in a background worker, so drawing never waits for it; `PoseFinderWorker` in `pose/pose-finder.js`, with a watchdog (2.36.4). |
| `fruit/heartbeat-door.js` | BACK to the Heartbeat Games menu (and the helper swap). |
| `depth-bridge/` | Wild Fruit's own depth helper (a 10 m play zone, the room's furniture as `things`). |

## Since moving to the studio (Heartbeat Games 2.36.x)

- **2.36.2, smoothness on the studio computer** (HP Z2 Mini G5, i7-10700, built-in Intel graphics): the skeleton tracker runs in
  a background worker on the processor (`trackerInBackground`, `trackerOn`), drawing never waits for it (it held up a frame by
  ~31-34 ms each camera picture before); shadows drawn once per frame, the far scenery only in its strip (finish-pass.js); quality
  levels tested at the start (`qualityLevels`, `autoQuality`, `fruit/quality.js`; "Getting the meadow ready…").
- **2.36.3, left on all session:** a health line a minute in `../health-log.txt` (`../js/health-report.js`) and a quiet reload
  after `refreshAfterHours` (2) the next time the meadow is empty for a minute.
- **2.36.4, it stopped making fruit after a few hours:** a tracker watchdog (no answer within 4 s or a crash → a fresh tracker), a
  camera watchdog (picture frozen 5 s or the camera stopped → reopen it), and while either is down everyone may become fruit
  (`skeletons.healthy`), instead of people turning into table-rocks.
- **2.36.5, the graphics crashed with four players** (a white screen with a little sad face; the D view still showed bodies
  tracked, so only the drawing had died): `HealthReport.watchGraphics()` (../js/health-report.js) notices the lost WebGL drawing,
  writes "GRAPHICS CRASHED" with the quality, fruit, rocks and crows in `../health-log.txt`, and reloads after 3 s; after the
  reload the quality test starts one level lighter than the one that crashed (`lighterAfterCrash`, for 30 minutes).
- **2.36.6, butterflies for lumps** (the designer's idea: the camera sees a lump long before it's a fruit, so show it): a lump is one of
  `FruitWorld.stillShapes` (a depth person with no skeleton) that isn't yet a rock. Its `sure` (0..1) is the larger of how long it has
  stayed put (`since / blobToRockSeconds`: a rock at 1) and how long it has been seen (`seenFor / lumpSureSeconds`, at most
  `lumpSureShare` 0.7): so a runner climbs to about 10 butterflies, and holding still takes it to 12 and then a rock or a fruit.
  `lumpBecameFruit()` takes the nearest lump within 0.9 m when a fruit is made (every new fruit gets a poof, lump or not; not
  a fruit re-found under a new id, `adoptPlayer`). Settings: "Butterflies" in fruit-settings.js.
- **2.36.7, the mouse person** (the designer's idea, for trying new features on a laptop without the camera or TV, like keyboard
  mode for the other games): see `fruit/mouse-person.js` above. The help box gets a line for it, and plain D is an arm (Shift+D the
  setup view) while it's on.
- **Seven more kinds** (holidays 2026, run 15; not released yet): strawberry, pineapple, watermelon, aubergine, corn, broccoli, pumpkin. To add
  another: a line in `FRUIT_LOOKS` (colours, and where the eyes and shoulders go), a shape in `FRUIT_SHAPES` (`turned()` makes one as if on a
  lathe), a finish, a number and a skin pattern in `fruit-skin.js`, and its name in `fruits` (fruit-settings.js). Leaves come from
  `fruitLeaves()`, one draw for the whole bunch. Then run `node tools/test-wild-fruit.mjs --only kinds --pictures`: it checks its arms can be
  seen, its width and its stone, and saves close-ups and a sheet of small ones in mixed order. Dark ones need `darkFace` (a light mouth).
- Details and measurements: the main AGENTS.md's History, 2.36.0-2.36.7.
- **Cheaper pictures (holiday run 19):** land that the TV's cameras can never see is left out (`leaveOutUnseen()` in `landscape.js`; the Lab sets `wholeLand`, because its camera flies about;
  a camera that turns sideways, or a screen wider than 21:9, would need more of it), each storm cloud is one draw, and empty lists aren't sent. **The row's flowers use the garlands' flower list:** whoever adds to it must mark it as changed.
  Compare any change with an older version: `node tools/measure-cost.mjs --against main --pictures` (draws, triangles, time in software, and whether the pictures differ).

## How Wild Fruit works (from the Detection Games notes)

**Since 0.17.0 (2026-12-17) Wild Fruit is "done for now" and plays at the studio as game 3 of the Heartbeat Games.**
This folder is its main copy (since 2026-12-18). Compared with the Detection Games copy it was made in: the files are
`wild-fruit.html` / `wild-fruit-lab.html`, three.js 0.170 is kept in `vendor/three/` (no internet), the crow comes from
`../games/lib/` and MediaPipe from `../js/vendor/mediapipe/`, `fruit/heartbeat-door.js` takes BACK to the menu, and its depth
helper serves the Heartbeat Games folder and falls back to the Heartbeat Games' saved camera calibration.

Built from the designer's whiteboard drawings, now in `../storyboards/wild-fruit/` (2026-12-16). The camera sits on top of the TV, 79-80"
up, pointing down a little; people of all heights walk in front of it.
- **People → fruit.** Each person the depth camera finds (`city3d/depth-people.js`, shared with the city) becomes a
  random fruit (apple, pear, banana, grapes, carrot, and the seven below; not one already playing if possible), as tall as they are × 0.95
  (0.8-2.0 m). It follows them, its legs swing with their speed (below 0.15 m/s counts as standing), it turns a little
  towards where it walks, blinks, and pops in with a bounce.
- **Hold still = rock.** After `stillSeconds` (3) within `stillTolerance` (more allowed far away), the fruit hardens
  over `rockSeconds` (5): limbs and face tuck away, the body sinks and morphs into a faceted grey rock; moving again
  brings it back in `wakeSeconds` (0.8). Checked by driving the rules from the console: still at 3 s, rock by 8 s,
  fruit again within a second of walking. A rock whose person has gone stays 15 s.
- **Morphing.** Every fruit body and rock is the same 64×44 sphere pushed into shape by a function
  (`FRUIT_SHAPES`, `makeRockShape`: a ball cut by random flat planes, flat on the bottom), so three.js morph targets
  slide each point (and its colour and normal) from fruit to rock. Halfway is the lumpy "fruit-rock" of the drawing.
- **Arms from skeletons** (`armsFromSkeletons`, since 0.10.3). Same split as the Heartbeat Games: Chrome reads the
  colour camera (by name: `preferCamera` /orbbec|astra/, never `avoidCamera` depth/IR), the helper only depth. Each
  skeleton votes on the label map (shoulders, hips, chest, belly) for its depth person; the arm on the left of the
  (mirrored) screen drives the fruit's screen-left arm. Fruit arms have elbows now: angles in the screen plane
  (0 = hanging down, + = towards screen-right), eased in and blended back to the fruit's own idle swing over ~0.5 s when
  the skeleton is lost. Checked with a made-up skeleton (left arm out → -90°, right arm down → 0°) and the Lab's
  "Wave arms" test; not yet with a real person (the browser pane blocks cameras: try it in Chrome, which asks to allow
  the camera the first time). The tracker starts in the background; without it the game runs as before.
- **Arms that make sense** (holiday 2026, not released yet; `armFilter`, `armLongest`, `armJumpDegrees`, `armKeepGoing`). Straight up is both +180
  and -180 degrees, so every difference between arm angles goes through `turnTo()` (the short way round); before that, a hand
  swaying overhead spun the fruit's arm right round. `ArmFilter` leaves out arms too long for the body, and holds a jump of over 90
  degrees for one answer in case it goes straight back. Tested with pretend mistakes only: `tools/test-wild-fruit.mjs --only arms`.
- **Hidden behind a friend** (holidays, run 20). Somebody who disappears while another person stands between them and the camera hasn't left: their fruit waits behind that person (`waitIfHidden`, `behind`
  and `adoptPlayer` in fruit-world.js; `hiddenSeconds`), and they get it back on either side. Walking direction isn't used to guess who's who: it was tried, and mixed up people who meet and turn back.
  Tests: `tools/test-wild-fruit.mjs --only crossing` (`--pictures`), and `tools/test-who-is-who.py` with `tools/test-who-is-who.mjs`, which give painted bodies to the depth helper's real code. `--sizes` there shows how small a child it finds.
- **Garlands: something only two people can make** (holiday 2026, not released yet; `garlands` … `garlandColours`). Ten times a second `InTime` notes
  where each person's hands are (height, and sideways for raised hands, so a walker's swinging arms don't count). It compares each two people
  within `garlandReach` over the last `garlandWindow` seconds: how alike the movement is (1 = the same), as it is and in a mirror, with one up to `garlandLag` behind the
  other. Both moving = a small shoot; alike = it grows, joins at half, then flowers open; otherwise it draws back. Joined fruit smile
  (`character.joy`) and look at each other. **Growing slower and fading faster is what keeps out accidents,** more than being stricter does.
  Tested with pretend people only: `tools/test-wild-fruit.mjs --only together`. To see it: in `?demo` the nearest pretend person copies the mouse
  person's arms (press and let go of W, over and over); in the Lab, tick "Arms up and down in time" and let pretend people wander.
- **The ladybird bridge: a gesture for two** (holiday 2026, not released yet; `ladybirds` ... `ladybirdGrass`). `Reaching` reads the fruit's own arms (already filtered and eased). Two neighbours with
  nobody between them, each holding the near arm out steadily (`ladybirdReach`), get a bridge; she walks to the arm lifted higher *for that person* (the angle, not the hand's height), and each crossing adds a
  little one. An arm that has gone both up and down lately is waving, not reaching: that's what keeps bridges and garlands apart. `player.bridge` (which hands are busy) stops them turning to stone
  and keeps crows off that arm. Test: `tools/test-wild-fruit.mjs --only reach` (`--pictures` makes a true and a false row). To see it: in `?demo`, stand near a pretend person and hold A + D; in the Lab,
  tick "Arms out to the sides" with two people side by side.
- **One ladybird for a row** (`ladybirdLine`, `ladybirdHopSeconds`, `ladybirdRestSeconds`). Whole bridges hand in hand are one `line` with one ladybird; `line.at` counts along it (0-1 the first bridge, 1-2 over the next person's head, 2-3 the
  second bridge...). Level bridges don't stop her if someone further along is calling. After `ladybirdRestSeconds` with one person she goes to the caller who has waited longest (`restless()`), uphill or not; rows of two are never restless.
  **Something to finish together** (`ladybirdBuds` ... `ladybirdBloomSeconds`): everybody in a row of three or more has a closed bud above their head (from the grass at their feet if the head is outside the near camera's picture); it opens when she comes to them or flies over them, and when all are open the whole row
  flowers for 6 s, then starts again. `Reaching.meet()` is the rule, `drawBuds()` the drawing (stalks in the bridges' grass mesh, flowers in the garlands' flower mesh, so `Garlands.update` must run first). An open bud is remembered for
  `ladybirdBudMemory` seconds when an arm gets tired. Test: `tools/test-wild-fruit.mjs --only goal`.
  `joinUp()` keeps the family when somebody joins or leaves. Test: `tools/test-wild-fruit.mjs --only row`. To see it: in `?demo`, stand between two pretend people and hold A + D.
- **The garland show** (holiday 2026, not released yet; `garlandShow` ... `garlandShowFruits`, timings in `SHOW` at the top of `garland-show.js`). After 12 s with nobody
  there, two fruit wave in turns (shoots only), then together (flowers), slip out of step (they close), and together again (they open). They use the real `InTime` rules. They
  are **not** in `world.players`, so the quiet refresh, counts and health log still see an empty meadow. `world.showOn` keeps crows away, and it waits for dry weather and holds the
  next storm back until it's over (rain ending just as flowers opened was read as the cause). Any fruit, or lump not yet known to be furniture, sends them off within about 2 s.
  To see it: `wild-fruit.html?demo=empty` (move the mouse off the page). Test: `tools/test-wild-fruit.mjs --only show` (`--pictures` makes two rows of pictures: the true show and a false one).
- **Only people with a skeleton become fruit** (`requireSkeleton`, since 0.11.0): a new fruit is made only for a depth
  person a matched skeleton is on (tables and chairs never have one); an existing fruit keeps following its depth
  person even if the skeleton drops out. Without skeleton tracking (camera not allowed, or turned off), every depth
  person becomes a fruit as before. Far people: the "lite" pose model may miss people beyond ~6 m; "full" reaches further.
- **Faces follow the arms** (since 0.11.0): each eye has an upper eyelid (a half-dome in the fruit's skin colour,
  darker) that rolls down: arms up = lids rolled back, big smile; arms down = half-closed lids tilted in (a cross
  squint) and a frown (the mouth arc flips). Without a skeleton the face is calm in between. Blinks use the lids.
  Lab: "Arms up" / "Arms down" checkboxes in the fruit line-up.
- **Crows** (`crows.js`, since 0.11.0; the Heartbeat Games' crow since 0.11.1): every `crowEverySeconds` (15-40 s), up
  to `maxCrows` (3); land on table rocks or people-rocks half the time. The bird is `HG.Crow` (../games/lib/crow.js,
  `style: "none"` = all black, faces -z, wingspan 1 unit × `crowWingspan` 1.3 m); crows.js only steers it: `controls.mode`
  fly → land → perch, `flap`, `bank`, `peck`, `caw()`, and `footHeight()` to stand it on the ground or a rock. The grass
  parts around landed crows. Lab: "Call a crow". Checked: loads on three 0.170 (made for r158) with no errors; lands
  with its feet on the ground (0.5 cm) or on a rock, folds its wings; flies off when someone comes near.
- **Tables become rocks even when the helper never learns them** (since 0.11.2): on the real camera a table kept being
  re-found as a "person" (new ids, never learned as furniture), so with skeletons it showed as nothing. Now any shape
  with no skeleton that stays within 0.3 m for `blobToRockSeconds` (4 s) becomes a rock (`updateStillShapes`), the
  helper sends each shape's floor `width` and `deep` (5th-95th percentile across / along), learned things are centred
  on their median and send `deep` too, and pieces whose footprints touch (within 0.25 m) are merged into one rock
  (`mergeThings`) sized to the joined footprint. Checked by driving the rules: two table pieces → one 1.5 × 0.75 m rock
  after 4 s, a person with a skeleton → a fruit.
- **Limbs always attached** (since 0.11.2): shoulders and hips are found on the body's own surface (outermost point at
  that height near the middle, 10 % inside the skin; hips where the body is at least 5 cm wide, legs no wider than
  55 % of it), placed every frame from the body's current position and scale (bob, breathing, morph), and legs stretch
  so the feet stay on the ground.
- **More realistic fruit** (since 0.11.2): `fruit-skin.js` (MeshPhysicalMaterial per fruit), bodies 96×64 points.
  Eyes sit on the skin's most forward point across the eye and a little below it (the camera looks down), so bulging
  skin never covers them; the pear's eyes are lower, on its fuller part. The calm face (no skeleton) is more open.
- **Eyelids rebuilt** (since 0.11.3): the whole eye (eyeball, pupil and highlight as caps lying on the eyeball, lid as a
  slightly bigger half-shell) is in one group flattened together (`flat`, z 0.55); the lid rolls inside it (tilt group
  for the cross look, then the roll), so it always wraps the eyeball and never cuts through it (before, the lid was
  flattened then rolled, so it bulged through the eye). Lab: Arms up / Arms down.
- **Nothing floating** (since 0.11.3): stems, leaves and carrot tops sit on the fruit's real top (the top of the middle,
  so the apple's stem rises out of its dip); the banana's stalk sits on its top end, pointing along the curve.
- **Legs from skeletons** (since 0.11.3): legs have knees (thigh + shin); MediaPipe hips, knees and ankles give 3D
  directions (x screen-right, y up, z towards the camera from the tracker's depth guess × `legDepthTrust` 0.6), turned
  into quaternions from "hanging down". Copied legs aren't stretched to the ground (a lifted foot stays up); walking
  swing otherwise. Leg movement counts as moving (no turning to stone). Lab: "Lift a knee".
- **Troubleshooting tables** (since 0.11.3): setup view (D) outlines on the meadow: orange = a shape with no skeleton,
  "still x s of 4"; green = a rock with its size; plus a list of every shape the helper sends (distance, height,
  footprint) and what it became. The helper now sends up to `MAX_PEOPLE` 10 shapes (4 left tables further back unsent
  in a busy room); a still shape may wander `stillShapeTolerance` 0.5 m from where it was first seen, and is kept 3 s
  through blinks.
- **Crows roam and visit** (since 0.11.3): on the grass a crow sometimes explores: a row of hops (0.25 m, 0.32 s each) to
  a spot 0.6-2 m away in view and away from people, then pecks. Someone who has been a rock for `crowVisitAfterSeconds`
  (5 s) gets a crow on their rock: a crow on the grass within 5 m flutters up (1.3 s), otherwise one flies in; it flies
  off when they move. Checked by running the crows with a pretend rock-person: flew in, perched, flew off when they moved.
- **Gestures** (since 0.12.0; with skeleton tracking, recognised in `FruitCharacter.update` from the copied arm
  angles, held 0.35 s): **both arms out** to the sides (`armsOut`) → after `crowOnArmAfterSeconds` (1.2 s) a crow lands on
  one hand (smaller: `crowArmWingspan` 0.7 m; follows the hand each frame via `handPosition`; flies off when the arms
  drop, the person leaves, or someone else comes near); **one arm up, one down** (`oneUp`) → squinting lids and a big
  toothy grin (dark open mouth, row of teeth); **both arms straight up** (`bothUp`) → singing: eyes closed, a pulsing
  "O" mouth, music notes every `noteEverySeconds` (0.4 s) for `noteSeconds` (2.6 s). Holding any gesture never turns
  you to stone. Lab line-up: Both arms up / One arm up / Arms out / Arms down. Checked: all five fruit recognise each
  pose; a crow landed exactly on an apple's outstretched hand (feet 0.000 m from it).
- **A flock on your arms** (since 0.13.0): keep your arms out and another crow lands every `crowFlockEverySeconds`
  (2.5 s, ±30%) up to `maxCrowsOnArms` (12), filling `CROW_PERCHES` in `crows.js` in order: hands, forearms, top of the
  head, upper arms, near the shoulders, then a second head spot. Hands and head get `crowArmWingspan` (0.7 m) crows, the
  ones along the arms `crowFlockWingspan` (0.5 m). Each follows its spot via `FruitCharacter.perchPosition(spot)`. Arm
  crows don't count towards `maxCrows`. Drop your arms for 0.3 s and the whole flock takes off, each up to 0.5 s apart.
  The Lab's test poses now apply to meadow people too, so "Arms out" shows the flock. Checked: 12 crows on each of two
  fruit, every crow's feet within 2 mm of its spot; all 24 flew off when the arms came down.
- **Eyes watch things** (`lookAround`, since 0.13.0): each fruit picks another fruit or a crow (`FruitWorld.lookTarget`)
  and its pupils follow it (`FruitCharacter.moveEyes`; yaw up to ±0.75 rad, pitch −0.45…0.5) until it leaves: a fruit
  shrinks away or turns to stone, or a crow flies out of the picture. With nothing to watch, idle glances every 1-4 s.
  The pupils roll over the eyeball inside the flattened eye group, so they never leave the eye or poke through the lid.
- **A rock wakes up as a different fruit** (`newFruitFromRock`, since 0.13.0): once fully stone, `FruitWorld.swapFruit`
  swaps in a new `FruitCharacter` of another kind built with the old one's `rockSeed`. The rock shape only depends on
  that seed, and every fruit's rock is now the same size (`ROCK_SIZE` 0.41), so the swap can't be seen. Crows on the rock
  stay. Checked: grapes → apple, banana → grapes.
- **Crows scatter** (since 0.14.0): crows on someone's arms or head also leave when that person walks faster than
  `crowScareSpeed` (0.35 m/s), and no new ones come while they walk. Off a body, each crow bursts away in its own random
  direction (any way round, 1.5-4 m/s out, 1.2-3.4 m/s up) instead of away from the nearest person (who was the person
  it sat on). Checked: 11 crows went off in 11 different directions when the Lab person walked away.
- **Eyes switch targets** (`lookEverySeconds` [2, 5], since 0.14.0): a fruit watches one thing for 2-5 s, then picks
  something else (not the same thing again, if there's a choice), with a short idle gaze in between.
- **Far camera never looks further down than the near one** (since 0.15.1, `TvView.place`): with a fairly level real
  camera (measured about 15° down on 2026-12-16) the near camera already shows its own horizon at about 27% from the
  top. Aiming the far camera lower, to keep its horizon at `horizonFromTop`, made the far ground rise like a wall behind
  the meadow, so then the far camera copies the near one's direction and the scenery continues the meadow's floor.
  With the 34° mount in the settings the two-camera stage set works as before.
- **Flowers** (since 0.16.0, `addFlowers`, `flowerCount`, `flowerSize`): one instanced mesh of daisy-like flowers
  (a thin stem, five oval petals round a yellow middle, the head tilted towards the screen), joined by hand from
  simple shapes. Petals take each flower's instance colour; the attribute `aPetal` keeps the stem and middle their own
  colours. `onBeforeCompile` adds the grass's wind sums to MeshStandardMaterial, sharing the grass's very uniform
  objects (`uTime`, `uWind`, `uWindSpeed`, `uPushers`), so flowers sway and part exactly like the grass. Instances
  must not be turned (the wind is added in the flower's own directions).
- **Singing rock** (since 0.16.0, `singingRock`, `rockNoteSize`): singing (both arms up) no longer keeps you awake,
  so a singer who holds still turns to stone. Once `rock > 0.8` with the gesture still held, `FruitCharacter.rockFace`
  (two beady eyes with glints and an "O" mouth, placed on the front of the rock shape's own points, 86% of the way
  up so the grass doesn't hide them) pops out; `mouthPosition()` then gives the rock's mouth, and fruit-world.js
  sings half-size notes. No fruit swap while singing, so it comes back out as the same fruit when the arms drop. In
  the Lab use "Arms down" (not just unticking) to wake it, as unticking just stops copying arms.
- **Weather** (`weather.js`, settings `weather` … `rainbowHeight`, since 0.15.0): steps sunny → clouding (20 s) →
  raining (12 s) → clearing (14 s) → rainbow (25 s) → sunny. `stormEverySeconds` (120 since 0.16.0) counts from one
  storm's start to the next, so the sunny wait is that minus the ~71 s a storm takes (at least 10 s). Three
  values glide towards what each step wants: `gloom` (lerps sky top/horizon, fog, background, sun ×0.25, sky light,
  white clouds, grass `uLight`/`uGlowShow`, the sky shader's `uSunShow`), `rain` (instanced streak quads around the
  camera on the scenery layer, so both TV cameras see them; splash rings as points on the meadow layer; fewer drops
  when light) and `rainbow`. `windBoost` (up to `stormWind`) multiplies the landscape's wind for grass, pollen and
  clouds. A storm-cloud bank (one group) slides from x = -1100 to 0 to +1100. **The TV's sky strip is only ~8° above
  the horizon, and the farm's hill fills much of it,** so storm clouds sit 300-640 m away at 4-7° up, and the rainbow
  (a RingGeometry half ring with a spectrum shader, plus a faint reversed second bow) is placed 150 m away, in front
  of the farm's hill, sized as if 480 m away and scaled down; its ends tuck behind the nearer hills. It is on
  `LAYER_FAR_ONLY` (3), which the TV's near camera leaves out. Drawing it over everything (no depth test) was tried:
  the far band is mostly painted ground, so it spilled into the "meadow". Start one: the Lab's **Start a storm**
  button, **R** in the game, or `landscape.weather.startStorm()`.
- **The farm** (`farm.js`, `farm`, `farmAt`, `tractorSpeed`, since 0.14.0): `findSpot` picks a place 200-320 m away
  where the whole farm is in view and least hidden by nearer hills. The farm then sets `landscape.farmLand`, and
  `Landscape.hillHeight` blends that patch into an even slope rising away from the camera (grade 0.22), high enough
  (`clearOfHills`) to be seen over the hills in front. Without the tilt the fields were a thin line at the horizon.
  Fields are draped on the ground's own 5 m grid points (so they lie exactly on it) with polygonOffset. Buildings sink
  to the lowest ground under their corners, with walls carrying on below ground. The tractor follows a rounded
  rectangle inside the wheat field at 2.5 m/s (about 90 s a lap), turning and tipping with the slope, wheels turning.
  Built 1.4x real size so it shows. Farm is made before the ground, because the ground depends on its slope.
- **Colour variety** (`colourVariety`, since 0.13.0): each fruit's colours get a small random hue, saturation and
  lightness nudge (`fruitVariety` in `fruit-shapes.js`; the eyelids match). Kept small: at a hue of ±0.025, apples
  ranged from pink to orange.
- **Legs no longer copy the skeleton** (`legsFromSkeletons: false`, since 0.12.0): tried, but the copied legs dragged
  behind the fruit and looked bad. They keep their knees and walk on their own.
- **The banana was inside out** (fixed 0.12.0): bending it mirrored its surface, so its back was see-through (limbs and
  eyes showed through). Now the cross-section goes out at right angles the other way round; every body checked: all
  triangles face outward (the banana's inner curve counts as "inward" by the simple test, correctly). Eyes, mouth,
  shoulders and hips are placed from the body's slice at their height (`slice`), not the overall middle, so they sit on
  the curved banana.
- **Steadier table rocks** (since 0.12.0): a rock ignores small changes (0.2 m in place, 0.15 m in size) and eases
  slowly (2 % a frame) towards big ones; it stays `rockKeepSeconds` (8 s) after its table stops being seen; matched
  within 1 m.
- **Tables and chairs → rocks.** The depth helper now also sends `things`: pieces of what it has learned as furniture
  inside the play zone (every `THINGS_EVERY` s; floor spot, width, top). `FruitWorld` grows a rock for each, matched by
  position, and shrinks it away 3 s after it's gone.
- **The view: two cameras, like a stage set** (`tv-view.js`, since 0.10.2). The camera stays tilted ~34° down so it
  catches small children near the TV (the designer's call), which leaves no horizon in its picture. So the near meadow,
  fruit and rocks are drawn through a camera exactly where the real one is (+`nearLiftDegrees` 4°: the screen's bottom
  edge is ~1.5 m out), and the sky, hills, mountains and clouds through a second camera at the same spot looking out
  (horizon `horizonFromTop` 0.17 from the top). `FinishPass.renderTv` shows the far picture in the top `skyBand` (0.27)
  of the screen, blended over `skyBlend` (0.12), and always shows fruit and rocks on top using a small white-on-black
  mask picture (layer `LAYER_ACTORS`; mask material has `vertexColors` so the morphing fruit compile). Layers:
  0 scenery, 1 actors, 2 near meadow (grass, flowers, pollen, fruit ground shadows). Lights and the sun's shadow camera
  see all layers.
- **The meadow** (ideas from Abyssal Garden, below): grass blades only where the TV camera looks (a wedge out to
  `grassReach` 16 m, shrinking to nothing at the edge so there's no line); hills from `hillsFrom` 45 m; a jagged ring
  of mountains at `mountainsAt` 650 m, `mountainHeight` 115 m, snow above `snowLine`; fog/haze 40-1400 m in the sky's
  horizon colour, so the layers blend; clouds without fog; 700 flowers; 160 pollen glints.
- **Ideas borrowed from "Abyssal Garden"** (Maksymilian Dendura, MIT, https://github.com/Noniv/abyssal-garden; raw
  WebGPU, so rewritten for three.js, no code copied): instanced grass bent and swayed in the vertex shader with
  per-blade random numbers; sway as layered waves keyed to position (gusts); root-to-tip colour and backlit glow; haze
  that ties far layers into the horizon; GPU-moved particles with a minimum size; a final grade pass with dither.
  Not done yet from their list: bloom, adaptive quality (lower resolution when slow), a rock detail texture.
- **Testing:** `wild-fruit.html?demo` (pretend people in the page), the helper's `--pretend` (two people, one stops
  9 s of every 20, plus a table and a chair), and the Game Lab. `window.fruitField` / `window.gameLab` for console
  checks. Not yet tried with real people on the Astra (it was unplugged on 2026-12-16).
- **The depth helper no longer quits without a camera:** Orbbec's SDK ends the program (exit 127, no message) if a
  Pipeline starts with no camera plugged in, so `astra.camera_connected()` asks first and the helper keeps waiting.
  (The Heartbeat Games' copy has the same problem.)


## History (from the Detection Games project, where it was made)

Newer changes are in the main [AGENTS.md](../AGENTS.md) History (Heartbeat Games 2.36.0 onward).

| Version | Date | What changed |
|---|---|---|
| 0.10.0 | 2026-12-16 | **Low Hanging Fruit**: the fruit meadow game (`wild-fruit.html`) and its Game Lab (`wild-fruit-lab.html`), from the designer's whiteboard concepts. Code-made 3D fruit (apple, pear, banana, grapes, carrot) with stick limbs and faces that morph into rocks when their person holds still; tables and chairs as rocks (the helper now sends `things`); shader grass, hills, snowy mountains, clouds, pollen and a grade pass, with ideas from Abyssal Garden (MIT). Depth helper: waits instead of quitting when no camera is plugged in. Tested with pretend people; not yet on the Astra. |
| 0.10.1 | 2026-12-16 | First check on the real Astra (camera 2.02-2.03 m up, **34° down**, 30 fps): the helper picked the camera up by itself after waiting. Furniture was never learned while the game page confirmed "walkers" (flickering table pieces looked like people who walked), so the fruit game sets `confirmWalkers: false` (anyone still ~20 s becomes furniture, and their rock hands over to a furniture rock in place). Things narrower than `minRockWidth` 0.25 m are left out; rocks capped at `maxRockHeight` 1.3 m; a new id where a player just vanished keeps that player's fruit. With 34° tilt the view lifts ~19° for the horizon, so the screen's bottom edge is ~3.4 m out (the camera itself sees from ~1.3 m). |
| 0.10.2 | 2026-12-16 | The camera stays at ~34° down (to catch kids), so the TV view became two cameras: the meadow and fruit seen exactly as the real camera sees them (bottom edge ~1.5 m out), the far scenery from a second camera looking at the horizon in the top band, blended, fruit and rocks always on top. Starting tilt 34°. Furniture rocks are never much taller than wide (no standing stones). Checked on the real Astra. |
| 0.10.3 | 2026-12-16 | Fruit arms copy people's arms: skeleton tracking on the Astra's colour camera matched to depth people (`skeleton-arms.js`); fruit arms got elbows; Lab line-up "Wave arms" test. Checked with a made-up skeleton; not yet with a real person. |
| 0.10.4 | 2026-12-16 | The designer saw the arms not moving. Likely cause: standing in one spot to test arms counted as holding still (fruit → rock, and after ~20 s the helper learned them as furniture, so the skeleton had no person). Now moving an arm more than `armsStillDegrees` (25°) counts as moving, and people with a matched skeleton are confirmed to the helper (`DepthPeople.confirm`), so they're never learned as furniture (tables have no skeleton). New setup view in the game (key D): camera picture with skeletons (green = matched), the depth people, and status lines. Camera opening no longer asks for a blank device id (OverconstrainedError when names aren't known yet). |
| 0.11.0 | 2026-12-16 | Arms work on the real camera (the designer). Fewer false people: new fruit only for depth people with a skeleton (`requireSkeleton`). Fruit faces follow the arms: modelled eyelids squint and the mouth frowns with arms down, eyes open wide and smile with arms up. Crows land on the grass and rocks now and then and fly off when someone comes near (`crows.js`). Lab: arms up/down tests, Call a crow. |
| 0.11.1 | 2026-12-16 | **Reuse, don't rebuild** (the designer): the Heartbeat Games' creatures (crow, cat, chameleon, Blender skins) are now shared through `shared/heartbeat-games/` (`tools/sync-heartbeat-assets.py`, `shared/load-heartbeat-creatures.js`); the meadow's crows are the Heartbeat Games' crow instead of a hand-built one. CC BY-SA credit for the crow art in the footers. New ground rule: check other JUMP projects for assets first. |
| 0.11.2 | 2026-12-16 | Tables as rocks even if the helper never learns them (still no-skeleton shapes → rocks after 4 s, footprint from new `width`/`deep`, pieces merged). Arms and legs always attached (placed on the body surface every frame; legs reach the ground). More realistic fruit skins (`fruit-skin.js`) and eyes that bulging skin can't cover. |
| 0.11.3 | 2026-12-16 | Eyelids rebuilt to wrap the eyes; stems and the banana's stalk on the real surface; leg tracking with knees (3D directions from the skeleton); table troubleshooting in the setup view (outlines and a shape list), helper sends 10 shapes, still shapes more forgiving; crows explore by hopping and visit people who've been rocks for 5 s, flying off when they move. |
| 0.12.0 | 2026-12-16 | Gestures: arms out → a crow lands on your hand; one arm up → squint and toothy grin; both arms up → singing with floating music notes (`music-notes.js`). Leg copying turned off (looked bad). Banana fixed (was inside out, see-through from behind); face and limbs placed from the body's slice. Steadier table rocks. |
| 0.13.0 | 2026-12-16 | A flock on your arms: keep them out and another crow lands every few seconds, up to 12 (hands, arms, head). Eyes watch another fruit or a crow until it leaves. A rock wakes up as a different fruit. Every fruit's colours slightly different. Lab test poses apply to meadow people too. |
| 0.14.0 | 2026-12-16 | Crows on your arms scatter in random directions when you drop your arms or walk off. Eyes pick something new to watch every 2-5 s. A little farm in the far distance (`farm.js`): barn, silo, farmhouse, trees, patchwork fields and a tractor slowly driving round. |
| 0.15.0 | 2026-12-16 | Now and then a little storm (`weather.js`): dark clouds roll in, the wind picks up, it rains for a few seconds, then it clears and a rainbow arches over the farm. Lab button **Start a storm**; **R** in the game. |
| 0.15.1 | 2026-12-16 | The far scenery no longer rises like a steep hill behind the meadow: the TV's far camera never tilts further down than the near one (`tv-view.js`). The depth camera measured the real camera at about 15° down (not the 34° in the settings), so the near camera already showed its own horizon, and the far camera, aimed lower, made the far ground climb up behind the meadow. Now both look the same way and the ground is one plane. |
| 0.16.0 | 2026-12-16 | Flowers have petals and stems and sway with the same wind as the grass (and part for walking fruit). Storms start every 2 minutes. Sing and hold still: you turn into a singing rock with tiny eyes and tiny notes. |
| 0.16.1 | 2026-12-16 | Table and chair rocks now look just like the rocks people turn into: the same finely divided, smoothly shaded rock shape (`makeRockGeometry`, SphereGeometry 96×64, was a flat-shaded icosahedron) and the same stone skin (`makeFruitMaterial` with `setFruitRock(…, 1)`: grain, flecks, fine bumps). |
| 0.17.0 | 2026-12-17 | Renamed **Wild Fruit** and moved to the studio as **game 3 of the Heartbeat Games** (`HeartbeatGames/wild-fruit/`): its own depth helper there, three.js kept locally, the Heartbeat Games' crow and body tracker used directly; the menu's button 3 opens it and BACK returns. This folder keeps the development copy (file names unchanged). |
