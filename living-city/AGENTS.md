# Living City: notes for AI assistants (and people)

Game 4 of the Heartbeat Games. **A rough first version** plays (2026-12-25; storyboards 1 to 4, plain shapes; not on the menu, not
tried with real people). People drive into an empty field as little
trucks, and a city grows where they stop and return. Drawings: [`storyboards/living-city/`](../storyboards/living-city/README.md).

## How it plays (the designer's description)

- **Moving = a truck** at your feet, leaving tracks, with a few crows circling your body and head.
- **Standing still = a house.** Little trees spring up, then gardens. The tracks to it slowly become dirt roads.
- **Starting a spot takes a second or more of holding still.** Then run somewhere new and start another.
- **Walk away and you're a truck again.** The house stays, then slowly sinks into the field. The trees stay and keep growing
  slowly; the garden grows wild.
- **Come back, even just passing through,** and that spot carries on developing.
- **Standing in one spot has a maximum:** a hotel or small factory, with small houses, gardens and trees around it
  (storyboard 3).
- **The key to collaboration: buildings decay more slowly than they grow.** People can pass through old spots and "juice them
  up", so they build several and run between them.
- **Everything becomes city** (storyboard 4) only when many spots are kept active.
- **One person alone can build the whole city** (decided 2026-12-23): start a few spots, then run all around, activating each
  one so it grows, until they join into a whole city.
- **Later ages:** smoky industrial, futuristic space age, eco solarpunk, stone-temple magical technology, then almost
  transparent "ghost" buildings, half in our dimension and half in another. Open to more ideas.

## The first version

Open `living-city.html` from a web address, not as a file: at the studio, start `../wild-fruit/depth-bridge/start-depth-helper.bat`, then
`http://localhost:8793/living-city/living-city.html`. Without the helper, a pretend person plays and the mouse is a person too.
`?demo=one`, `drive` (storyboard 1: two people who never stop), `settle` (storyboards 2 and 3: two people stop and stay), `race` (four of them), `still`, `leave`, `pair`, `four`, `city` (one person builds it all), `meet` (two people who stop at the same towers) or `share` (four do) picks a plan; `?mouse` is the mouse alone.

| File | What it does |
|---|---|
| `city/city-settings.js` | Every number: stopping, growing, sinking, roads, the field |
| `city/city-rules.js` | What happens, with no drawing in it: people, spots, coming back ("juice"), roads, the lots between the spots |
| `city/city-view.js` | Trucks, houses, hotels, factories, trees: a few shapes, each drawn many times in one go |
| `city/city-field.js` | The land behind (storyboard 1): three rows of low hills, and mountains on both sides with a gap |
| `city/ground-map.js` | Tracks, roads and gardens, painted as one picture on the ground; the grass doesn't grow there |
| `city/truck-crows.js` | Crows trailing behind whoever is driving (circling when they slow down) |
| `city/pretend-builders.js` | Pretend people |

The meadow, view, people tracking, mouse person and quality levels are Wild Fruit's own files, loaded from `../wild-fruit/`: **a change there
changes this game too.** Someone counts as a person once they've walked 0.4 m, so no skeletons are needed yet.

**Tracks** (run 8) are darkest just behind the truck and then go fainter (`freshMetres`, `oldTracks`). With four people running the same way, you still
can't tell whose are whose.

**The farm** (storyboard 2, run 10). For about 10 seconds a spot is a house with two tall trees, a garden, a dirt road and a car, all together, before the hotel comes. That
depends on several times fitting together (`growSeconds`, `dirtSeconds`, and `treeGrown`, `bigGrown` and `gardens` in `city-view.js`), so run the test after changing any of them. The garden goes on
the side away from the first road, and nothing in it grows on a road.

**The town** (storyboard 3, run 12). When a spot becomes a hotel or factory, the two garden beds by the house turn into a parking lot, up to three ploughed fields come further out, and
its roads turn into highways. Nothing stands on a road: when a new one comes, little houses go down and come up again where there's room (or stay away), and trees in its way go.

