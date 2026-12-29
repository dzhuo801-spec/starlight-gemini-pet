#!/usr/bin/env python3
"""
Starlight Gemini Pet v6.0.0 — Zero-Dependency Windows Media, Beat & Local Scene Core.

Capabilities (stock Python 3.12 + Windows built-in DLLs only):
1. CoreAudio WASAPI real-time audio peak & beat onset detection (IAudioMeterInformation)
2. Windows SMTC (GlobalSystemMediaTransportControls) now-playing track info
3. Windows Media Keys (VK_MEDIA_PREV_TRACK / VK_MEDIA_PLAY_PAUSE / VK_MEDIA_NEXT_TRACK)
4. Privacy-safe foreground scene classification (coarse enum ONLY; raw window title discarded in memory)
5. AFK idle duration via Win32 GetLastInputInfo
6. Native Windows local audio player (winmm.dll MCI for mp3/wav + hidden PowerShell WPF MediaPlayer for m4a/flac/wma)
7. Atomic live_context.json publisher shared with Antigravity & DeepSeek Harness
"""
import ctypes
import ctypes.wintypes as wt
import hashlib
import json
import math
import os
import random
import re
import struct
import subprocess
import sys
import threading
import time
import wave

IS_WIN = sys.platform == "win32"
CREATE_NO_WINDOW = 0x08000000 if IS_WIN else 0


def is_pid_alive_safe(pid: int) -> bool:
    """Safe cross-platform PID liveness probe (NEVER calls os.kill(pid, 0) on Windows!)."""
    try:
        pid = int(pid or 0)
    except Exception:
        return False
    if pid <= 0:
        return False
    if IS_WIN:
        try:
            kernel32 = ctypes.windll.kernel32
            PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
            STILL_ACTIVE = 259
            h = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
            if not h:
                return False
            try:
                code = wt.DWORD(0)
                if kernel32.GetExitCodeProcess(h, ctypes.byref(code)):
                    return code.value == STILL_ACTIVE
                return False
            finally:
                kernel32.CloseHandle(h)
        except Exception:
            return False
    try:
        os.kill(pid, 0)
        return True
    except Exception:
        return False

SCENE_ENUM = ("coding", "music", "video", "gaming", "reading", "other")

MUSIC_DANCE_ROUTINES = [
    {"id": "head_nod", "name": "🎧 踩点轻点头", "pose": "music", "tier": "groove", "fx": ["♪", "♫"]},
    {"id": "sway_groove", "name": "🎶 微醺左右摇摆", "pose": "music_chill", "tier": "calm", "fx": ["♫", "✨"]},
    {"id": "side_step", "name": "💃 节拍左右滑步", "pose": "music", "tier": "groove", "fx": ["♪", "✦", "★"]},
    {"id": "hop_bounce", "name": "⚡ 蹦迪欢快双连跳", "pose": "music_glow", "tier": "hype", "fx": ["★", "♪", "✨"]},
    {"id": "glow_cheer", "name": "🪄 双色荧光棒打 Call", "pose": "music_glow", "tier": "hype", "fx": ["✦", "♡", "♫"]},
    {"id": "idol_spin", "name": "🌟 偶像星光转圈", "pose": "music_sing", "tier": "hype", "fx": ["✨", "⭐", "♪"]},
    {"id": "chorus_sing", "name": "🎤 副歌陶醉开麦", "pose": "music_sing", "tier": "groove", "fx": ["♪", "♫", "♡"]},
    {"id": "chill_float", "name": "☁️ 治愈漂浮轻晃", "pose": "music_chill", "tier": "calm", "fx": ["♬", "✨", "✧"]},
]


def pick_next_music_dance(current_id: str = "", energy: float = 0.3, is_ambient: bool = False) -> dict:
    """Energy-aware music dance routine picker that never repeats the same move twice in a row."""
    calm_ids = {"chill_float", "sway_groove", "head_nod", "chorus_sing"}
    hype_ids = {"glow_cheer", "hop_bounce", "idol_spin", "chorus_sing", "side_step"}
    if is_ambient or float(energy or 0.0) < 0.16:
        pool = [r for r in MUSIC_DANCE_ROUTINES if r["id"] in calm_ids]
    elif float(energy or 0.0) >= 0.45:
        pool = [r for r in MUSIC_DANCE_ROUTINES if r["id"] in hype_ids]
    else:
        pool = list(MUSIC_DANCE_ROUTINES)
    filtered = [r for r in pool if r["id"] != current_id]
    if not filtered:
        filtered = [r for r in MUSIC_DANCE_ROUTINES if r["id"] != current_id]
    return random.choice(filtered) if filtered else MUSIC_DANCE_ROUTINES[0]


def advance_music_phase(phase: float, smooth_bpm: float, target_bpm: float, dt: float):
    """Monotonically integrate beat phase with low-pass BPM smoothing so BPM changes NEVER cause phase-jump shaking."""
    dt_c = max(0.0, min(0.05, float(dt or 0.0)))
    tgt = max(72.0, min(168.0, float(target_bpm or 108.0)))
    cur = max(72.0, min(168.0, float(smooth_bpm or tgt)))
    alpha = min(1.0, dt_c * 1.6)
    next_bpm = cur + (tgt - cur) * alpha
    next_phase = float(phase or 0.0) + dt_c * (next_bpm / 60.0) * math.pi * 2.0
    if next_phase > 1e6:
        next_phase %= (math.pi * 8.0)
    return next_phase, next_bpm


