# depth_bridge.py: the depth helper. Run it on the computer the Orbbec Astra 2 is plugged into, and leave it
# running while the games are open in camera mode (camera.html). Start it with start-depth-helper.bat.
#
# It reads only the Astra's DEPTH camera (astra.py). Each time a depth picture arrives, it:
#   - finds the people in the play zone (people.py), each with an id that stays the same,
#   - sends the games the list of people and a small "who's where" map (each person's spots hold their label number),
#     lined up with the colour picture, over a WebSocket on this computer only (ws://localhost:8790).
# Chrome reads the colour camera itself and finds the skeletons there (the quickest way); the games use this to tell
# people apart, to leave out joints hidden behind someone in front, and to ignore people outside the play zone.
# (2.32-2.35.3 sent pictures, then skeletons found here, from the SDK's colour picture: each way was slower to feel.)
#
# It also serves the games folder itself at http://localhost:8791 (this computer only), so the games and their body
# tracker load with no internet (a page opened straight from the folder can't load the tracker's files). The launcher
# opens http://localhost:8791/heartbeat-games.html?camera=depth. Both start first; then it waits for the camera, trying
# again every few seconds if it isn't plugged in or comes unplugged.
#
# Options:  --serve-only      only serve the games (no camera, no depth): for camera mode with the colour camera alone,
#                             read by Chrome itself (config.js: depthCamera: false)
#           --show            a window showing the play zone and the people found (to set the zone up)
#           --save-debug FILE save one such picture after a few seconds (--save-after N: after N seconds), then carry on
#
# One message per depth picture, all in one binary block (numbers little-endian):
#   4 bytes: length of the JSON text  |  the JSON text  |  the "who's where" map: one byte per spot, labelWidth x labelHeight
# The JSON: {t, captured, width, height, labelWidth, labelHeight, people: [{id, label, box, floor, depth, top, area}],
# cameraHeight, fps}. box is in the colour picture's pixels (width x height); the map covers the same picture.

import argparse, asyncio, functools, http.server, json, os, struct, sys, threading, time
import numpy as np
import cv2
import websockets

# Everything it says also goes into depth-helper-log.txt here, so a problem is visible even when the launcher starts it
# with its window hidden. (Kept short: started afresh each time.)
LOG_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "depth-helper-log.txt")


class Log:
    def __init__(self, screen):
        self.screen, self.file = screen, open(LOG_PATH, "w", encoding="utf-8", buffering=1)

    def write(self, text):
        self.file.write(text)
        if self.screen:
            try: self.screen.write(text)
            except Exception: pass

    def flush(self):
        self.file.flush()
        if self.screen:
            try: self.screen.flush()
            except Exception: pass


sys.stdout = Log(sys.stdout)
sys.stderr = sys.stdout

import settings
from astra import Astra
from people import PeopleFinder
import health_log

latest = {"packet": None, "number": 0}           # the newest message, shared with the WebSocket side
new_packet = None                                 # an asyncio.Event, set when a new message is ready
server_loop = None


finder = None                                     # the PeopleFinder (the game tells it who it confirmed)


# What a game sends back: {"confirmed": [ids]}, the people it found a skeleton on.
# ... and {"next": true} when it's ready for another picture. Pictures are only sent when asked for, and always the
# newest one, so they never pile up on the way (they did: a busy game fell seconds behind the camera).
async def listen(socket, wants_next):
    async for message in socket:
        try:
            note = json.loads(message)
            if finder and "confirmed" in note:
                finder.confirm(note["confirmed"])
            if note.get("next"):
                wants_next.set()
        except (ValueError, AttributeError):
            pass


async def serve_client(socket):
    sent = 0
    wants_next = asyncio.Event()
    wants_next.set()                              # (the first picture goes straight away)
    print("A game connected.", flush=True)
    asyncio.ensure_future(listen(socket, wants_next))
    try:
        while True:
            await wants_next.wait()
            while latest["number"] == sent:       # (wait for a picture newer than the last one sent)
                await asyncio.sleep(0.003)
            wants_next.clear()
            sent = latest["number"]
            await socket.send(latest["packet"])
    except websockets.ConnectionClosed:
        print("A game disconnected.", flush=True)


def run_server():
    global new_packet, server_loop
    async def main():
        global new_packet
        new_packet = asyncio.Event()
        async with websockets.serve(serve_client, "localhost", settings.PORT, max_size=None, compression=None):
            await asyncio.Future()
    server_loop = asyncio.new_event_loop()
    server_loop.run_until_complete(main())


# The games folder (two folders up from here), served to this computer only.
GAMES_FOLDER = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


class QuietFiles(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm",
                      ".task": "application/octet-stream", ".svg": "image/svg+xml"}

    def log_message(self, *args):                 # (no line printed for every file)
        pass

    # The games page and Wild Fruit send a health line once a minute (health_log.py): written to health-log.txt.
    def do_POST(self):
        if self.path != "/health":
            self.send_error(404); return
        length = min(int(self.headers.get("Content-Length") or 0), 4000)
        text = self.rfile.read(length).decode("utf-8", "replace")
        source, _, rest = text.partition(":")
        health_log.write(source[:12] or "page", rest)
        self.send_response(204); self.end_headers()


