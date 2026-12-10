# settings.py: every setting for the depth helper, in one place. Distances are in metres.
#
# The depth helper finds people with the Orbbec Astra 2's depth camera and passes them, with the colour
# picture, to the games' camera mode (see README.md here). It's built for a busy room: it doesn't need a
# photo of the empty room. It finds the floor by itself, and only looks for people inside the PLAY ZONE,
# a patch of floor in front of the screen (mark it with tape so players know where to stand).

# ---- The play zone: the patch of floor where players stand ----
ZONE_NEAR = 1.2          # its front edge, measured along the floor from below the camera
ZONE_FAR = 4.0           # its back edge (people further back, e.g. waiting in line, are ignored)
ZONE_HALF_WIDTH = 1.8    # how far it reaches to each side of the camera's middle
PERSON_LOWEST = 0.25     # only parts of people at least this high above the floor count (feet and floor clutter don't)
PERSON_HIGHEST = 2.4     # ...and no higher than this

# ---- Leaving out things that never move (furniture, bins, a box someone left) ----
STILL_SECONDS = 20       # a spot whose depth hasn't changed for this long is "furniture", and left out. People always move a
                         # little, so they're never learned; and when someone stands in front of furniture, they're found again.
STILL_TOLERANCE = 0.02   # how much a spot's depth may wobble and still count as unchanged, per metre away (the camera's own
                         # jitter grows with distance: 0.02 = 4 cm at 2 m, 8 cm at 4 m)

# ---- Telling people apart ----
DEPTH_EDGE = 0.18        # neighbouring points further apart in depth than this are different things (two people one
                         # behind the other are cut apart here, even where they overlap in the picture)
MIN_PERSON_HEIGHT = 0.8  # a blob counts as a person if its top is at least this high (a small child is about 1 m)
MIN_PERSON_AREA = 0.12   # ...and it covers at least this much (square metres, seen from the front)
MAX_PEOPLE = 4           # send at most this many people (the nearest), players and anyone else in the zone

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

PORT = 8790              # the games connect to ws://localhost:8790 (only this computer can)
GAMES_PORT = 8791        # the helper also serves the games themselves at http://localhost:8791 (this computer only), so the
                         # body tracker loads from the games folder: no internet needed
CAMERA_RETRY = 3.0       # seconds between tries when the camera isn't plugged in (or comes unplugged)
