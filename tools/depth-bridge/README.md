# The depth helper (Orbbec Astra 2)

A small program that lets the games' **camera mode** use the **Orbbec Astra 2**'s depth camera, so players who
overlap or stand close together don't get mixed up. Camera mode works without it (colour camera only); with it,
each player is tracked on their own.

## How to use it

1. Plug the Astra 2 into the computer.
2. Double-click **`start-depth-helper.bat`** (in this folder) and leave its window open.
   - It uses its own Python, kept in the `python` folder here (Orbbec's SDK and the rest already installed), so nothing
     else needs installing. Without that folder, the first time it sets itself up (needs **Python 3.13 or 3.14** from
     python.org, and the internet).
   - What it says goes into `depth-helper-log.txt` here too (handy when the desktop shortcut started it, hidden).
3. Then open **http://localhost:8791/heartbeat-games.html?camera=depth** in Chrome (the helper serves the games, so no
   internet is needed). The desktop shortcut does steps 2 and 3 by itself when `config.js` says `controls: "camera"`.
4. To see what the helper sees, run it with **`--show`**: a window shows the play zone and the people it finds,
   each with a number. Useful when setting up.

## What it does

Each time the camera sends a picture (30 a second):

1. **Finds the floor by itself**, then keeps only what's inside the **play zone**: above the floor, over the
   patch of floor in front of the screen. People waiting further back or walking past are left out.
   Mark the zone on the floor with tape, so players know where to stand.
2. **Cuts wherever the depth jumps**, so two people one behind the other come apart even where they overlap
   in the picture. Each remaining piece that's tall and big enough is a person.
3. **Leaves out what never moves.** A spot whose depth hasn't changed for 20 seconds, like furniture, is learned
   and ignored. So even a busy room needs no "empty room" photo. People always move a little, and anyone the
   game has found a skeleton on is never learned.
4. **Keeps track of who's who** by where each person stands on the floor, so ids stay the same as people move.
5. **Serves the games themselves** at `http://localhost:8791` (this computer only), so the games' body tracker loads from
   the games folder: **no internet needed**. (A page opened straight from the folder can't load the tracker's files.)
   It starts this, and the connection for the games, first, then waits for the camera, trying again every few
   seconds if it isn't plugged in, or comes unplugged.
6. **Sends the games** the list of people and a small "who's where" map each time they ask (always the newest, so nothing
   piles up on the way), over a WebSocket on this computer only (`ws://localhost:8790`). Nothing goes over the internet,
   and nothing is saved.

**It reads only the depth camera.** Chrome reads the Astra's colour camera itself and finds the skeletons there, the
quickest way (the two can share the camera). The games then use the "who's where" map to tell people apart, to ignore
joints hidden behind someone nearer, and to leave out people outside the play zone. The camera's calibration (how the
depth and colour cameras sit) is read once at the start, before Chrome takes the colour camera, and saved in
`camera-calibration.json` for restarts.

## Settings

All in **`settings.py`**, with plain comments: the play zone's size, how big a jump in depth separates people,
how long before still things count as furniture, and more.

## Files

| File | What it does |
|---|---|
| `start-depth-helper.bat` | Starts it (and sets it up the first time). |
| `depth_bridge.py` | The main program: camera → people → games. |
| `astra.py` | Opens the Astra 2's depth camera with Orbbec's SDK and lines depth up with the colour picture. |
| `people.py` | Finds the floor, the play zone and the people in it, and who's who. |
| `settings.py` | Every setting. |
| `requirements.txt` | What it needs from Python's package index: Orbbec's SDK (`pyorbbecsdk2`, Apache 2.0), NumPy, OpenCV, websockets. |

Orbbec's SDK source and example programs are a good reference: <https://github.com/orbbec/pyorbbecsdk>.