def run_games_server():
    handler = functools.partial(QuietFiles, directory=GAMES_FOLDER)
    http.server.ThreadingHTTPServer(("localhost", settings.GAMES_PORT), handler).serve_forever()


def publish(packet):
    latest["packet"], latest["number"] = packet, latest["number"] + 1
    if server_loop and new_packet:
        server_loop.call_soon_threadsafe(lambda: (new_packet.set(), new_packet.clear()))


def debug_picture(depth_mm, people, labels, finder):
    near = np.clip(255 - depth_mm / 20, 0, 255).astype(np.uint8)       # (nearer is lighter; 5 m and more, black)
    near[depth_mm <= 0] = 0
    view = cv2.cvtColor(cv2.resize(near, (finder.w * 2, finder.h * 2), interpolation=cv2.INTER_NEAREST), cv2.COLOR_GRAY2BGR)
    tint = np.zeros_like(view)
    big = cv2.resize(labels, (view.shape[1], view.shape[0]), interpolation=cv2.INTER_NEAREST)
    palette = [(0, 0, 0), (43, 102, 224), (214, 79, 122), (90, 180, 90), (200, 160, 40)]
    for label in range(1, 5):
        tint[big == label] = palette[label]
    view = cv2.addWeighted(view, 1, tint, 0.6, 0)
    for p in people:
        x, y, w, h = [v * 2 // settings.WORK_SCALE for v in p["box"]]
        cv2.rectangle(view, (x, y), (x + w, y + h), palette[p["label"] % 5], 2)
        cv2.putText(view, f"#{p['id']} {p['floor'][1]:.1f}m", (x, max(14, y - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
    height = finder.camera_height()
    cv2.putText(view, f"camera {height} m above the floor" if height else "looking for the floor...", (8, view.shape[0] - 10),
                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
    return view


def main():
    options = argparse.ArgumentParser(description="Finds people with the Orbbec Astra 2 and sends them to the games.")
    options.add_argument("--serve-only", action="store_true", help="only serve the games: no camera, no depth")
    options.add_argument("--show", action="store_true")
    options.add_argument("--save-debug")
    options.add_argument("--save-after", type=float, default=4, help="seconds to wait before --save-debug saves")
    args = options.parse_args()

    global finder
    health_log.start("helper")
    if args.serve_only:                           # (the colour camera alone: Chrome reads it; we only serve the games)
        threading.Thread(target=run_games_server, daemon=True).start()
        print(f"Serving the games only (no depth): http://localhost:{settings.GAMES_PORT}/heartbeat-games.html?camera=colour", flush=True)
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            return
    threading.Thread(target=run_server, daemon=True).start()
    threading.Thread(target=run_games_server, daemon=True).start()
    print(f"Depth helper running. Games: http://localhost:{settings.GAMES_PORT}/heartbeat-games.html?camera=depth  (Ctrl+C to stop)", flush=True)
    camera = None
    started, frames, rate_time, fps, saved = time.time(), 0, time.time(), 0.0, False
    try:
        while True:
            if camera is None:                    # (waiting for the camera: try again every few seconds)
                try:
                    camera = Astra()
                    finder = PeopleFinder(camera.lens, camera.size)
                    print("The depth camera is running.", flush=True)
                except Exception as error:
                    print("Waiting for the depth camera:", error, flush=True)
                    time.sleep(settings.CAMERA_RETRY)
                    continue
            try:
                pair = camera.next()
            except Exception as error:            # (it came unplugged, say)
                print("Lost the depth camera:", error, flush=True)
                try: camera.close()
                except Exception: pass
                camera = None
                continue
            if pair is None:
                continue
            depth_mm, captured = pair
            people, labels = finder.find(depth_mm)
            frames += 1
            if time.time() - rate_time > 1:
                fps, frames, rate_time = frames / (time.time() - rate_time), 0, time.time()
                health_log.stats["depth pictures a second"] = round(fps)
            info = {"t": time.time(), "captured": captured, "width": camera.size[0], "height": camera.size[1],
                    "labelWidth": finder.w, "labelHeight": finder.h, "people": people,
                    "cameraHeight": finder.camera_height(), "fps": round(fps, 1)}
            text = json.dumps(info).encode()
            publish(struct.pack("<I", len(text)) + text + labels.tobytes())
            if args.show or (args.save_debug and not saved and time.time() - started > args.save_after):
                view = debug_picture(depth_mm, people, labels, finder)
                if args.save_debug and not saved:
                    cv2.imwrite(args.save_debug, view)
                    saved = True
                    print("Saved", args.save_debug, "| people:", [(p["id"], p["floor"], p["top"]) for p in people],
                          "| camera height:", finder.camera_height(), "| fps:", round(fps, 1), flush=True)
                if args.show:
                    cv2.imshow("Depth helper: the play zone (press Q to close the window)", view)
                    if cv2.waitKey(1) & 0xFF in (ord("q"), 27):
                        cv2.destroyAllWindows(); args.show = False
    except KeyboardInterrupt:
        pass
    finally:
        if camera:
            camera.close()


if __name__ == "__main__":
    main()
