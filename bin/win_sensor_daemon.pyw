#!/usr/bin/env python3
"""
Starlight Gemini Pet v6.0.0 — Headless Windows Media & Scene Sensor Daemon.
Auto-spawned on demand by bin/music-service.mjs ONLY when floating-pet.pyw is NOT running
(e.g., DSH-only users or Antigravity users with floating overlay hidden).
Automatically exits when floating-pet.pyw starts OR after 180s with no client heartbeat.
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from win_media_core import MediaSensorService  # noqa: E402

DATA_DIR = os.environ.get("GEMINI_PET_DATA_DIR") or os.path.join(
    os.path.expanduser("~"), ".gemini", "config", "starlight-gemini-pet-data"
)
STATE_FILE = os.path.join(DATA_DIR, "pet_state.json")
HEARTBEAT_FILE = os.path.join(DATA_DIR, "sensor_heartbeat.json")
FLOATING_RUNTIME_FILE = os.path.join(DATA_DIR, "floating_pet_runtime.json")
PID_FILE = os.path.join(DATA_DIR, "sensor_daemon.pid")
IDLE_EXIT_SEC = 180


def _pid_alive(pid: int) -> bool:
    if not pid or pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except Exception:
        return False


def _floating_pet_alive() -> bool:
    try:
        if os.path.exists(FLOATING_RUNTIME_FILE):
            data = json.load(open(FLOATING_RUNTIME_FILE, "r", encoding="utf-8"))
            pid = int(data.get("pid") or 0)
            if pid and _pid_alive(pid):
                return True
    except Exception:
        pass
    return False


def _read_prefs() -> dict:
    try:
        if os.path.exists(STATE_FILE):
            st = json.load(open(STATE_FILE, "r", encoding="utf-8"))
            p = st.get("preferences")
            if isinstance(p, dict):
                return p
    except Exception:
        pass
    return {"sceneAwareness": True, "musicSync": True}


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    # Single-instance guard
    try:
        if os.path.exists(PID_FILE):
            old_pid = int(open(PID_FILE, "r", encoding="utf-8").read().strip() or "0")
            if old_pid and old_pid != os.getpid() and _pid_alive(old_pid):
                return
    except Exception:
        pass
    with open(PID_FILE, "w", encoding="utf-8") as f:
        f.write(str(os.getpid()))

    svc = MediaSensorService(data_dir=DATA_DIR, read_prefs_cb=_read_prefs)
    svc.start()
    boot_t = time.time()
    try:
        while True:
            time.sleep(2.5)
            # Yield immediately if floating-pet.pyw started (avoid duplicate sensor!)
            if _floating_pet_alive():
                break
            # Auto-exit if nobody polled for 180s
            last_hb = boot_t
            try:
                if os.path.exists(HEARTBEAT_FILE):
                    hb = json.load(open(HEARTBEAT_FILE, "r", encoding="utf-8"))
                    last_hb = max(last_hb, float(hb.get("ts") or 0) / 1000.0)
            except Exception:
                pass
            if time.time() - last_hb > IDLE_EXIT_SEC:
                break
    finally:
        svc.stop()
        try:
            if os.path.exists(PID_FILE) and open(PID_FILE, "r", encoding="utf-8").read().strip() == str(os.getpid()):
                os.remove(PID_FILE)
        except Exception:
            pass


if __name__ == "__main__":
    main()
