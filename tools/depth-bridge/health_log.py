# health_log.py: a health log for when the games run all session. Once a minute, one line each from:
#   - the computer (through this helper): how hard the processor is working, and how fast it's running compared with its
#     normal speed (it drops below 100% when the computer slows itself down, e.g. when it gets hot), and free memory,
#   - this helper: how many depth pictures a second it handles,
#   - the games page and Wild Fruit (sent here as a POST to /health): how smoothly frames come, quality, memory, counts.
# All in health-log.txt in the HeartbeatGames folder, kept across restarts (trimmed to its newest half past 2 MB).
# If the games get jittery after hours, this file shows what changed. Used by tools/depth-bridge/depth_bridge.py and
# wild-fruit/depth-bridge/depth_bridge.py (both helpers serve the same folder, so they share the file).

import os, subprocess, threading, time

HEALTH_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "health-log.txt"))
MAX_BYTES = 2_000_000
EVERY_SECONDS = 60
stats = {}                                        # the helper's own numbers (it fills these in as it runs)
_lock = threading.Lock()


def write(source, text):
    line = f"{time.strftime('%Y-%m-%d %H:%M:%S')}  {source:<10} {text.strip()[:600]}\n"
    with _lock:
        try:
            if os.path.exists(HEALTH_PATH) and os.path.getsize(HEALTH_PATH) > MAX_BYTES:
                with open(HEALTH_PATH, "r", encoding="utf-8", errors="replace") as f:
                    keep = f.readlines()
                with open(HEALTH_PATH, "w", encoding="utf-8") as f:
                    f.writelines(keep[len(keep) // 2:])
            with open(HEALTH_PATH, "a", encoding="utf-8") as f:
                f.write(line)
        except OSError:
            pass


# Windows' own measurements (typeperf): processor busy %, its speed compared with normal (%), free memory (MB).
def machine():
    counters = [r"\Processor(_Total)\% Processor Time", r"\Processor Information(_Total)\% Processor Performance",
                r"\Memory\Available MBytes"]
    try:
        out = subprocess.run(["typeperf", *counters, "-sc", "1"], capture_output=True, text=True, timeout=10,
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout
        row = [line for line in out.splitlines() if line.startswith('"') and "/" in line[:12]][-1]
        busy, speed, free = [float(v.strip('"')) for v in row.split(",")[1:4]]
        return f"processor busy {busy:.0f}%, running at {speed:.0f}% of its normal speed, free memory {free:.0f} MB"
    except Exception as error:
        return f"(couldn't read the computer's numbers: {error})"


def start(source):
    def loop():
        write(source, "started")
        while True:
            time.sleep(EVERY_SECONDS)
            mine = ", ".join(f"{k} {v}" for k, v in stats.items())
            write(source, f"{machine()}; {mine}")
    threading.Thread(target=loop, daemon=True).start()