ANCHOR_DEFAULTS = {
    "brOffsetX": 12.0,
    "brOffsetY": 10.0,
    "composerOffsetX": 60.0,
    "composerOffsetY": 128.0,
}
BR_OFFSET_X_RANGE = (-40.0, 220.0)
BR_OFFSET_Y_RANGE = (-20.0, 220.0)
COMP_OFFSET_X_RANGE = (-280.0, 280.0)
COMP_OFFSET_Y_RANGE = (60.0, 260.0)


def _valid_offset(val, lo: float, hi: float, default: float) -> float:
    try:
        v = float(val)
    except Exception:
        return default
    if not math.isfinite(v) or v < lo or v > hi:
        return default
    return v


def compute_anchor_position(
    anchor: str,
    ag_rect,
    dpi_scale: float,
    win_w: int,
    win_h: int,
    sprite_size: int,
    sprite_bottom_y: int,
    fl: dict,
    virtual_bounds,
):
    """Compute exact physical (nx, ny) for corner_br / composer_top / free, sanitizing corrupted offsets."""
    fl = fl if isinstance(fl, dict) else {}
    vx, vy, vw, vh = virtual_bounds
    sc = max(0.75, min(3.0, float(dpi_scale or 1.0)))

    if anchor == "corner_br":
        ox = _valid_offset(fl.get("brOffsetX"), BR_OFFSET_X_RANGE[0], BR_OFFSET_X_RANGE[1], ANCHOR_DEFAULTS["brOffsetX"])
        oy = _valid_offset(fl.get("brOffsetY"), BR_OFFSET_Y_RANGE[0], BR_OFFSET_Y_RANGE[1], ANCHOR_DEFAULTS["brOffsetY"])
        if ag_rect is not None:
            al, at, ar, ab = ag_rect
            pad_r = (win_w - sprite_size) / 2.0
            nx = int(round(ar - sprite_size - pad_r - ox * sc))
            ny = int(round(ab - sprite_bottom_y - oy * sc))
        else:
            nx = int(vx + vw - win_w - 24)
            ny = int(vy + vh - win_h - 56)
    elif anchor == "composer_top":
        ox = _valid_offset(fl.get("composerOffsetX"), COMP_OFFSET_X_RANGE[0], COMP_OFFSET_X_RANGE[1], ANCHOR_DEFAULTS["composerOffsetX"])
        oy = _valid_offset(fl.get("composerOffsetY"), COMP_OFFSET_Y_RANGE[0], COMP_OFFSET_Y_RANGE[1], ANCHOR_DEFAULTS["composerOffsetY"])
        if ag_rect is not None:
            al, at, ar, ab = ag_rect
            center_x = (al + ar) / 2.0
            nx = int(round(center_x + ox * sc - win_w / 2.0))
            ny = int(round(ab - oy * sc - sprite_bottom_y))
        else:
            nx = int(vx + vw / 2 - win_w / 2)
            ny = int(vy + vh - win_h - 180)
    else:
        fx = fl.get("freeX")
        fy = fl.get("freeY")
        if fx is None or fy is None:
            nx = int(vx + vw - win_w - 28)
            ny = int(vy + vh - win_h - 56)
        else:
            nx, ny = int(fx), int(fy)

    nx = max(int(vx), min(int(vx + vw - win_w), nx))
    ny = max(int(vy), min(int(vy + vh - win_h), ny))
    return nx, ny


def classify_drag_result(
    anchor: str,
    ag_rect,
    dpi_scale: float,
    win_w: int,
    win_h: int,
    sprite_size: int,
    sprite_bottom_y: int,
    win_x: int,
    win_y: int,
) -> dict:
    """Persist small local drag tweaks on corner_br/composer_top, or promote far drags to 'free' without corrupting presets!"""
    sc = max(0.75, min(3.0, float(dpi_scale or 1.0)))
    if anchor == "corner_br" and ag_rect is not None:
        al, at, ar, ab = ag_rect
        pad_r = (win_w - sprite_size) / 2.0
        ox = round((ar - sprite_size - pad_r - win_x) / sc, 2)
        oy = round((ab - sprite_bottom_y - win_y) / sc, 2)
        if BR_OFFSET_X_RANGE[0] <= ox <= BR_OFFSET_X_RANGE[1] and BR_OFFSET_Y_RANGE[0] <= oy <= BR_OFFSET_Y_RANGE[1]:
            return {"anchor": "corner_br", "brOffsetX": ox, "brOffsetY": oy}
        return {"anchor": "free", "freeX": int(win_x), "freeY": int(win_y)}
    if anchor == "composer_top" and ag_rect is not None:
        al, at, ar, ab = ag_rect
        center_x = (al + ar) / 2.0
        ox = round((win_x + win_w / 2.0 - center_x) / sc, 2)
        oy = round((ab - sprite_bottom_y - win_y) / sc, 2)
        if COMP_OFFSET_X_RANGE[0] <= ox <= COMP_OFFSET_X_RANGE[1] and COMP_OFFSET_Y_RANGE[0] <= oy <= COMP_OFFSET_Y_RANGE[1]:
            return {"anchor": "composer_top", "composerOffsetX": ox, "composerOffsetY": oy}
        return {"anchor": "free", "freeX": int(win_x), "freeY": int(win_y)}
    return {"anchor": "free", "freeX": int(win_x), "freeY": int(win_y)}


AUDIO_EXTS = {".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg", ".opus"}


