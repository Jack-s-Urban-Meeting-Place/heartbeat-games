# astra.py: opens the Orbbec Astra 2's DEPTH camera and hands out the newest depth picture, lined up with the colour
# camera's view.
#
# Uses Orbbec's own SDK (pyorbbecsdk, Apache 2.0). Depth is in millimetres; 0 means "no reading" (too near, too far,
# shiny or dark surfaces).
#
# Why depth only (since 2.35.4): the colour picture is read by Chrome itself (the quickest way: in tests, colour through
# the SDK was held back 90-210 ms waiting to be paired with depth, and even unpaired it never felt as snappy). The two
# can share the camera: Chrome takes the colour camera, this takes the depth camera (checked: both steady at 30 a
# second together). The games find the skeletons in Chrome's colour picture, and use what this sends (who is where, and
# who's in front) to tell people apart.
#
# Lining depth up with colour: the two cameras sit side by side and see slightly differently, so each depth point is
# turned into a 3D point, moved into the colour camera's view (the camera's own calibration numbers) and drawn onto a
# small grid the size people.py works at (the colour picture's size / WORK_SCALE), keeping the nearest where several
# land. The calibration numbers can only be read while the colour camera is running too, so they're read once at the
# start (before Chrome takes the colour camera) and kept in camera-calibration.json for when that isn't possible.
#
# Always the NEWEST: the camera hands each picture to a little function here as it arrives, which keeps only the latest
# one. If the helper is ever slower than the camera for a moment, old pictures are skipped, never queued.

import math
import json
import os
import threading
import time
import numpy as np
from pyorbbecsdk import Pipeline, Config, OBSensorType, OBFormat

import settings

CALIBRATION_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "camera-calibration.json")
# (if this helper has none saved yet, the Heartbeat Games' helper's numbers for the same camera will do)
HEARTBEAT_CALIBRATION = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools", "depth-bridge", "camera-calibration.json")


def depth_profile(pipe):
    return pipe.get_stream_profile_list(OBSensorType.DEPTH_SENSOR).get_video_stream_profile(
        settings.DEPTH_WIDTH, settings.DEPTH_HEIGHT, OBFormat.Y16, 30)


# The calibration: both cameras' lens numbers and how the depth camera sits relative to the colour one.
def read_calibration():
    try:
        pipe = Pipeline()
        config = Config()
        colour = pipe.get_stream_profile_list(OBSensorType.COLOR_SENSOR).get_video_stream_profile(
            settings.COLOUR_WIDTH, settings.COLOUR_HEIGHT, OBFormat.RGB, 30)
        config.enable_stream(depth_profile(pipe))
        config.enable_stream(colour)
        pipe.start(config)
        try:
            cam = pipe.get_camera_param()
            lens = lambda i: {"fx": float(i.fx), "fy": float(i.fy), "cx": float(i.cx), "cy": float(i.cy),
                              "width": int(i.width), "height": int(i.height)}
            calibration = {"depth": lens(cam.depth_intrinsic), "colour": lens(cam.rgb_intrinsic),
                           "rot": np.asarray(cam.transform.rot, dtype=float).ravel().tolist(),
                           "move": np.asarray(cam.transform.transform, dtype=float).ravel().tolist()}
        finally:
            pipe.stop()
            time.sleep(0.3)
        text = json.dumps(calibration, indent=1)        # (made in full first, so a problem never leaves half a file)
        with open(CALIBRATION_FILE, "w") as f:
            f.write(text)
        return calibration
    except Exception as error:                   # (the colour camera is busy: Chrome has it) - use the saved numbers
        for saved in (CALIBRATION_FILE, HEARTBEAT_CALIBRATION):
            if os.path.exists(saved):
                with open(saved) as f:
                    return json.load(f)
        raise RuntimeError(f"couldn't read the camera's calibration ({error}), and none is saved yet")


# Is an Orbbec camera plugged in? (Asked first, because Orbbec's SDK quits the whole program, with no error,
# if a Pipeline is started when no camera is connected; found 2026-12-16.)
def camera_connected():
    from pyorbbecsdk import Context
    return Context().query_devices().get_count() > 0