**The road between neighbours** (run 12). While two people *both* stay at spots less than 3.9 m apart, a road grows from each place towards the other and joins in the middle, after about
10 seconds. If one leaves too soon it shrinks back; once joined it stays. It only comes between places that aren't connected yet, so people who drive about seldom see it. One person can't make it.
`joinNeighbours` and `wayBetween` in `city-rules.js`; `neighbour...` in `city-settings.js`.

**How everything becomes city** (run 6). The field is divided into about 90 lots. Each *trip* from one spot to another builds on the unfinished
lots nearest to the way: a garden, then a house, then a block, a workshop or a little park. Standing still makes no trips. A spot only makes city
about 2 m around itself, so a whole city needs many spots. While at least three hotels or factories are awake, each visit also grows them into towers,
with a crane until they're done. When a spot goes to sleep, the lots nearest to it slowly sink back.

**Meeting at a tower** (run 14). A finished tower keeps its crane. When somebody stops there, a floor in their truck's colour hangs from it, beside a white half that swells and shrinks. When a second person stops at the same
tower, everyone there gets a floor in their colour, up to five on one tower. To give another you must go away and come back. One person alone never gets one. With nobody about, the floors go first, then the tower sinks.
`layFloors` in `city-rules.js`; `mostFloors` and `floor...` in `city-settings.js`. 

**Asking for a second person** (run 16). In front of each finished tower are two parking places (more when more people come). Whoever stops there keeps their truck, parked in one, instead of becoming a house. While they're alone the other place
blinks, and a dotted line arches from the nearest other person to it; it asks the same person for `callSeconds` before it may turn to another. With somebody parked, the tower doesn't duck for trucks within `CityView.ARRIVING`, but still does for
those driving behind. Nothing is built or grown on the places. `whoToCall` in `city-rules.js`, `givePlaces` and `call` in `city-view.js`, `places` in `ground-map.js`; `towerCalls: false` turns the line off. Helpers who saw pictures said it takes two.

**Whoever is called sees it's them** (run 18). The line, the blinking place and the missing half on the crane have the called person's colour (white when there's nobody to call). Their truck carries a piece of tower (`parcel` in `city-view.js`, `CityView.PARCEL`), which rises to the top once both are parked; if they
were standing as a house, their truck comes out in front. `calledCarry: false` takes the piece away. In pictures the colours mattered far more than the piece.

**Buildings and trees duck** when they'd hide a truck from the big screen's view, just enough to show it, and come back up after it has passed.

Test: `node tools/test-living-city.mjs` (the rules, about 35 seconds; or `--part 1/4` to `4/4` side by side, about 18), `--pictures` (what it looks like, and whether the trucks can be seen;
with `--no-rules`, only that),
`--layouts` (spots in random places).

Not built yet: the later ages, sounds, a menu tile and BACK.

## Testing growth and decay

Run the same length of game with pretend people:

| Pretend people | Should reach |
|---|---|
| One, standing still | Storyboard 3 at most |
| One, starting a few spots, then running round them all | Storyboard 4: the whole city |
| Four, each staying put | Storyboard 3 in four places, not a full city |
| Four, sharing and revisiting spots | Storyboard 4 |

Where it stands (2026-12-25, run 6): all four rows are right for five well-spread spots. One person takes about 2 minutes, four sharing about 45 seconds.
With three spots, 54 to 74% of the field becomes city. Together is *sooner*, but the city itself is the same.

It fails if working together looks no different, or if somebody alone gets nothing.

## Where to start

- **From `../wild-fruit/`:** people tracking (`city3d/depth-people.js`, `depth-bridge/`), the mirror view (`fruit/tv-view.js`),
  landscape, weather, crows, quality levels, crash and tracker watchdogs, pretend people and the mouse person. Share
  code where it's sensible instead of copying it. "Hold still and turn to stone" is close to "stop and become a house".
- **From `from-3d-city/`:** four files from JUMP's earlier 3D City experiment, for reference: window styles, rooftops and buildings
  that spring up. They don't run by themselves. That city was a map of Boise; this one grows from people's tracks.