def scan_local_music_tracks(folders, max_tracks: int = 120) -> list:
    """Scan authorized local music folders into deterministic track entries for the floating pet switcher."""
    if not folders:
        default_dir = os.path.join(os.path.expanduser("~"), "Music")
        folders = [default_dir] if os.path.isdir(default_dir) else []
    tracks = []
    seen = set()
    for raw in folders:
        if not isinstance(raw, str) or not raw.strip():
            continue
        root = os.path.realpath(os.path.abspath(raw.strip()))
        if not os.path.isdir(root):
            continue
        base_depth = root.rstrip(os.sep).count(os.sep)
        for cur, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if not d.startswith(".")]
            if cur.rstrip(os.sep).count(os.sep) - base_depth >= 4:
                dirs[:] = []
            for fn in files:
                if len(tracks) >= max_tracks:
                    break
                if fn.startswith("."):
                    continue
                ext = os.path.splitext(fn)[1].lower()
                if ext not in AUDIO_EXTS:
                    continue
                full = os.path.realpath(os.path.join(cur, fn))
                low = full.lower()
                if low in seen:
                    continue
                seen.add(low)
                tid = hashlib.sha256(low.encode("utf-8")).hexdigest()[:16]
                tracks.append({
                    "id": tid,
                    "name": os.path.splitext(fn)[0],
                    "fileName": fn,
                    "filePath": full,
                    "folder": root,
                })
            if len(tracks) >= max_tracks:
                break
    tracks.sort(key=lambda x: x["name"].lower())
    return tracks


def ensure_ambient_wav(data_dir: str, preset: str) -> str:
    """Synthesize and cache a seamless relaxing ambient WAV loop using stock Python (zero dependencies)."""
    preset = str(preset or "starlight_box")
    if preset not in ("starlight_box", "soft_rain", "warm_fire"):
        preset = "starlight_box"
    cache_dir = os.path.join(data_dir, "ambient_cache")
    os.makedirs(cache_dir, exist_ok=True)
    wav_path = os.path.join(cache_dir, f"{preset}_v1.wav")
    if os.path.isfile(wav_path) and os.path.getsize(wav_path) > 10000:
        return wav_path

    sr = 22050
    dur = 8.0
    n_samples = int(sr * dur)
    samples = [0.0] * n_samples
    rng = random.Random(42 if preset == "soft_rain" else 99)

    if preset == "starlight_box":
        notes = [523.25, 659.25, 783.99, 1046.50, 987.77, 783.99, 659.25, 587.33,
                 523.25, 659.25, 880.00, 783.99, 659.25, 587.33, 523.25, 659.25]
        step = dur / len(notes)
        for idx, freq in enumerate(notes):
            start_i = int(idx * step * sr)
            note_len = int(min(1.6, step * 2.4) * sr)
            for k in range(note_len):
                pos = (start_i + k) % n_samples
                t = k / sr
                env = min(1.0, t / 0.012) * math.exp(-t * 3.1)
                val = (
                    0.55 * math.sin(2.0 * math.pi * freq * t)
                    + 0.22 * math.sin(2.0 * math.pi * freq * 2.0 * t) * math.exp(-t * 2.0)
                    + 0.08 * math.sin(2.0 * math.pi * freq * 0.5 * t)
                )
                samples[pos] += val * env * 0.26
    elif preset == "soft_rain":
        # Gentle filtered pink-ish rain patter with soft amplitude swell
        b0 = b1 = b2 = 0.0
        for i in range(n_samples):
            w = rng.uniform(-1.0, 1.0)
            b0 = 0.996 * b0 + w * 0.055
            b1 = 0.960 * b1 + w * 0.095
            b2 = 0.800 * b2 + w * 0.110
            swell = 0.82 + 0.18 * math.sin(2.0 * math.pi * i / n_samples)
            samples[i] = (b0 + b1 * 0.65 + b2 * 0.35) * swell * 0.42
    else:
        # Warm fireplace rumble + gentle crackles
        lp = 0.0
        for i in range(n_samples):
            w = rng.uniform(-1.0, 1.0)
            lp = 0.985 * lp + w * 0.09
            crackle = rng.uniform(-0.35, 0.35) if rng.random() < 0.0012 else 0.0
            hum = 0.06 * math.sin(2.0 * math.pi * 62.0 * i / sr)
            samples[i] = (lp * 1.45 + hum + crackle) * 0.45

    # Crossfade loop seam gently over 0.12s
    fade_n = int(0.12 * sr)
    for i in range(fade_n):
        a = i / fade_n
        samples[i] = samples[i] * a + samples[n_samples - fade_n + i] * (1.0 - a)

    tmp_path = wav_path + ".tmp"
    with wave.open(tmp_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for s in samples:
            v = max(-32000, min(32000, int(s * 32767.0)))
            frames.extend(struct.pack("<h", v))
        wf.writeframes(bytes(frames))
    os.replace(tmp_path, wav_path)
    return wav_path

CODING_PROCS = {
    "antigravity.exe", "dsh.exe", "deepseek-harness.exe", "code.exe", "code - insiders.exe",
    "cursor.exe", "windsurf.exe", "idea64.exe", "pycharm64.exe", "webstorm64.exe",
    "goland64.exe", "clion64.exe", "rider64.exe", "devenv.exe", "windowsterminal.exe",
    "wt.exe", "powershell.exe", "pwsh.exe", "cmd.exe", "sublime_text.exe", "zed.exe",
    "nvim.exe", "nvim-qt.exe", "trae.exe",
}
MUSIC_PROCS = {
    "cloudmusic.exe", "qqmusic.exe", "kugou.exe", "kwmusic.exe", "spotify.exe",
    "applemusic.exe", "foobar2000.exe", "musicbee.exe", "aimp.exe", "lx-music-desktop.exe",
    "yesplaymusic.exe", "cider.exe", "neteasecloudmusic.exe",
}
VIDEO_PROCS = {
    "potplayermini64.exe", "potplayermini.exe", "vlc.exe", "mpv.exe", "bilibili.exe",
    "douyin.exe", "iqiyi.exe", "qqlive.exe", "youku.exe", "mpc-hc64.exe", "iina.exe",
}
GAMING_PROCS = {
    "steam.exe", "steamwebhelper.exe", "epicgameslauncher.exe", "javaw.exe",
    "minecraft.windows.exe", "yuanshen.exe", "genshinimpact.exe", "starrail.exe",
    "zenlesszonezero.exe", "league of legends.exe", "valorant-win64-shipping.exe",
    "cs2.exe", "dota2.exe", "eldenring.exe", "wuthering waves.exe", "terraria.exe",
}
READING_PROCS = {
    "obsidian.exe", "notion.exe", "acrobat.exe", "acrord32.exe", "foxitpdfreader.exe",
    "sumatrapdf.exe", "winword.exe", "typora.exe", "logseq.exe", "onenote.exe",
}
BROWSER_PROCS = {
    "chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "opera.exe", "vivaldi.exe", "arc.exe",
}

_BROWSER_VIDEO_RE = re.compile(
    r"bilibili|哔哩哔哩|youtube|爱奇艺|腾讯视频|优酷|抖音|twitch|netflix|番剧|直播", re.I
)
_BROWSER_MUSIC_RE = re.compile(
    r"网易云音乐|music\.163|qq音乐|y\.qq\.com|spotify|apple music|soundcloud|酷狗|酷我|汽水音乐", re.I
)
_BROWSER_CODING_RE = re.compile(
    r"github|gitlab|stackoverflow|localhost|127\.0\.0\.1|mdn web docs|docs\.|leetcode|kaggle", re.I
)


def classify_scene_from_process_and_title(proc_name: str, raw_title: str = "") -> str:
    """Map process executable name (and ephemeral browser title) to a coarse 6-value enum.
    Never returns or logs raw_title."""
    p = os.path.basename(str(proc_name or "")).strip().lower()
    if not p:
        return "other"
    if p in CODING_PROCS:
        return "coding"
    if p in MUSIC_PROCS:
        return "music"
    if p in VIDEO_PROCS:
        return "video"
    if p in GAMING_PROCS:
        return "gaming"
    if p in READING_PROCS:
        return "reading"
    if p in BROWSER_PROCS:
        t = str(raw_title or "")
        if _BROWSER_MUSIC_RE.search(t):
            return "music"
        if _BROWSER_VIDEO_RE.search(t):
            return "video"
        if _BROWSER_CODING_RE.search(t):
            return "coding"
        return "reading"
    return "other"


def get_foreground_scene(enabled: bool = True) -> str:
    """Read foreground window class strictly in-memory; discard raw title immediately."""
    if not enabled or not IS_WIN:
        return "other"
    try:
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return "other"
        pid = wt.DWORD(0)
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if not pid.value:
            return "other"
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        hproc = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid.value)
        proc_name = ""
        if hproc:
            try:
                buf = ctypes.create_unicode_buffer(512)
                sz = wt.DWORD(512)
                if kernel32.QueryFullProcessImageNameW(hproc, 0, buf, ctypes.byref(sz)):
                    proc_name = os.path.basename(buf.value).lower()
            finally:
                kernel32.CloseHandle(hproc)
        if not proc_name:
            return "other"
        # Read title ONLY for browser processes and discard immediately after enum classification
        if proc_name in BROWSER_PROCS:
            tbuf = ctypes.create_unicode_buffer(256)
            user32.GetWindowTextW(hwnd, tbuf, 256)
            cat = classify_scene_from_process_and_title(proc_name, tbuf.value)
            del tbuf
            return cat
        return classify_scene_from_process_and_title(proc_name, "")
    except Exception:
        return "other"


