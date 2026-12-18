# Wild Fruit's depth helper (Orbbec Astra 2)

A small program that lets **Wild Fruit** (`../wild-fruit.html`) use the **Orbbec Astra 2**'s depth camera. The depth
camera measures where each person stands and how tall they are, where the real floor is, and which still things
(tables, chairs) are in the room, so the game can turn people into fruit and furniture into rocks.

It's a version of the Heartbeat Games' own helper (`../../tools/depth-bridge`), first made for JUMP's Detection Games
project, with a bigger play zone (out to 10 m), the room's furniture (`things`) and its own ports (8792 / 8793), so
it never mixes up with the Heartbeat Games' helper (8790 / 8791). Only one program can use the camera at a time.

## At the studio: nothing to do

The launcher (`heartbeat-launcher.ahk`, the "Start Heartbeat Games" shortcut) does it all. When someone picks
**Wild Fruit** (button 3) on the menu, the page asks the launcher to swap helpers: it stops the Heartbeat Games'
helper, starts this one, and Wild Fruit opens. **BACK** swaps them back and the menu returns. It uses the Heartbeat
Games' own Python (`../../tools/depth-bridge/python`).

## By hand (testing)

1. Close the Heartbeat Games (or stop their helper), so the camera is free.
2. Double-click **`start-depth-helper.bat`** here and leave its window open.
3. Open **http://localhost:8793/wild-fruit/wild-fruit.html** in Chrome.

Options (add them after `depth_bridge.py` in the .bat file): `--show` (a window of the play zone and the people
found), `--pretend` (two made-up people, no camera), `--serve-only` (just serve the pages).

## Files

| File | What it does |
| --- | --- |
| `depth_bridge.py` | starts everything: the WebSocket the game reads (ws://localhost:8792), the web server for the pages (http://localhost:8793, the whole Heartbeat Games folder), and the camera loop |
| `astra.py` | the camera: depth pictures, and the calibration (read once at the start; kept in `camera-calibration.json`; the Heartbeat Games' saved numbers are used if this helper has none yet) |
| `people.py` | finds the floor, the people in the play zone and the still things |
| `settings.py` | every setting: the play zone, how still is "furniture", the ports |
| `start-depth-helper.bat` | starts it by hand, with the right Python |
