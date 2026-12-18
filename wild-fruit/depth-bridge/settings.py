# settings.py: every setting for the depth helper, in one place. Distances are in metres.
#
# Wild Fruit's depth helper finds people with the Orbbec Astra 2's depth camera and tells the game (wild-fruit.html)
# where each one stands on the floor and how tall they are (see README.md here). It's built for a busy room:
# it doesn't need a photo of the empty room. It finds the floor by itself, and only looks for people inside
# the PLAY ZONE, a patch of floor in front of the screen.
# (Copied from JUMP's Heartbeat Games, tools/depth-bridge, 2.35.5; the zone and ports are changed for the city.)

# ---- The play zone: the patch of floor where players stand ----
ZONE_NEAR = 0.8          # its front edge, measured along the floor from below the camera
ZONE_FAR = 10.0          # its back edge. The Astra 2 is rated to 8 m; in JUMP's room it read most spots out to
                         # 9-10 m (some to 15 m, measured 2026-12-11), so people are followed from far away
ZONE_HALF_WIDTH = 5.0    # how far it reaches to each side of the camera's middle
PERSON_LOWEST = 0.25     # only parts of people at least this high above the floor count (feet and floor clutter don't)
PERSON_HIGHEST = 2.4     # ...and no higher than this

# ---- Leaving out things that never move (furniture, bins, a box someone left) ----
STILL_SECONDS = 20       # a spot whose depth hasn't changed for this long is "furniture", and left out. People always move a
                         # little, so they're never learned; and when someone stands in front of furniture, they're found again.
STILL_TOLERANCE = 0.02   # how much a spot's depth may wobble and still count as unchanged, per metre away (the camera's own
                         # jitter grows with distance: 0.02 = 4 cm at 2 m, 8 cm at 4 m)

# ---- Still things (tables, chairs) sent to games that show them (the fruit meadow makes them rocks) ----
THINGS_EVERY = 1.0       # seconds between looking for them (they don't move, so now and then is plenty)
MIN_THING_PIXELS = 60    # pieces smaller than this (in the 320 x 180 work picture) are left out
MAX_THINGS = 12

# ---- Telling people apart ----
EDGE_GROWS_FROM = 4.0    # beyond this distance (m), DEPTH_EDGE and STILL_TOLERANCE grow in step with the distance,
                         # as the camera's readings get rougher far away (so a far-off person isn't cut into crumbs,
                         # and far-off furniture is still learned)
DEPTH_EDGE = 0.18        # neighbouring points further apart in depth than this are different things (two people one
                         # behind the other are cut apart here, even where they overlap in the picture)
MIN_PERSON_HEIGHT = 0.8  # a blob counts as a person if its top is at least this high (a small child is about 1 m)
MIN_PERSON_AREA = 0.12   # ...and it covers at least this much (square metres, seen from the front)
MAX_PEOPLE = 10          # send at most this many shapes (the nearest): people, and tables not yet learned as furniture
                         # (it was 4: in a busy room, tables further back weren't sent at all)

# ---- Keeping track of who's who (by where they stand on the floor) ----
MATCH_DISTANCE = 0.6     # a person can move this far between pictures and still be "the same person"
KEEP_SECONDS = 1.0       # someone not seen for this long is forgotten (gives the tracker time through overlaps)
SMOOTHING = 0.5          # 0-1: how much each new floor position counts (lower = steadier, slower)

# ---- Finding the floor (automatic, refreshed now and then) ----
FLOOR_EVERY = 5.0        # seconds between floor checks (the camera might get bumped)
FLOOR_TOLERANCE = 0.04   # points within this of the floor's plane count as floor

# ---- The camera and what's sent to the games ----
COLOUR_WIDTH, COLOUR_HEIGHT = 1280, 720   # the colour picture (a mode the Astra 2 offers at 30 fps)
WORK_SCALE = 4           # the depth is worked on at a quarter of that size (320 x 180): plenty for finding people
DEPTH_WIDTH = 800        # the depth picture's size: 800 x 600 reaches the computer quickest (the 1600 x 1200 one, packed
DEPTH_HEIGHT = 600       #   small to travel, waited ~60 ms to be unpacked; measured 2026-12-10)
DEPTH_STEP = 2           # use every 2nd depth pixel across and down (plenty for finding people; quicker)

PORT = 8792              # the game connects to ws://localhost:8792 (only this computer can). (The Heartbeat Games'
                         # helper uses 8790/8791, so both can be set up on one computer; only one can use the camera at a time.)
GAMES_PORT = 8793        # the helper also serves the Heartbeat Games folder at http://localhost:8793 (this computer only)
CAMERA_RETRY = 3.0       # seconds between tries when the camera isn't plugged in (or comes unplugged)