class _LASTINPUTINFO(ctypes.Structure):
    _fields_ = [("cbSize", wt.UINT), ("dwTime", wt.DWORD)]


def get_afk_seconds() -> int:
    if not IS_WIN:
        return 0
    try:
        lii = _LASTINPUTINFO()
        lii.cbSize = ctypes.sizeof(_LASTINPUTINFO)
        if ctypes.windll.user32.GetLastInputInfo(ctypes.byref(lii)):
            tick = ctypes.windll.kernel32.GetTickCount()
            diff_ms = (tick - lii.dwTime) & 0xFFFFFFFF
            return max(0, int(diff_ms // 1000))
    except Exception:
        pass
    return 0


def send_media_key(action: str) -> bool:
    if not IS_WIN:
        return False
    vk_map = {
        "next": 0xB0,      # VK_MEDIA_NEXT_TRACK
        "prev": 0xB1,      # VK_MEDIA_PREV_TRACK
        "stop": 0xB2,      # VK_MEDIA_STOP
        "playpause": 0xB3, # VK_MEDIA_PLAY_PAUSE
    }
    vk = vk_map.get(str(action or "").lower())
    if not vk:
        return False
    try:
        user32 = ctypes.windll.user32
        KEYEVENTF_EXTENDEDKEY = 0x0001
        KEYEVENTF_KEYUP = 0x0002
        user32.keybd_event(vk, 0, KEYEVENTF_EXTENDEDKEY, 0)
        user32.keybd_event(vk, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0)
        return True
    except Exception:
        return False


_SMTC_PS_SCRIPT = (
    "$ErrorActionPreference='SilentlyContinue';"
    "[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]|Out-Null;"
    "Add-Type -AssemblyName System.Runtime.WindowsRuntime;"
    "$asTaskGeneric=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0];"
    "function Await($op,$t){$m=$asTaskGeneric.MakeGenericMethod($t);$tk=$m.Invoke($null,@($op));$tk.Wait(1400)|Out-Null;if($tk.IsCompleted){return $tk.Result}return $null}"
    "$mgr=Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]);"
    "if(-not $mgr){'{}';exit 0}"
    "$sess=$mgr.GetCurrentSession();"
    "if(-not $sess){'{}';exit 0}"
    "$pb=$sess.GetPlaybackInfo();"
    "$st='stopped';"
    "if($pb){$ps=[string]$pb.PlaybackStatus;if($ps -eq 'Playing'){$st='playing'}elseif($ps -eq 'Paused'){$st='paused'}}"
    "$props=Await ($sess.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]);"
    "$out=@{title='';artist='';status=$st;sourceApp=[string]$sess.SourceAppUserModelId};"
    "if($props){$out.title=[string]$props.Title;$out.artist=[string]$props.Artist}"
    "$out|ConvertTo-Json -Compress"
)


def query_smtc(timeout_sec: float = 2.0) -> dict:
    empty = {"title": "", "artist": "", "status": "stopped", "sourceApp": ""}
    if not IS_WIN:
        return empty
    try:
        r = subprocess.run(
            ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", _SMTC_PS_SCRIPT],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=timeout_sec,
            creationflags=CREATE_NO_WINDOW,
        )
        raw = (r.stdout or "").strip()
        if not raw or not raw.startswith("{"):
            return empty
        data = json.loads(raw)
        st = str(data.get("status") or "stopped").lower()
        if st not in ("playing", "paused", "stopped"):
            st = "stopped"
        return {
            "title": str(data.get("title") or "").strip()[:120],
            "artist": str(data.get("artist") or "").strip()[:80],
            "status": st,
            "sourceApp": str(data.get("sourceApp") or "").strip()[:60],
        }
    except Exception:
        return empty


class _GUID(ctypes.Structure):
    _fields_ = [
        ("Data1", ctypes.c_ulong),
        ("Data2", ctypes.c_ushort),
        ("Data3", ctypes.c_ushort),
        ("Data4", ctypes.c_ubyte * 8),
    ]

    @classmethod
    def from_str(cls, s: str):
        s = s.strip("{}")
        p = s.split("-")
        d4 = bytes.fromhex(p[3] + p[4])
        return cls(int(p[0], 16), int(p[1], 16), int(p[2], 16), (ctypes.c_ubyte * 8)(*d4))


class CoreAudioBeatDetector:
    """Zero-dependency Windows CoreAudio IAudioMeterInformation peak & beat onset detector."""

    def __init__(self, use_com: bool = True):
        self._use_com = use_com and IS_WIN
        self._com_ready = False
        self._meter_ptr = None
        self._get_peak_fn = None
        self._last_init_try = 0.0

        self.avg_peak = 0.0
        self.beat_pulse = 0.0
        self.last_beat_t = 0.0
        self.beat_intervals = []
        self.bpm_est = 108
        self.active_since = 0.0
        self.silent_since = time.monotonic()
        self.audio_active = False

    def _ensure_meter(self):
        if not self._use_com:
            return False
        if self._get_peak_fn is not None:
            return True
        now = time.monotonic()
        if now - self._last_init_try < 3.0:
            return False
        self._last_init_try = now
        try:
            ole32 = ctypes.windll.ole32
            if not self._com_ready:
                ole32.CoInitializeEx(None, 2)  # COINIT_APARTMENTTHREADED
                self._com_ready = True
            clsid_enum = _GUID.from_str("{BCDE0395-E52F-467C-8E3D-C4579291692E}")
            iid_enum = _GUID.from_str("{A95664D2-9614-4F35-A746-DE8DB63617E6}")
            iid_meter = _GUID.from_str("{C02216F6-8C67-4B5B-9D00-D008E73E0064}")

            enum_ptr = ctypes.c_void_p()
            hr1 = ole32.CoCreateInstance(
                ctypes.byref(clsid_enum), None, 23, ctypes.byref(iid_enum), ctypes.byref(enum_ptr)
            )
            if hr1 != 0 or not enum_ptr.value:
                return False
            vt = ctypes.cast(enum_ptr, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
            get_default = ctypes.WINFUNCTYPE(
                ctypes.c_long, ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.POINTER(ctypes.c_void_p)
            )(vt[4])
            dev_ptr = ctypes.c_void_p()
            hr2 = get_default(enum_ptr, 0, 0, ctypes.byref(dev_ptr))
            if hr2 != 0 or not dev_ptr.value:
                return False
            dvt = ctypes.cast(dev_ptr, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
            activate = ctypes.WINFUNCTYPE(
                ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(_GUID), ctypes.c_ulong, ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p)
            )(dvt[3])
            meter_ptr = ctypes.c_void_p()
            hr3 = activate(dev_ptr, ctypes.byref(iid_meter), 23, None, ctypes.byref(meter_ptr))
            if hr3 != 0 or not meter_ptr.value:
                return False
            mvt = ctypes.cast(meter_ptr, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
            get_peak = ctypes.WINFUNCTYPE(
                ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(ctypes.c_float)
            )(mvt[3])
            self._meter_ptr = meter_ptr
            self._get_peak_fn = get_peak
            return True
        except Exception:
            self._meter_ptr = None
            self._get_peak_fn = None
            return False

    def read_raw_peak(self) -> float:
        if not self._ensure_meter():
            return 0.0
        try:
            val = ctypes.c_float(0.0)
            hr = self._get_peak_fn(self._meter_ptr, ctypes.byref(val))
            if hr != 0:
                self._get_peak_fn = None
                self._meter_ptr = None
                return 0.0
            return max(0.0, min(1.0, float(val.value)))
        except Exception:
            self._get_peak_fn = None
            self._meter_ptr = None
            return 0.0

    def process_peak(self, peak: float, now: float = None) -> dict:
        if now is None:
            now = time.monotonic()
        peak = max(0.0, min(1.0, float(peak)))

        # Decay existing beat pulse smoothly
        self.beat_pulse = max(0.0, self.beat_pulse * 0.72)

        if peak > 0.015:
            if self.active_since == 0.0:
                self.active_since = now
            self.silent_since = 0.0
            if now - self.active_since >= 0.35 or peak > 0.08:
                self.audio_active = True
        else:
            if self.silent_since == 0.0:
                self.silent_since = now
            if now - self.silent_since >= 1.6:
                self.audio_active = False
                self.active_since = 0.0

        threshold = max(0.06, self.avg_peak * 1.38)
        if peak > threshold and (now - self.last_beat_t) >= 0.22:
            strength = min(1.0, max(0.45, (peak - self.avg_peak) * 2.8 + peak * 0.7))
            self.beat_pulse = strength
            if self.last_beat_t > 0.0:
                dt = now - self.last_beat_t
                if 0.25 <= dt <= 1.5:
                    self.beat_intervals.append(dt)
                    if len(self.beat_intervals) > 10:
                        self.beat_intervals.pop(0)
                    avg_dt = sum(self.beat_intervals) / len(self.beat_intervals)
                    self.bpm_est = int(max(65, min(185, round(60.0 / avg_dt))))
            self.last_beat_t = now

        self.avg_peak = self.avg_peak * 0.88 + peak * 0.12
        return {
            "peak": round(peak, 4),
            "avgPeak": round(self.avg_peak, 4),
            "beatPulse": round(self.beat_pulse, 4),
            "beatBpmEst": int(self.bpm_est),
            "audioActive": bool(self.audio_active),
        }

    def sample(self) -> dict:
        return self.process_peak(self.read_raw_peak())


_WPF_PLAYER_SCRIPT = r"""
Add-Type -AssemblyName PresentationCore
$player = New-Object System.Windows.Media.MediaPlayer
$player.Volume = 0.7
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if (-not $line) { continue }
  try {
    $cmd = $line | ConvertFrom-Json
    switch ($cmd.op) {
      "play" {
        $player.Stop()
        $player.Open([Uri]::new($cmd.path))
        if ($null -ne $cmd.volume) { $player.Volume = [double]$cmd.volume }
        $player.Play()
        Write-Output '{"ok":true,"state":"playing"}'
      }
      "pause" { $player.Pause(); Write-Output '{"ok":true,"state":"paused"}' }
      "resume" { $player.Play(); Write-Output '{"ok":true,"state":"playing"}' }
      "stop" { $player.Stop(); Write-Output '{"ok":true,"state":"stopped"}' }
      "volume" { $player.Volume = [Math]::Max(0.0, [Math]::Min(1.0, [double]$cmd.volume)); Write-Output '{"ok":true}' }
      "status" {
        $pos = 0; $dur = 0; $ended = $false
        try { $pos = $player.Position.TotalSeconds } catch {}
        try { if ($player.NaturalDuration.HasTimeSpan) { $dur = $player.NaturalDuration.TimeSpan.TotalSeconds; if ($dur -gt 0.5 -and $pos -ge ($dur - 0.35)) { $ended = $true } } } catch {}
        @{ ok=$true; pos=[Math]::Round($pos,2); dur=[Math]::Round($dur,2); ended=$ended } | ConvertTo-Json -Compress
      }
      "quit" { $player.Stop(); break }
    }
  } catch {
    Write-Output '{"ok":false}'
  }
}
"""


class NativeAudioPlayer:
    """Native Windows local music player supporting mp3/wav/m4a/flac/wma via WPF MediaPlayer + winmm fallback."""

    def __init__(self):
        self._lock = threading.Lock()
        self._proc = None
        self._mci_alias = "sgp_jukebox"
        self._engine = "none"
        self.playing = False
        self.paused = False
        self.track_id = ""
        self.track_name = ""
        self.track_path = ""
        self.volume = 0.7
        self.queue = []
        self.queue_index = -1
        self.play_mode = "list"  # list | loop | shuffle

    def _ensure_wpf(self):
        if not IS_WIN:
            return False
        if self._proc and self._proc.poll() is None:
            return True
        try:
            self._proc = subprocess.Popen(
                ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-STA", "-Command", _WPF_PLAYER_SCRIPT],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                text=True,
                encoding="utf-8",
                bufsize=1,
                creationflags=CREATE_NO_WINDOW,
            )
            return True
        except Exception:
            self._proc = None
            return False

    def _wpf_send(self, obj: dict):
        if not self._ensure_wpf():
            return None
        try:
            self._proc.stdin.write(json.dumps(obj, ensure_ascii=False) + "\n")
            self._proc.stdin.flush()
            line = self._proc.stdout.readline()
            return json.loads(line) if line else None
        except Exception:
            self._proc = None
            return None

    def _mci(self, cmd: str) -> bool:
        if not IS_WIN:
            return False
        try:
            res = ctypes.windll.winmm.mciSendStringW(cmd, None, 0, 0)
            return res == 0
        except Exception:
            return False

    def _play_file_locked(self, file_path: str, track_id: str, track_name: str):
        if not file_path or not os.path.isfile(file_path):
            return False
        ext = os.path.splitext(file_path)[1].lower()
        # Try WPF MediaPlayer first (supports mp3/wav/m4a/wma/flac cleanly + exact volume)
        resp = self._wpf_send({"op": "play", "path": os.path.abspath(file_path), "volume": self.volume})
        if resp and resp.get("ok"):
            self._engine = "wpf"
            self.playing = True
            self.paused = False
            self.track_id = track_id
            self.track_name = track_name
            self.track_path = file_path
            return True
        # Fallback winmm MCI for mp3/wav
        if ext in (".mp3", ".wav"):
            self._mci(f"close {self._mci_alias}")
            safe = os.path.abspath(file_path).replace('"', "")
            if self._mci(f'open "{safe}" alias {self._mci_alias}'):
                vol_int = int(max(0, min(1000, round(self.volume * 1000))))
                self._mci(f"setaudio {self._mci_alias} volume to {vol_int}")
                if self._mci(f"play {self._mci_alias}"):
                    self._engine = "mci"
                    self.playing = True
                    self.paused = False
                    self.track_id = track_id
                    self.track_name = track_name
                    self.track_path = file_path
                    return True
        return False

    def handle_command(self, cmd: dict) -> dict:
        if not isinstance(cmd, dict):
            return self.get_state()
        op = str(cmd.get("op") or cmd.get("action") or "").lower()
        with self._lock:
            if op == "media_key":
                send_media_key(str(cmd.get("key") or "playpause"))
            elif op == "play":
                if isinstance(cmd.get("queue"), list):
                    self.queue = cmd["queue"]
                if "playMode" in cmd:
                    self.play_mode = str(cmd["playMode"])
                if "volume" in cmd:
                    try:
                        self.volume = max(0.0, min(1.0, float(cmd["volume"])))
                    except Exception:
                        pass
                fp = str(cmd.get("filePath") or "")
                tid = str(cmd.get("trackId") or "")
                tname = str(cmd.get("trackName") or os.path.splitext(os.path.basename(fp))[0])
                for idx, it in enumerate(self.queue):
                    if it.get("id") == tid:
                        self.queue_index = idx
                        break
                self._play_file_locked(fp, tid, tname)
            elif op == "toggle":
                if self.playing and not self.paused:
                    self._pause_locked()
                elif self.paused:
                    self._resume_locked()
                elif self.track_path:
                    self._play_file_locked(self.track_path, self.track_id, self.track_name)
            elif op == "pause":
                self._pause_locked()
            elif op == "resume":
                self._resume_locked()
            elif op == "stop":
                self._stop_locked()
            elif op == "volume":
                try:
                    self.volume = max(0.0, min(1.0, float(cmd.get("volume", 0.7))))
                except Exception:
                    pass
                if self._engine == "wpf":
                    self._wpf_send({"op": "volume", "volume": self.volume})
                elif self._engine == "mci":
                    vol_int = int(max(0, min(1000, round(self.volume * 1000))))
                    self._mci(f"setaudio {self._mci_alias} volume to {vol_int}")
            elif op in ("next", "prev"):
                self._advance_locked(1 if op == "next" else -1)
        return self.get_state()

    def _pause_locked(self):
        if self._engine == "wpf":
            self._wpf_send({"op": "pause"})
        elif self._engine == "mci":
            self._mci(f"pause {self._mci_alias}")
        self.paused = True
        self.playing = False

    def _resume_locked(self):
        if self._engine == "wpf":
            self._wpf_send({"op": "resume"})
        elif self._engine == "mci":
            self._mci(f"resume {self._mci_alias}")
        self.paused = False
        self.playing = True

    def _stop_locked(self):
        if self._engine == "wpf":
            self._wpf_send({"op": "stop"})
        elif self._engine == "mci":
            self._mci(f"stop {self._mci_alias}")
            self._mci(f"close {self._mci_alias}")
        self.playing = False
        self.paused = False

    def _advance_locked(self, delta: int):
        if not self.queue:
            return
        import random
        if self.play_mode == "loop" and self.queue_index >= 0:
            nxt = self.queue_index
        elif self.play_mode == "shuffle" and len(self.queue) > 1:
            nxt = random.randrange(len(self.queue))
        else:
            nxt = (self.queue_index + delta) % len(self.queue)
        item = self.queue[nxt]
        self.queue_index = nxt
        self._play_file_locked(item.get("filePath", ""), item.get("id", ""), item.get("name", ""))

    def poll_auto_advance(self):
        with self._lock:
            if not self.playing or self._engine != "wpf" or not self.queue:
                return
            st = self._wpf_send({"op": "status"})
            if st and st.get("ended"):
                self._advance_locked(1)

    def get_state(self) -> dict:
        return {
            "playing": bool(self.playing),
            "paused": bool(self.paused),
            "trackId": self.track_id,
            "trackName": self.track_name,
            "volume": round(self.volume, 2),
            "queueLen": len(self.queue),
            "engine": self._engine,
        }

    def close(self):
        with self._lock:
            self._stop_locked()
            if self._proc and self._proc.poll() is None:
                try:
                    self._proc.stdin.write('{"op":"quit"}\n')
                    self._proc.stdin.flush()
                    self._proc.wait(timeout=1.0)
                except Exception:
                    try:
                        self._proc.terminate()
                    except Exception:
                        pass
            self._proc = None


class MediaSensorService:
    """Unified background Windows sensor & local playback service."""

    def __init__(self, data_dir: str = None, read_prefs_cb=None):
        self.data_dir = data_dir or os.environ.get("GEMINI_PET_DATA_DIR") or os.path.join(
            os.path.expanduser("~"), ".gemini", "config", "starlight-gemini-pet-data"
        )
        self.live_ctx_file = os.path.join(self.data_dir, "live_context.json")
        self.cmd_file = os.path.join(self.data_dir, "music_cmd.json")
        self._read_prefs_cb = read_prefs_cb
        self.detector = CoreAudioBeatDetector(use_com=IS_WIN)
        self.player = NativeAudioPlayer()
        self._stop_evt = threading.Event()
        self._thread = None
        self._lock = threading.Lock()
        # Seed to startup timestamp so stale music_cmd.json from prior sessions never replays!
        self._last_cmd_ts = int(time.time() * 1000)
        self._snapshot = {
            "audioPeak": 0.0,
            "beatPulse": 0.0,
            "beatBpmEst": 108,
            "musicPlaying": False,
            "trackTitle": "",
            "trackArtist": "",
            "smtcStatus": "stopped",
            "sceneCategory": "other",
            "afkSec": 0,
            "jukeboxState": self.player.get_state(),
            "updatedAt": int(time.time() * 1000),
        }

    def _get_prefs(self) -> dict:
        if callable(self._read_prefs_cb):
            try:
                p = self._read_prefs_cb()
                if isinstance(p, dict):
                    return p
            except Exception:
                pass
        return {"sceneAwareness": True, "musicSync": True}

    def write_live_context(self, payload: dict) -> str:
        os.makedirs(self.data_dir, exist_ok=True)
        # Enforce strict privacy whitelist — NEVER write raw window titles!
        clean = {
            "audioPeak": float(payload.get("audioPeak", 0.0)),
            "beatPulse": float(payload.get("beatPulse", 0.0)),
            "beatBpmEst": int(payload.get("beatBpmEst", 108)),
            "musicPlaying": bool(payload.get("musicPlaying", False)),
            "trackTitle": str(payload.get("trackTitle", ""))[:120],
            "trackArtist": str(payload.get("trackArtist", ""))[:80],
            "smtcStatus": str(payload.get("smtcStatus", "stopped")),
            "sceneCategory": payload.get("sceneCategory") if payload.get("sceneCategory") in SCENE_ENUM else "other",
            "afkSec": max(0, int(payload.get("afkSec", 0))),
            "jukeboxState": payload.get("jukeboxState") or {},
            "updatedAt": int(time.time() * 1000),
        }
        tmp = f"{self.live_ctx_file}.{os.getpid()}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(clean, f, ensure_ascii=False)
        os.replace(tmp, self.live_ctx_file)
        with self._lock:
            self._snapshot = clean
        return self.live_ctx_file

    def get_snapshot(self) -> dict:
        with self._lock:
            return dict(self._snapshot)

    def _consume_cmd_file(self):
        if not os.path.exists(self.cmd_file):
            return
        try:
            with open(self.cmd_file, "r", encoding="utf-8") as f:
                cmd = json.load(f)
            ts = int(cmd.get("ts") or 0)
            if ts > self._last_cmd_ts:
                self._last_cmd_ts = ts
                self.player.handle_command(cmd)
        except Exception:
            pass

    def _loop(self):
        last_smtc_t = 0.0
        last_scene_t = 0.0
        last_write_t = 0.0
        last_adv_t = 0.0
        smtc = {"title": "", "artist": "", "status": "stopped", "sourceApp": ""}
        scene = "other"

        while not self._stop_evt.is_set():
            now = time.monotonic()
            prefs = self._get_prefs()
            self._consume_cmd_file()

            audio = self.detector.sample() if prefs.get("musicSync", True) else {
                "peak": 0.0, "avgPeak": 0.0, "beatPulse": 0.0, "beatBpmEst": 108, "audioActive": False
            }

            if now - last_scene_t >= 2.2:
                last_scene_t = now
                scene = get_foreground_scene(enabled=bool(prefs.get("sceneAwareness", True)))

            if now - last_smtc_t >= 2.6:
                last_smtc_t = now
                if prefs.get("musicSync", True):
                    smtc = query_smtc(timeout_sec=1.8)
                else:
                    smtc = {"title": "", "artist": "", "status": "stopped", "sourceApp": ""}

            if now - last_adv_t >= 1.2:
                last_adv_t = now
                self.player.poll_auto_advance()

            jb = self.player.get_state()
            music_playing = bool(
                jb.get("playing")
                or smtc.get("status") == "playing"
                or (prefs.get("musicSync", True) and audio.get("audioActive"))
            )
            title = jb.get("trackName") if jb.get("playing") else smtc.get("title", "")
            artist = "本地点唱机" if jb.get("playing") else smtc.get("artist", "")

            snap = {
                "audioPeak": audio["peak"],
                "beatPulse": audio["beatPulse"],
                "beatBpmEst": audio["beatBpmEst"],
                "musicPlaying": music_playing,
                "trackTitle": title,
                "trackArtist": artist,
                "smtcStatus": smtc.get("status", "stopped"),
                "sceneCategory": scene,
                "afkSec": get_afk_seconds(),
                "jukeboxState": jb,
            }
            with self._lock:
                self._snapshot = {**snap, "updatedAt": int(time.time() * 1000)}

            write_interval = 0.25 if music_playing else 1.4
            if now - last_write_t >= write_interval:
                last_write_t = now
                try:
                    self.write_live_context(snap)
                except Exception:
                    pass

            self._stop_evt.wait(0.04)

    def start(self):
        if self._thread and self._thread.is_alive():
            return
        self._stop_evt.clear()
        self._thread = threading.Thread(target=self._loop, name="sgp-media-sensor", daemon=True)
        self._thread.start()

    def stop(self):
        self._stop_evt.set()
        if self._thread:
            self._thread.join(timeout=1.5)
        self.player.close()