class Astra:
    def __init__(self):
        calibration = read_calibration()
        self.pipe = Pipeline()
        config = Config()
        config.enable_stream(depth_profile(self.pipe))
        self.depth_frame, self.arrived = None, threading.Event()
        self.pipe.start(config, self.keep_newest)
        # The colour camera's lens numbers (focal length and centre, in pixels), to turn depth into 3D points.
        c = calibration["colour"]
        self.lens = {k: c[k] for k in ("fx", "fy", "cx", "cy")}
        # how wide the colour camera sees, side to side (the 3D city's camera copies it; ~75 deg on the Astra 2)
        self.fov_degrees = round(math.degrees(2 * math.atan(c["width"] / 2 / c["fx"])), 1)
        self.size = (settings.COLOUR_WIDTH, settings.COLOUR_HEIGHT)
        self.prepare_lining_up(calibration)

    # Called by the camera with each new depth picture: keep it (replacing any not yet used).
    def keep_newest(self, frames):
        d = frames.get_depth_frame()
        if d:
            self.depth_frame = d
            self.arrived.set()

    # Works out once, for every depth pixel we use, its direction from the depth camera.
    def prepare_lining_up(self, cal):
        step, di, ci = settings.DEPTH_STEP, cal["depth"], cal["colour"]
        u, v = np.meshgrid(np.arange(0, di["width"], step), np.arange(0, di["height"], step))
        self.ray_x = ((u - di["cx"]) / di["fx"]).astype(np.float32).ravel()
        self.ray_y = ((v - di["cy"]) / di["fy"]).astype(np.float32).ravel()
        self.rot = np.array(cal["rot"], dtype=np.float32).reshape(3, 3)
        self.move = np.array(cal["move"], dtype=np.float32)        # millimetres
        s = settings.WORK_SCALE
        self.small = (settings.COLOUR_WIDTH // s, settings.COLOUR_HEIGHT // s)
        self.cfx, self.cfy, self.ccx, self.ccy = ci["fx"] / s, ci["fy"] / s, ci["cx"] / s, ci["cy"] / s

    # One depth picture -> distances in millimetres on the small grid that matches the colour picture (0: no reading).
    def line_up(self, d):
        step = settings.DEPTH_STEP
        raw = np.frombuffer(d.get_data(), dtype=np.uint16).reshape(d.get_height(), d.get_width())
        z = raw[::step, ::step].ravel().astype(np.float32) * d.get_depth_scale()
        keep = z > 0
        z, rx, ry = z[keep], self.ray_x[keep], self.ray_y[keep]
        x, y = rx * z, ry * z
        r, m = self.rot, self.move
        X = r[0, 0] * x + r[0, 1] * y + r[0, 2] * z + m[0]
        Y = r[1, 0] * x + r[1, 1] * y + r[1, 2] * z + m[1]
        Z = r[2, 0] * x + r[2, 1] * y + r[2, 2] * z + m[2]
        w, h = self.small
        col = np.round(X / Z * self.cfx + self.ccx).astype(np.int32)
        row = np.round(Y / Z * self.cfy + self.ccy).astype(np.int32)
        inside = (col >= 0) & (col < w) & (row >= 0) & (row < h) & (Z > 0)
        grid = np.full(w * h, np.inf, dtype=np.float32)
        np.minimum.at(grid, row[inside] * w + col[inside], Z[inside])
        grid[np.isinf(grid)] = 0
        return grid.reshape(h, w)

    # Waits for the next depth picture: (depth in millimetres on the small grid, when it reached the computer in
    # seconds since 1970), or None if none came.
    def next(self, timeout_ms=500):
        if not self.arrived.wait(timeout_ms / 1000):
            return None
        self.arrived.clear()
        d = self.depth_frame
        if not d:
            return None
        return self.line_up(d), d.get_system_timestamp() / 1000.0

    def close(self):
        self.pipe.stop()
