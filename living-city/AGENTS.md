# Living City: notes for AI assistants (and people)

Game 4 of the Heartbeat Games. **Not built yet:** this is the design. People drive into an empty field as little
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

## Testing growth and decay

Run the same length of game with pretend people:

| Pretend people | Should reach |
|---|---|
| One, standing still | Storyboard 3 at most |
| One, starting a few spots, then running round them all | Storyboard 4: the whole city |
| Four, each staying put | Storyboard 3 in four places, not a full city |
| Four, sharing and revisiting spots | Storyboard 4 |

It fails if working together looks no different, or if somebody alone gets nothing.

## Where to start

- **From `../wild-fruit/`:** people tracking (`city3d/depth-people.js`, `depth-bridge/`), the mirror view (`fruit/tv-view.js`),
  landscape, weather, crows, quality levels, crash and tracker watchdogs, pretend people and the mouse person. Share
  code where it's sensible instead of copying it. "Hold still and turn to stone" is close to "stop and become a house".
- **From `from-3d-city/`:** four files from JUMP's earlier 3D City experiment, for reference: window styles, rooftops and buildings
  that spring up. They don't run by themselves. That city was a map of Boise; this one grows from people's tracks.
