#!/usr/bin/env python3
"""
Starlight Gemini Pet v5.2 — Native Transparent Antigravity-Tracked Floating Pet
Supports ALL placement modes seamlessly:
  - 窗口右下角 (anchor="corner_br"):    Flush bottom-right corner of the Antigravity window
  - 输入框上方 (anchor="composer_top"): Perched directly above Antigravity's chat input composer box
  - 自由拖拽 (anchor="free"):           Anywhere on screen, freely draggable with zero snapback
  - 对话内嵌 / 侧边栏:                  Full interactive card (live-synced via pet_state.json)

Zero third-party dependencies (stock Python 3 + Win32 GDI+ 8-bit anti-aliased UpdateLayeredWindow at 60 FPS).
Single-instance PID lock + timestamp-safe live bidirectional sync with ~/.gemini/config/starlight-gemini-pet-data/pet_state.json.
"""
import ctypes
import ctypes.wintypes as wt
import http.server
import json
import math
import os
import random
import re
import secrets
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import filedialog
import urllib.error
import urllib.parse
import urllib.request

# Enable Per-Monitor DPI Awareness BEFORE creating Tk so sizes & window coords match Antigravity 1:1!
if sys.platform == "win32":
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass

PLUGIN_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    from win_media_core import (
        MediaSensorService,
        send_media_key,
        MUSIC_DANCE_ROUTINES,
        pick_next_music_dance,
        advance_music_phase,
        ANCHOR_DEFAULTS,
        compute_anchor_position,
        classify_drag_result,
        scan_local_music_tracks,
        ensure_ambient_wav,
    )
except Exception:
    MediaSensorService = None
    send_media_key = None
    MUSIC_DANCE_ROUTINES = [{"id": "head_nod", "name": "🎧 踩点轻点头", "pose": "music", "tier": "groove", "fx": ["♪", "♫"]}]
    pick_next_music_dance = lambda *a, **k: MUSIC_DANCE_ROUTINES[0]
    advance_music_phase = lambda ph, sb, tb, dt: (ph + dt * (108.0 / 60.0) * math.pi * 2.0, 108.0)
    ANCHOR_DEFAULTS = {"brOffsetX": 12.0, "brOffsetY": 10.0, "composerOffsetX": 60.0, "composerOffsetY": 128.0}
    compute_anchor_position = None
    classify_drag_result = None
    scan_local_music_tracks = lambda *a, **k: []
    ensure_ambient_wav = None

FLOATING_PET_VERSION = "6.0.0"
SPRITE_DIR = os.path.join(PLUGIN_ROOT, "assets", "sprites")
SPRITE_PIXEL_DIR = os.path.join(PLUGIN_ROOT, "assets", "sprites_pixel")
OUTFIT_DIR = os.path.join(PLUGIN_ROOT, "assets", "outfits")
OUTFIT_PIXEL_DIR = os.path.join(PLUGIN_ROOT, "assets", "outfits_pixel")
GLOBAL_DIR = os.environ.get("GEMINI_PET_DATA_DIR") or os.path.join(os.path.expanduser("~"), ".gemini", "config", "starlight-gemini-pet-data")
STATE_FILE = os.path.join(GLOBAL_DIR, "pet_state.json")
API_CONFIG_FILE = os.path.join(GLOBAL_DIR, "api_config.json")
CHAT_HISTORY_FILE = os.path.join(GLOBAL_DIR, "chat_history.json")
API_USAGE_FILE = os.path.join(GLOBAL_DIR, "api_usage.json")
TELEMETRY_SNAPSHOT_FILE = os.path.join(GLOBAL_DIR, "telemetry_snapshot.json")
PID_FILE = os.path.join(GLOBAL_DIR, "floating.pid")
RUNTIME_FILE = os.path.join(GLOBAL_DIR, "floating_pet_runtime.json")
QUICK_CHAT_PID_FILE = os.path.join(GLOBAL_DIR, "quick_chat.pid")
USD_TO_CNY = 7.25

PY_PRICING_RULES = [
    (re.compile(r"deepseek-reasoner|deepseek-r1", re.I), 0.55, 0.14, 2.19),
    (re.compile(r"deepseek-chat|deepseek-v3", re.I), 0.27, 0.07, 1.10),
    (re.compile(r"gemini-3\.1-pro|gemini-3-pro", re.I), 2.00, 0.50, 12.00),
    (re.compile(r"gemini-3.*flash", re.I), 0.30, 0.075, 2.50),
    (re.compile(r"gemini-2\.5-pro", re.I), 1.25, 0.3125, 10.00),
    (re.compile(r"gemini-2\.5-flash-lite", re.I), 0.10, 0.025, 0.40),
    (re.compile(r"gemini-2\.5-flash", re.I), 0.15, 0.0375, 0.60),
    (re.compile(r"gemini-2\.0-flash", re.I), 0.10, 0.025, 0.40),
    (re.compile(r"gemini-", re.I), 0.25, 0.06, 1.00),
    (re.compile(r"gpt-5-nano", re.I), 0.05, 0.005, 0.40),
    (re.compile(r"gpt-5-mini", re.I), 0.25, 0.025, 2.00),
    (re.compile(r"gpt-5", re.I), 1.25, 0.125, 10.00),
    (re.compile(r"gpt-4\.1-mini", re.I), 0.40, 0.10, 1.60),
    (re.compile(r"gpt-4\.1", re.I), 2.00, 0.50, 8.00),
    (re.compile(r"gpt-4o-mini", re.I), 0.15, 0.075, 0.60),
    (re.compile(r"gpt-4o", re.I), 2.50, 1.25, 10.00),
    (re.compile(r"o4-mini|o3-mini", re.I), 1.10, 0.275, 4.40),
    (re.compile(r"\bo3\b", re.I), 2.00, 0.50, 8.00),
    (re.compile(r"claude.*opus", re.I), 15.00, 1.50, 75.00),
    (re.compile(r"claude.*sonnet", re.I), 3.00, 0.30, 15.00),
    (re.compile(r"claude.*haiku", re.I), 0.80, 0.08, 4.00),
    (re.compile(r"kimi-k2", re.I), 0.60, 0.15, 2.50),
    (re.compile(r"qwen3-max|qwen-max", re.I), 1.60, 0.40, 6.40),
    (re.compile(r"qwen-plus|qwq-plus", re.I), 0.40, 0.10, 1.20),
    (re.compile(r"glm-4.*flash|glm-z1-flash", re.I), 0.0, 0.0, 0.0),
    (re.compile(r"glm-4\.5|glm-4-plus", re.I), 0.60, 0.15, 2.20),
]

PROACTIVE_PROMPTS = [
    "主人主人~ 写代码累不累呀？点我摸摸狐耳嘛 ♡（不理我会生小气哦）",
    "呐呐~ 陪我聊两句嘛！双击就能直接打字聊天 ✨",
    "好无聊呀~ 喂我颗星芒糖或者摸摸头好不好？",
    "主人一直在看屏幕，都不理 Gemini 娘了嘛… 🥺",
    "我刚刚练了蓬松狐尾摇摆！快点我夸夸我！",
]
SULK_MUMBLES = [
    "哼…背过身不看你了，叫你半天都不理我 (｀へ´)",
    "还在生小气中！除非摸头、喂零食或找我聊天，不然不原谅！",
    "鼓腮帮子生气中…（心情在往下掉哦）💢",
]


def py_estimate_tokens(texts):
    tot = 0
    for t in texts:
        s = str(t or "")
        cjk = sum(1 for ch in s if ord(ch) > 255)
        tot += int(math.ceil(cjk * 0.72 + (len(s) - cjk) * 0.28)) + 6
    return tot


def py_calc_cost(model_name, inp, cached, out, is_local=False):
    if is_local:
        return 0.0, 0.0
    p_in, p_ca, p_out = 0.50, 0.125, 1.50
    for rgx, r_in, r_ca, r_out in PY_PRICING_RULES:
        if rgx.search(str(model_name or "")):
            p_in, p_ca, p_out = r_in, r_ca, r_out
            break
    ca = max(0, min(inp, cached))
    usd = ((max(0, inp - ca) * p_in) + (ca * p_ca) + (max(0, out) * p_out)) / 1_000_000.0
    return round(usd, 6), round(usd * USD_TO_CNY, 5)


def record_py_api_usage(model_name, provider, usage):
    ledger = {"totalCalls": 0, "inputTokens": 0, "cachedTokens": 0, "outputTokens": 0, "reasoningTokens": 0, "totalTokens": 0, "totalCostUsd": 0.0, "byModel": {}, "updatedAt": int(time.time() * 1000)}
    try:
        if os.path.exists(API_USAGE_FILE):
            ledger.update(json.load(open(API_USAGE_FILE, "r", encoding="utf-8")))
    except Exception:
        pass
    inp = int(usage.get("input", 0))
    ca = int(usage.get("cached", 0))
    out = int(usage.get("output", 0))
    reas = int(usage.get("reasoning", 0))
    tot = max(inp + out, int(usage.get("total", 0)))
    usd = float(usage.get("costUsd", 0.0))
    ledger["totalCalls"] = int(ledger.get("totalCalls", 0)) + 1
    ledger["inputTokens"] = int(ledger.get("inputTokens", 0)) + inp
    ledger["cachedTokens"] = int(ledger.get("cachedTokens", 0)) + ca
    ledger["outputTokens"] = int(ledger.get("outputTokens", 0)) + out
    ledger["reasoningTokens"] = int(ledger.get("reasoningTokens", 0)) + reas
    ledger["totalTokens"] = int(ledger.get("totalTokens", 0)) + tot
    ledger["totalCostUsd"] = round(float(ledger.get("totalCostUsd", 0.0)) + usd, 6)
    ledger["updatedAt"] = int(time.time() * 1000)
    bm = ledger.setdefault("byModel", {})
    key = str(model_name or "unknown")
    cur = bm.get(key) or {"model": key, "provider": provider or "", "calls": 0, "inputTokens": 0, "cachedTokens": 0, "outputTokens": 0, "totalTokens": 0, "costUsd": 0.0}
    cur["calls"] += 1
    cur["inputTokens"] += inp
    cur["cachedTokens"] += ca
    cur["outputTokens"] += out
    cur["totalTokens"] += tot
    cur["costUsd"] = round(float(cur.get("costUsd", 0.0)) + usd, 6)
    bm[key] = cur
    os.makedirs(GLOBAL_DIR, exist_ok=True)
    tmp = f"{API_USAGE_FILE}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(ledger, f, ensure_ascii=False, indent=2)
    os.replace(tmp, API_USAGE_FILE)


def load_telemetry_summary():
    """Read Antigravity quota + active session & global API cost summary."""
    agy_text = ""
    addr = str(os.environ.get("ANTIGRAVITY_LS_ADDRESS") or "").strip()
    csrf = str(os.environ.get("ANTIGRAVITY_CSRF_TOKEN") or "").strip()
    if addr and csrf:
        try:
            base = addr if addr.startswith(("http://", "https://")) else f"http://{addr}"
            req = urllib.request.Request(
                f"{base}/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary",
                data=b"{}",
                headers={"Content-Type": "application/json", "x-codeium-csrf-token": csrf},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=3) as resp:
                qdata = json.loads(resp.read().decode("utf-8"))
            groups = (qdata.get("response") or qdata).get("groups") or []
            parts = []
            for g in groups[:2]:
                nm = "Gemini" if "gemini" in str(g.get("displayName", "")).lower() else "Claude/GPT"
                b_str = []
                for b in g.get("buckets") or []:
                    w = "5h" if b.get("window") == "5h" else ("周" if b.get("window") == "weekly" else b.get("window", ""))
                    pct = round(float(b.get("remainingFraction", 0)) * 100, 1)
                    b_str.append(f"{w}:{pct}%")
                if b_str:
                    parts.append(f"{nm}({' '.join(b_str)})")
            agy_text = " · ".join(parts)
        except Exception:
            pass
    if not agy_text and os.path.exists(TELEMETRY_SNAPSHOT_FILE):
        try:
            snap = json.load(open(TELEMETRY_SNAPSHOT_FILE, "r", encoding="utf-8"))
            agy = snap.get("antigravity") or {}
            if agy.get("available"):
                parts = []
                for g in (agy.get("groups") or [])[:2]:
                    nm = "Gemini" if "gemini" in str(g.get("name", "")).lower() else "Claude/GPT"
                    b_str = [f"{'5h' if b.get('window')=='5h' else '周'}:{b.get('remainingPct', 0)}%" for b in (g.get("buckets") or [])]
                    if b_str:
                        parts.append(f"{nm}({' '.join(b_str)})")
                agy_text = " · ".join(parts)
        except Exception:
            pass

    sess_tok, sess_usd = 0, 0.0
    try:
        if os.path.exists(CHAT_HISTORY_FILE):
            hd = json.load(open(CHAT_HISTORY_FILE, "r", encoding="utf-8"))
            ss = next((s for s in hd.get("sessions", []) if s.get("id") == hd.get("activeSessionId")), (hd.get("sessions") or [{}])[0])
            for m in ss.get("messages", []):
                u = m.get("usage") if isinstance(m, dict) else None
                if u:
                    sess_tok += int(u.get("total", 0))
                    sess_usd += float(u.get("costUsd", 0.0))
    except Exception:
        pass
    glob_tok, glob_usd = 0, 0.0
    try:
        if os.path.exists(API_USAGE_FILE):
            gu = json.load(open(API_USAGE_FILE, "r", encoding="utf-8"))
            glob_tok = int(gu.get("totalTokens", 0))
            glob_usd = float(gu.get("totalCostUsd", 0.0))
    except Exception:
        pass
    return {
        "agyText": agy_text,
        "sessTok": sess_tok,
        "sessUsd": round(sess_usd, 5),
        "sessCny": round(sess_usd * USD_TO_CNY, 4),
        "globTok": glob_tok,
        "globUsd": round(glob_usd, 5),
        "globCny": round(glob_usd * USD_TO_CNY, 4),
    }

TRANS_COLOR = "#010203"
SIZES = [100, 125, 150, 175, 200, 230, 260, 300, 360, 420]
ALL_POSES = ["idle", "pat", "poke", "eat", "sleep", "cheer", "music", "music_sing", "music_glow", "music_chill", "code", "shy", "curious", "yawn", "sulk"]
ALL_OUTFITS = ["berry", "crown", "witch", "headphones", "foxmask", "halo", "goggles", "maid_ribbon", "beret", "flower_crown", "angel_wings"]

TITLES = [
    "初遇星光", "柔绒小伴", "甜梦绒球", "星芒密友", "异瞳心语",
    "月下狐影", "银河搭档", "星尘恋歌", "永恒星约", "星海同频",
    "双子守望", "星海永恒守望", "流光音律师", "极光漫游者", "微光织梦狐",
    "夜空旋律使", "星轨领航员", "琉璃幻境伴", "紫金星语者", "星穹协奏大师",
    "银河流星骑手", "云端八音狐仙", "苍穹辉光誓约", "晨曦星芒旅人", "永夜温柔星火",
    "异瞳银河诗人", "星尘永恒舞者", "无垠星海挚友", "双星交响圣约", "星穹双子唯一契约",
]
FOODS = [
    ("rice", "🍚 香喷大米", True, 22, 5, 3, 6, "啊呜~ 热腾腾的大米真香！🍚"),
    ("candy", "⭐ 星芒糖", False, 10, 18, 4, 14, "咔嚓~ 星芒糖甜甜的 ⭐"),
    ("fish", "🐟 小鱼干", False, 22, 15, 6, 15, "小鱼干！！狐耳雷达全开喵~ 🐟"),
    ("daifuku", "🍓 草莓大福", False, 20, 26, 10, 20, "软糯糯的草莓大福超幸福 🍓"),
    ("boba", "🧋 星云奶茶", False, 16, 28, 22, 24, "咕嘟咕嘟~ 星云奶茶最好喝 🧋"),
    ("cake", "🍰 莓果千层", False, 35, 32, 15, 30, "莓果千层蛋糕！和左瞳超搭 🍰"),
    ("sushi", "🍣 三文鱼寿司", False, 48, 28, 25, 38, "豪华三文鱼寿司！太美味啦 🍣"),
    ("sundae", "🌌 银河圣代", False, 40, 50, 40, 60, "传说中的银河圣代！！感动到转圈 🌌✨"),
]
OUTFIT_NAMES = {
    "classic": "✨ 经典星芒",
    "berry": "🎀 莓果蝴蝶结",
    "crown": "👑 星河小皇冠",
    "witch": "🌙 星空魔女帽",
    "headphones": "🎧 星云猫耳耳机",
    "foxmask": "🌸 樱花狐面具",
    "halo": "😇 圣光星环",
    "goggles": "👓 赛博护目镜",
    "maid_ribbon": "🩰 星夜女仆发带",
    "beret": "🎨 星空贝雷帽",
    "flower_crown": "🌺 樱雪星花环",
    "angel_wings": "🪽 星羽小翼",
}
JOBS = [
    ("bug", "💻 捉 Bug 兼职 (20s → +35🪙)", 20, 12, 35, 12),
    ("stream", "🌟 星光直播 (40s → +75🪙)", 40, 22, 75, 25),
    ("cafe", "☕ 狐耳女仆咖啡厅 (60s → +125🪙)", 60, 32, 125, 42),
]

DEFAULT_FLOATING = {
    "enabled": True,
    "anchor": "corner_br",     # "corner_br" (窗口右下角) | "composer_top" (输入框上方) | "free" (自由拖拽)
    "size": 175,
    "alpha": 1.0,
    "followAntigravity": True,
    "brOffsetX": 12,           # logical px from Antigravity right edge
    "brOffsetY": 10,           # logical px from Antigravity bottom edge
    "composerOffsetX": 60,     # logical px right of Antigravity window center (aligns cleanly to chat input!)
    "composerOffsetY": 128,    # logical px above Antigravity bottom edge (feet rest right above input box!)
    "freeX": None,
    "freeY": None,
}


def default_state():
    return {
        "schemaVersion": 4,
        "hunger": 82, "mood": 86, "energy": 92, "level": 1, "xp": 10, "coins": 120,
        "spriteStyle": "original",
        "outfit": "classic", "unlockedOutfits": ["classic"], "unlockedToys": ["yarn", "wand"],
        "inventory": {"candy": 2, "fish": 1, "daifuku": 0, "boba": 0, "cake": 0, "sushi": 0, "sundae": 0, "coffee": 0},
        "lastDailyClaim": "",
        "displayMode": "full",
        "layout": {"scale": 100, "posX": 50, "posY": 0, "corner": "center", "opacity": 100},
        "floating": dict(DEFAULT_FLOATING),
        "preferences": {"sceneAwareness": True, "musicSync": True, "beatSensitivity": "normal", "autoIdleActions": True},
        "music": {"folders": [], "volume": 0.7, "playMode": "list", "favorites": [], "ambientPreset": "off"},
        "fieldTimestamps": {"spriteStyle": 0, "outfit": 0, "floating": 0, "preferences": 0, "music": 0},
        "stats": {"pats": 0, "pokes": 0, "feeds": 0, "maxCombo": 0, "focusMins": 0, "jobsDone": 0, "coinsEarned": 120},
    }


def load_global_state():
    st = default_state()
    try:
        if os.path.exists(STATE_FILE):
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                st.update(data)
                fl = dict(DEFAULT_FLOATING)
                if isinstance(data.get("floating"), dict):
                    fl.update(data["floating"])
                st["floating"] = fl
                ft = {"spriteStyle": 0, "outfit": 0, "floating": 0, "preferences": 0, "music": 0}
                if isinstance(data.get("fieldTimestamps"), dict):
                    for k, v in data["fieldTimestamps"].items():
                        ft[k] = int(v or 0)
                st["fieldTimestamps"] = ft
                inv = dict(default_state()["inventory"])
                if isinstance(data.get("inventory"), dict):
                    inv.update(data["inventory"])
                st["inventory"] = inv
                if not isinstance(st.get("unlockedOutfits"), list):
                    st["unlockedOutfits"] = ["classic"]
                elif "classic" not in st["unlockedOutfits"]:
                    st["unlockedOutfits"].insert(0, "classic")
    except Exception:
        pass
    return st


def save_global_state(patch_fn):
    os.makedirs(GLOBAL_DIR, exist_ok=True)
    st = load_global_state()
    patch_fn(st)
    st["updatedAt"] = int(time.time() * 1000)
    tmp = f"{STATE_FILE}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(st, f, ensure_ascii=False, indent=2)
    os.replace(tmp, STATE_FILE)
    return st


def is_pid_alive(pid):
    if not pid or pid <= 0 or pid == os.getpid():
        return False
    if sys.platform == "win32":
        kernel32 = ctypes.windll.kernel32
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        h = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
        if not h:
            return False
        code = wt.DWORD()
        ok = kernel32.GetExitCodeProcess(h, ctypes.byref(code))
        kernel32.CloseHandle(h)
        return bool(ok and code.value == 259)  # STILL_ACTIVE = 259
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


ENV_API_CATALOG = [
    ("DEEPSEEK_API_KEY", "deepseek", "DeepSeek", "openai", ("DEEPSEEK_BASE_URL", "DEEPSEEK_API_BASE"), "https://api.deepseek.com/v1", ("DEEPSEEK_MODEL",), "deepseek-chat"),
    ("SILICONFLOW_API_KEY", "siliconflow", "硅基流动", "openai", ("SILICONFLOW_BASE_URL",), "https://api.siliconflow.cn/v1", ("SILICONFLOW_MODEL",), "deepseek-ai/DeepSeek-V3"),
    ("MOONSHOT_API_KEY", "kimi", "Kimi", "openai", ("MOONSHOT_BASE_URL", "KIMI_BASE_URL"), "https://api.moonshot.cn/v1", ("MOONSHOT_MODEL",), "moonshot-v1-8k"),
    ("KIMI_API_KEY", "kimi", "Kimi", "openai", ("KIMI_BASE_URL", "MOONSHOT_BASE_URL"), "https://api.moonshot.cn/v1", ("KIMI_MODEL",), "moonshot-v1-8k"),
    ("DASHSCOPE_API_KEY", "qwen", "通义千问", "openai", ("DASHSCOPE_BASE_URL",), "https://dashscope.aliyuncs.com/compatible-mode/v1", ("DASHSCOPE_MODEL",), "qwen-plus"),
    ("ZHIPU_API_KEY", "zhipu", "智谱GLM", "openai", ("ZHIPU_BASE_URL",), "https://open.bigmodel.cn/api/paas/v4", ("ZHIPU_MODEL",), "glm-4-flash"),
    ("BIGMODEL_API_KEY", "zhipu", "智谱GLM", "openai", ("BIGMODEL_BASE_URL", "ZHIPU_BASE_URL"), "https://open.bigmodel.cn/api/paas/v4", ("ZHIPU_MODEL",), "glm-4-flash"),
    ("GEMINI_API_KEY", "gemini", "Gemini", "gemini", ("GEMINI_BASE_URL", "GOOGLE_GEMINI_BASE_URL"), "https://generativelanguage.googleapis.com/v1beta", ("GEMINI_MODEL",), "gemini-2.5-flash"),
    ("GOOGLE_API_KEY", "gemini", "Gemini(Google)", "gemini", ("GEMINI_BASE_URL", "GOOGLE_GEMINI_BASE_URL"), "https://generativelanguage.googleapis.com/v1beta", ("GEMINI_MODEL",), "gemini-2.5-flash"),
    ("OPENAI_API_KEY", "openai", "OpenAI", "openai", ("OPENAI_BASE_URL", "OPENAI_API_BASE"), "https://api.openai.com/v1", ("OPENAI_MODEL",), "gpt-4o-mini"),
    ("OPENROUTER_API_KEY", "openrouter", "OpenRouter", "openai", ("OPENROUTER_BASE_URL",), "https://openrouter.ai/api/v1", ("OPENROUTER_MODEL",), "google/gemini-2.5-flash"),
    ("GROQ_API_KEY", "groq", "Groq", "openai", ("GROQ_BASE_URL",), "https://api.groq.com/openai/v1", ("GROQ_MODEL",), "llama-3.3-70b-versatile"),
    ("XAI_API_KEY", "xai", "Grok", "openai", ("XAI_BASE_URL",), "https://api.x.ai/v1", ("XAI_MODEL",), "grok-3-mini"),
]


def detect_env_apis():
    found = []
    for env_var, provider, short_lbl, proto, base_envs, def_base, model_envs, def_model in ENV_API_CATALOG:
        val = str(os.environ.get(env_var) or "").strip()
        if not val:
            continue
        base_url = def_base
        for be in base_envs:
            bv = str(os.environ.get(be) or "").strip()
            if bv.startswith(("http://", "https://")):
                base_url = bv
                break
        model = def_model
        for me in model_envs:
            mv = str(os.environ.get(me) or "").strip()
            if mv:
                model = mv
                break
        found.append({
            "envVar": env_var,
            "provider": provider,
            "shortLabel": short_lbl,
            "protocol": proto,
            "baseUrl": base_url,
            "defaultModel": model,
        })
    return found


def resolve_effective_api_config():
    cfg = {
        "provider": "deepseek", "protocol": "openai", "baseUrl": "https://api.deepseek.com/v1",
        "keySource": "manual", "envVar": "", "apiKey": "", "model": "deepseek-chat",
        "persona": "pet", "customSystemPrompt": "", "maxContextTurns": 16, "temperature": 0.7,
        "profiles": {},
    }
    try:
        if os.path.exists(API_CONFIG_FILE):
            cfg.update(json.load(open(API_CONFIG_FILE, "r", encoding="utf-8")))
    except Exception:
        pass
    detected = detect_env_apis()
    base_url = str(cfg.get("baseUrl") or "https://api.deepseek.com/v1").strip().rstrip("/")
    is_local = cfg.get("provider") == "ollama" or base_url.startswith(("http://127.0.0.1", "http://localhost"))
    api_key = ""
    if cfg.get("keySource") == "env" and cfg.get("envVar"):
        api_key = str(os.environ.get(cfg["envVar"]) or "").strip()
        if not api_key and detected and not is_local:
            d = detected[0]
            cfg.update({"envVar": d["envVar"], "provider": d["provider"], "protocol": d["protocol"], "baseUrl": d["baseUrl"], "model": d["defaultModel"]})
            api_key = str(os.environ.get(d["envVar"]) or "").strip()
    elif str(cfg.get("apiKey") or "").strip():
        cfg["keySource"] = "manual"
        api_key = str(cfg["apiKey"]).strip()
    elif is_local:
        cfg["keySource"] = "none"
    elif detected:
        d = next((x for x in detected if x["provider"] == cfg.get("provider")), detected[0])
        prof = (cfg.get("profiles") or {}).get(f"env:{d['envVar']}", {})
        cfg.update({
            "keySource": "env",
            "envVar": d["envVar"],
            "provider": d["provider"],
            "protocol": prof.get("protocol") or d["protocol"],
            "baseUrl": prof.get("baseUrl") or d["baseUrl"],
            "model": prof.get("model") or d["defaultModel"],
        })
        api_key = str(os.environ.get(d["envVar"]) or "").strip()
    return cfg, api_key, detected


BUILTIN_MODELS = {
    "deepseek": ["deepseek-chat", "deepseek-reasoner"],
    "gemini": ["gemini-3.1-pro-preview", "gemini-3-flash-preview", "gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"],
    "openai": ["gpt-5", "gpt-5-mini", "gpt-4.1", "gpt-4o", "gpt-4o-mini", "o4-mini", "o3", "claude-sonnet-4", "claude-3-7-sonnet"],
    "siliconflow": ["deepseek-ai/DeepSeek-V3", "deepseek-ai/DeepSeek-R1", "Qwen/Qwen3-235B-A22B", "Qwen/Qwen2.5-72B-Instruct"],
    "kimi": ["kimi-k2-0711-preview", "kimi-k2-turbo-preview", "moonshot-v1-8k", "moonshot-v1-32k", "moonshot-v1-128k"],
    "qwen": ["qwen3-max", "qwen-max", "qwen-plus", "qwen-turbo", "qwq-plus"],
    "zhipu": ["glm-4.5", "glm-4.5-air", "glm-4.5-flash", "glm-4-plus", "glm-4-flash"],
    "openrouter": ["google/gemini-2.5-pro", "google/gemini-2.5-flash", "anthropic/claude-sonnet-4", "openai/gpt-5", "deepseek/deepseek-r1"],
    "groq": ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "qwen-qwq-32b"],
    "xai": ["grok-4", "grok-3", "grok-3-mini"],
    "ollama": ["qwen3:8b", "qwen2.5:7b", "deepseek-r1:8b", "llama3.1:8b"],
}


def fetch_floating_models():
    cfg, api_key, _ = resolve_effective_api_config()
    base_url = str(cfg.get("baseUrl") or "https://api.deepseek.com/v1").strip().rstrip("/")
    preset = list(BUILTIN_MODELS.get(cfg.get("provider", "deepseek"), []))
    cur_m = str(cfg.get("model") or "").strip()
    is_local = cfg.get("provider") == "ollama" or base_url.startswith(("http://127.0.0.1", "http://localhost"))
    live = []
    if api_key or is_local:
        try:
            is_gemini = cfg.get("protocol") == "gemini" or cfg.get("provider") == "gemini"
            if is_gemini:
                if "/v1" not in base_url:
                    base_url += "/v1beta"
                url = f"{base_url}/models?pageSize=200&key={urllib.parse.quote(api_key, safe='')}"
                with urllib.request.urlopen(urllib.request.Request(url, method="GET"), timeout=12) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                for it in data.get("models", []):
                    methods = it.get("supportedGenerationMethods") or []
                    if methods and "generateContent" not in methods:
                        continue
                    nm = str(it.get("name") or "").replace("models/", "").strip()
                    if nm:
                        live.append(nm)
            else:
                u = base_url
                if u.endswith("/chat/completions"):
                    u = u[:-len("/chat/completions")]
                if not u.endswith("/models"):
                    u = u + ("/models" if u.endswith(("/v1", "/v1beta", "/openai", "/v4")) else "/v1/models" if u.count("/") == 2 else "/models")
                headers = {"Accept": "application/json"}
                if api_key:
                    headers["Authorization"] = f"Bearer {api_key}"
                with urllib.request.urlopen(urllib.request.Request(u, headers=headers, method="GET"), timeout=12) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                arr = data.get("data") if isinstance(data, dict) else (data if isinstance(data, list) else [])
                live = sorted({str(x.get("id") or x.get("name") or "") for x in (arr or []) if isinstance(x, dict)} - {""})
        except Exception:
            pass
    merged = []
    for m in ([cur_m] + live + preset):
        if m and m not in merged:
            merged.append(m)
    return merged


def save_floating_model(model_name):
    cfg, _, _ = resolve_effective_api_config()
    cfg["model"] = str(model_name or "").strip()
    profiles = dict(cfg.get("profiles") or {})
    cur_k = f"env:{cfg['envVar']}" if cfg.get("keySource") == "env" and cfg.get("envVar") else f"manual:{cfg.get('provider', 'deepseek')}"
    profiles[cur_k] = {"provider": cfg.get("provider"), "protocol": cfg.get("protocol"), "baseUrl": cfg.get("baseUrl"), "model": cfg["model"]}
    cfg["profiles"] = profiles
    os.makedirs(GLOBAL_DIR, exist_ok=True)
    tmp = f"{API_CONFIG_FILE}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    os.replace(tmp, API_CONFIG_FILE)
    return cfg


def switch_floating_env_api(env_var):
    detected = detect_env_apis()
    target = next((d for d in detected if d["envVar"] == env_var), None)
    if not target:
        return None
    cfg, _, _ = resolve_effective_api_config()
    profiles = dict(cfg.get("profiles") or {})
    prev_k = f"env:{cfg['envVar']}" if cfg.get("keySource") == "env" and cfg.get("envVar") else f"manual:{cfg.get('provider', 'deepseek')}"
    profiles[prev_k] = {"provider": cfg.get("provider"), "protocol": cfg.get("protocol"), "baseUrl": cfg.get("baseUrl"), "model": cfg.get("model")}
    saved = profiles.get(f"env:{target['envVar']}", {})
    cfg.update({
        "keySource": "env",
        "envVar": target["envVar"],
        "apiKey": "",
        "provider": target["provider"],
        "protocol": saved.get("protocol") or target["protocol"],
        "baseUrl": saved.get("baseUrl") or target["baseUrl"],
        "model": saved.get("model") or target["defaultModel"],
        "profiles": profiles,
    })
    os.makedirs(GLOBAL_DIR, exist_ok=True)
    tmp = f"{API_CONFIG_FILE}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    os.replace(tmp, API_CONFIG_FILE)
    return cfg


def call_configured_llm(user_text, pet_state):
    """Call user-configured or env-detected DeepSeek / Gemini / OpenAI-compatible API sharing api_config.json & chat_history.json."""
    cfg, api_key, _ = resolve_effective_api_config()
    base_url = str(cfg.get("baseUrl") or "https://api.deepseek.com/v1").strip().rstrip("/")
    model = str(cfg.get("model") or "deepseek-chat").strip()
    is_local = cfg.get("provider") == "ollama" or base_url.startswith(("http://127.0.0.1", "http://localhost"))
    if not api_key and not is_local:
        return (False, "还没检测到环境变量或手动 API Key 哦！请在对话内嵌/侧边栏面板点「💬 聊天 → 🔑 API 设置」选择环境变量或填入 Key ✨", None)

    hist = None
    try:
        if os.path.exists(CHAT_HISTORY_FILE):
            hist = json.load(open(CHAT_HISTORY_FILE, "r", encoding="utf-8"))
    except Exception:
        hist = None
    if not isinstance(hist, dict) or not hist.get("sessions"):
        s0 = {"id": f"s_{int(time.time()*1000)}", "title": "星光日常对话", "createdAt": int(time.time()*1000), "updatedAt": int(time.time()*1000), "messages": []}
        hist = {"activeSessionId": s0["id"], "sessions": [s0]}
    session = next((s for s in hist["sessions"] if s.get("id") == hist.get("activeSessionId")), hist["sessions"][0])

    max_turns = max(2, min(60, int(cfg.get("maxContextTurns") or 16)))
    prev_msgs = session.get("messages", [])[-(max_turns - 1) * 2:]
    ctx_msgs = [{"role": m.get("role", "user"), "content": str(m.get("content", ""))} for m in prev_msgs]
    ctx_msgs.append({"role": "user", "content": user_text})

    persona = cfg.get("persona", "pet")
    if persona == "custom" and str(cfg.get("customSystemPrompt") or "").strip():
        sys_prompt = str(cfg["customSystemPrompt"]).strip()
    elif persona == "pro":
        sys_prompt = "你是运行在 Antigravity 里的专业 AI 助手，请用清晰、简洁的中文回答。"
    else:
        lv = int(pet_state.get("level", 1))
        title = TITLES[min(lv - 1, len(TITLES) - 1)]
        outfit = OUTFIT_NAMES.get(pet_state.get("outfit", "classic"), "经典星芒")
        sys_prompt = (
            f"你是「Gemini 娘」，住在主人 Antigravity 里的异瞳紫发狐耳电子小宠物（当前 Lv.{lv}「{title}」，穿搭 {outfit}，星币 {pet_state.get('coins', 0)} 枚）。"
            "性格温柔软萌略带傲娇，回答技术问题时准确清晰，日常聊天简洁有趣。"
        )

    is_gemini = cfg.get("protocol") == "gemini" or cfg.get("provider") == "gemini"
    try:
        if is_gemini:
            if "/v1" not in base_url:
                base_url += "/v1beta"
            m_clean = model[7:] if model.startswith("models/") else model
            url = f"{base_url}/models/{urllib.parse.quote(m_clean, safe='')}:generateContent?key={urllib.parse.quote(api_key, safe='')}"
            payload = {
                "systemInstruction": {"parts": [{"text": sys_prompt}]},
                "contents": [{"role": ("model" if m["role"] == "assistant" else "user"), "parts": [{"text": m["content"]}]} for m in ctx_msgs],
                "generationConfig": {"temperature": float(cfg.get("temperature", 0.7))},
            }
            req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
            reply = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
            reasoning = "".join(p.get("text", "") for p in parts if p.get("thought")).strip()
            um = data.get("usageMetadata") or {}
            has_real = ("promptTokenCount" in um) or ("candidatesTokenCount" in um)
            inp_t = int(um.get("promptTokenCount") or 0) if has_real else py_estimate_tokens([sys_prompt] + [m["content"] for m in ctx_msgs])
            ca_t = int(um.get("cachedContentTokenCount") or 0) if has_real else 0
            reas_t = int(um.get("thoughtsTokenCount") or 0) if has_real else 0
            out_t = (int(um.get("candidatesTokenCount") or 0) + reas_t) if has_real else py_estimate_tokens([reply + reasoning])
            tot_t = int(um.get("totalTokenCount") or (inp_t + out_t)) if has_real else (inp_t + out_t)
            usd, cny = py_calc_cost(model, inp_t, ca_t, out_t, cfg.get("provider") == "ollama")
            usage_info = {"input": inp_t, "cached": ca_t, "output": out_t, "reasoning": reas_t, "total": tot_t, "costUsd": usd, "costCny": cny, "estimated": not has_real}
        else:
            if base_url.endswith("/chat/completions"):
                url = base_url
            elif base_url.endswith(("/v1", "/v1beta", "/openai", "/v4")):
                url = base_url + "/chat/completions"
            elif base_url.count("/") == 2:
                url = base_url + "/v1/chat/completions"
            else:
                url = base_url + "/chat/completions"
            payload = {"model": model, "messages": [{"role": "system", "content": sys_prompt}] + ctx_msgs}
            if "reasoner" not in model.lower():
                payload["temperature"] = float(cfg.get("temperature", 0.7))
            headers = {"Content-Type": "application/json"}
            if api_key:
                headers["Authorization"] = f"Bearer {api_key}"
            req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            msg = data.get("choices", [{}])[0].get("message", {})
            reply = str(msg.get("content") or "").strip()
            reasoning = str(msg.get("reasoning_content") or "").strip()
            u = data.get("usage") or {}
            has_real = ("prompt_tokens" in u) or ("completion_tokens" in u)
            inp_t = int(u.get("prompt_tokens") or 0) if has_real else py_estimate_tokens([sys_prompt] + [m["content"] for m in ctx_msgs])
            ca_t = int(u.get("prompt_cache_hit_tokens") or (u.get("prompt_tokens_details") or {}).get("cached_tokens") or 0) if has_real else 0
            out_t = int(u.get("completion_tokens") or 0) if has_real else py_estimate_tokens([reply + reasoning])
            reas_t = int((u.get("completion_tokens_details") or {}).get("reasoning_tokens") or 0) if has_real else 0
            tot_t = int(u.get("total_tokens") or (inp_t + out_t)) if has_real else (inp_t + out_t)
            usd, cny = py_calc_cost(data.get("model") or model, inp_t, ca_t, out_t, cfg.get("provider") == "ollama")
            usage_info = {"input": inp_t, "cached": ca_t, "output": out_t, "reasoning": reas_t, "total": tot_t, "costUsd": usd, "costCny": cny, "estimated": not has_real}

        if not reply:
            return (False, "接口返回了空内容，请检查模型配置。", None)

        now_ms = int(time.time() * 1000)
        session.setdefault("messages", []).append({"role": "user", "content": user_text, "ts": now_ms})
        session["messages"].append({"role": "assistant", "content": reply, "reasoning": reasoning, "model": model, "usage": usage_info, "ts": now_ms + 1})
        if len(session["messages"]) > 120:
            session["messages"] = session["messages"][-120:]
        session["updatedAt"] = now_ms + 1
        os.makedirs(GLOBAL_DIR, exist_ok=True)
        tmp = f"{CHAT_HISTORY_FILE}.{os.getpid()}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(hist, f, ensure_ascii=False, indent=2)
        os.replace(tmp, CHAT_HISTORY_FILE)
        record_py_api_usage(model, cfg.get("provider", ""), usage_info)
        return (True, reply, usage_info)
    except urllib.error.HTTPError as e:
        body = ""
        try:
            body = e.read().decode("utf-8", errors="ignore")[:180]
        except Exception:
            pass
        return (False, f"API 错误 ({e.code})：{body}", None)
    except Exception as e:
        return (False, f"连接失败：{e}", None)


def get_root_hwnd(tk_root):
    if sys.platform != "win32":
        return 0
    user32 = ctypes.windll.user32
    hwnd = tk_root.winfo_id()
    GA_ROOT = 2
    root_h = user32.GetAncestor(hwnd, GA_ROOT)
    return root_h or hwnd


def get_monitor_work_area_and_dpi(px=None, py=None):
    """Return ((left, top, right, bottom), dpi_scale) in physical pixels for the monitor containing (px, py) or primary."""
    if sys.platform == "win32":
        try:
            user32 = ctypes.windll.user32
            class MONITORINFO(ctypes.Structure):
                _fields_ = [
                    ("cbSize", wt.DWORD),
                    ("rcMonitor", wt.RECT),
                    ("rcWork", wt.RECT),
                    ("dwFlags", wt.DWORD),
                ]
            pt = wt.POINT(int(px) if px is not None else 0, int(py) if py is not None else 0)
            MONITOR_DEFAULTTONEAREST = 2
            MONITOR_DEFAULTTOPRIMARY = 1
            hmon = user32.MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST if (px is not None and py is not None) else MONITOR_DEFAULTTOPRIMARY)
            mi = MONITORINFO()
            mi.cbSize = ctypes.sizeof(MONITORINFO)
            if hmon and user32.GetMonitorInfoW(hmon, ctypes.byref(mi)):
                dpi_scale = 1.0
                try:
                    dx, dy = ctypes.c_uint(96), ctypes.c_uint(96)
                    if ctypes.windll.shcore.GetDpiForMonitor(hmon, 0, ctypes.byref(dx), ctypes.byref(dy)) == 0 and dx.value > 0:
                        dpi_scale = dx.value / 96.0
                except Exception:
                    try:
                        dpi_scale = (user32.GetDpiForSystem() or 96) / 96.0
                    except Exception:
                        dpi_scale = 1.0
                r = mi.rcWork
                if (r.right - r.left) >= 320 and (r.bottom - r.top) >= 240:
                    return ((r.left, r.top, r.right, r.bottom), dpi_scale)
        except Exception:
            pass
    return ((0, 0, 1920, 1040), 1.0)


def clamp_window_to_monitor_by_title(title_substr, target_x, target_y, target_w, target_h, work_rect):
    """Find newly spawned Edge/Chrome quick-chat HWND and guarantee it sits 100% inside visible work_rect."""
    if sys.platform != "win32":
        return False
    user32 = ctypes.windll.user32
    wl, wt_y, wr, wb = work_rect
    WNDENUMPROC = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)
    found = []

    def _cb(hwnd, _lp):
        if not user32.IsWindowVisible(hwnd):
            return True
        n = user32.GetWindowTextLengthW(hwnd)
        if n <= 0:
            return True
        buf = ctypes.create_unicode_buffer(n + 1)
        user32.GetWindowTextW(hwnd, buf, n + 1)
        if title_substr in buf.value:
            found.append(hwnd)
        return True

    user32.EnumWindows(WNDENUMPROC(_cb), 0)
    if not found:
        return False
    hwnd = found[0]
    w = min(int(target_w), max(360, wr - wl - 32))
    h = min(int(target_h), max(420, wb - wt_y - 32))
    x = max(wl + 16, min(wr - w - 16, int(target_x)))
    y = max(wt_y + 16, min(wb - h - 16, int(target_y)))
    user32.ShowWindow(hwnd, 9)  # SW_RESTORE
    SWP_SHOWWINDOW = 0x0040
    user32.SetWindowPos(hwnd, wt.HWND(0), x, y, w, h, SWP_SHOWWINDOW)
    try:
        user32.BringWindowToTop(hwnd)
        user32.SetForegroundWindow(hwnd)
    except Exception:
        pass
    return True


class _GdiplusStartupInput(ctypes.Structure):
    _fields_ = [
        ("GdiplusVersion", ctypes.c_uint32),
        ("DebugEventCallback", ctypes.c_void_p),
        ("SuppressBackgroundThread", ctypes.c_int),
        ("SuppressExternalCodecs", ctypes.c_int),
    ]


class _BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [
        ("biSize", wt.DWORD), ("biWidth", wt.LONG), ("biHeight", wt.LONG),
        ("biPlanes", wt.WORD), ("biBitCount", wt.WORD), ("biCompression", wt.DWORD),
        ("biSizeImage", wt.DWORD), ("biXPelsPerMeter", wt.LONG), ("biYPelsPerMeter", wt.LONG),
        ("biClrUsed", wt.DWORD), ("biClrImportant", wt.DWORD),
    ]


class _BLENDFUNCTION(ctypes.Structure):
    _fields_ = [
        ("BlendOp", ctypes.c_ubyte),
        ("BlendFlags", ctypes.c_ubyte),
        ("SourceConstantAlpha", ctypes.c_ubyte),
        ("AlphaFormat", ctypes.c_ubyte),
    ]


class _RectF(ctypes.Structure):
    _fields_ = [("X", ctypes.c_float), ("Y", ctypes.c_float), ("Width", ctypes.c_float), ("Height", ctypes.c_float)]


class _PointF(ctypes.Structure):
    _fields_ = [("X", ctypes.c_float), ("Y", ctypes.c_float)]


_GDIP_EMOJI_MAP = {
    "🎵": "♪", "🎶": "♫", "🎧": "♪", "🎤": "♪", "💿": "♪", "🎼": "♫",
    "💃": "♫", "✨": "★", "🌟": "★", "⭐": "★", "💫": "✦", "🪄": "★",
    "🪙": "币", "💗": "♡", "❤️": "♡", "💕": "♡", "💤": "Zzz",
    "📍": "◎", "💬": "·", "🔓": "·", "📁": "·", "🔊": "♪", "🔇": "×",
    "🌧️": "·", "🔥": "·", "🌌": "★", "💻": "·", "🎮": "·", "🍿": "·",
    "📖": "·", "🔍": "·", "😳": "♡", "🥱": "Zzz", "💢": "!", "🎉": "★",
    "🎁": "★", "🍚": "·", "🐟": "·", "🍓": "·", "🧋": "·", "🍰": "·",
    "🍣": "·", "💼": "·", "⚡": "·", "☀️": "★", "🚶": "·", "👾": "·",
    "🦊": "·", "🌈": "★", "⏮": "|<", "⏭": ">|", "⏯": ">||", "⏸": "||", "▶": ">",
}


def _gdip_safe_text(text: str) -> str:
    """Replace supplementary-plane / unsupported GDI+ emoji with crisp BMP glyphs so Microsoft YaHei UI NEVER draws □ tofu!"""
    s = str(text or "")
    for k, v in _GDIP_EMOJI_MAP.items():
        if k in s:
            s = s.replace(k, v)
    # Strip any remaining non-BMP codepoints (> U+FFFF) and variation selectors (U+FE0E/FE0F)
    out = []
    for ch in s:
        cp = ord(ch)
        if cp in (0xFE0E, 0xFE0F, 0x200D):
            continue
        if cp > 0xFFFF:
            continue
        if 0x23E9 <= cp <= 0x23FA:
            continue
        out.append(ch)
    return "".join(out).strip()


class Win32GdipLayeredRenderer:
    """True 8-bit per-pixel anti-aliased Win32 UpdateLayeredWindow renderer using stock Windows GDI+ (zero jaggies!)."""

    PIXEL_FORMAT_32BPP_PARGB = 0x000E200B

    def __init__(self):
        self.ok = False
        self.token = ctypes.c_void_p()
        self.gdiplus = None
        self.gdi32 = None
        self.user32 = None
        self.hdc_scr = None
        self.hdc_mem = None
        self.hbmp = None
        self.old_bmp = None
        self.gdip_bmp = None
        self.w = 0
        self.h = 0
        self.images = {}       # path -> GpBitmap*
        self.scaled_images = {}  # (path, size) -> pre-scaled GpBitmap* for 60fps zero-lag blitting!
        self.font_family = None
        self.font_bubble = None
        self.font_fx = None
        self.str_fmt = None
        self.str_fmt_fx = None
        if sys.platform != "win32":
            return
        try:
            self.gdiplus = ctypes.windll.gdiplus
            self.gdi32 = ctypes.windll.gdi32
            self.user32 = ctypes.windll.user32
            si = _GdiplusStartupInput(1, None, 0, 0)
            if self.gdiplus.GdiplusStartup(ctypes.byref(self.token), ctypes.byref(si), None) != 0:
                return
            self.hdc_scr = self.user32.GetDC(0)
            self.hdc_mem = self.gdi32.CreateCompatibleDC(self.hdc_scr)
            self._init_fonts()
            self.ok = True
        except Exception:
            self.ok = False

    def _init_fonts(self):
        gp = self.gdiplus
        _, dpi_scale = get_monitor_work_area_and_dpi(None, None)
        self.dpi_scale = max(1.0, min(2.5, float(dpi_scale)))
        ff = ctypes.c_void_p()
        for fname in ("Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", "Arial"):
            if gp.GdipCreateFontFamilyFromName(ctypes.c_wchar_p(fname), None, ctypes.byref(ff)) == 0 and ff.value:
                self.font_family = ff
                break
        if self.font_family:
            f1 = ctypes.c_void_p()
            # FontStyleBold = 1, UnitPixel = 2, scaled to monitor DPI for crisp 4K readability!
            if gp.GdipCreateFont(self.font_family, ctypes.c_float(round(12.5 * self.dpi_scale, 1)), 1, 2, ctypes.byref(f1)) == 0:
                self.font_bubble = f1
            f2 = ctypes.c_void_p()
            if gp.GdipCreateFont(self.font_family, ctypes.c_float(round(16.0 * self.dpi_scale, 1)), 1, 2, ctypes.byref(f2)) == 0:
                self.font_fx = f2
        sf = ctypes.c_void_p()
        if gp.GdipCreateStringFormat(0, 0, ctypes.byref(sf)) == 0:
            gp.GdipSetStringFormatAlign(sf, 1)       # Center
            gp.GdipSetStringFormatLineAlign(sf, 1)   # Middle
            self.str_fmt = sf
        sf2 = ctypes.c_void_p()
        if gp.GdipCreateStringFormat(0, 0, ctypes.byref(sf2)) == 0:
            gp.GdipSetStringFormatAlign(sf2, 1)
            gp.GdipSetStringFormatLineAlign(sf2, 1)
            self.str_fmt_fx = sf2

    def attach_hwnd(self, hwnd):
        if not self.ok or not hwnd:
            return False
        GWL_EXSTYLE = -20
        WS_EX_LAYERED = 0x00080000
        ex = self.user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        if not (ex & WS_EX_LAYERED):
            self.user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED)
        return True

    def ensure_surface(self, w, h):
        w, h = max(32, int(w)), max(32, int(h))
        if self.w == w and self.h == h and self.hbmp and self.gdip_bmp:
            return True
        self._release_surface()
        bmi = _BITMAPINFOHEADER()
        bmi.biSize = ctypes.sizeof(_BITMAPINFOHEADER)
        bmi.biWidth = w
        bmi.biHeight = -h  # top-down DIB
        bmi.biPlanes = 1
        bmi.biBitCount = 32
        bmi.biCompression = 0
        bits = ctypes.c_void_p()
        hbmp = self.gdi32.CreateDIBSection(self.hdc_mem, ctypes.byref(bmi), 0, ctypes.byref(bits), None, 0)
        if not hbmp or not bits.value:
            return False
        old = self.gdi32.SelectObject(self.hdc_mem, hbmp)
        gbmp = ctypes.c_void_p()
        st = self.gdiplus.GdipCreateBitmapFromScan0(w, h, w * 4, self.PIXEL_FORMAT_32BPP_PARGB, bits, ctypes.byref(gbmp))
        if st != 0 or not gbmp.value:
            self.gdi32.SelectObject(self.hdc_mem, old)
            self.gdi32.DeleteObject(hbmp)
            return False
        self.hbmp = hbmp
        self.old_bmp = old
        self.gdip_bmp = gbmp
        self.w = w
        self.h = h
        return True

    def _release_surface(self):
        if self.gdip_bmp:
            try:
                self.gdiplus.GdipDisposeImage(self.gdip_bmp)
            except Exception:
                pass
            self.gdip_bmp = None
        if self.hbmp:
            try:
                if self.old_bmp:
                    self.gdi32.SelectObject(self.hdc_mem, self.old_bmp)
                self.gdi32.DeleteObject(self.hbmp)
            except Exception:
                pass
            self.hbmp = None
            self.old_bmp = None
        self.w = 0
        self.h = 0

    def load_image(self, path):
        if not self.ok or not path or not os.path.exists(path):
            return None
        if path in self.images:
            return self.images[path]
        img = ctypes.c_void_p()
        if self.gdiplus.GdipCreateBitmapFromFile(ctypes.c_wchar_p(path), ctypes.byref(img)) == 0 and img.value:
            self.images[path] = img
            return img
        return None

    def get_composed_sprite(self, sprite_path, outfit_path, size, is_sleep=False):
        """Pre-scale & pre-composite (sprite + outfit) ONCE with HighQualityBicubic -> 1 fast blit per 60fps frame (~4ms even at 420px!)."""
        if not self.ok or not sprite_path:
            return None
        sz = max(32, int(round(size)))
        key = (sprite_path, outfit_path or "", sz, bool(is_sleep))
        if key in self.scaled_images:
            return self.scaled_images[key]
        sp_src = self.load_image(sprite_path)
        if not sp_src:
            return None
        out_src = self.load_image(outfit_path) if outfit_path else None
        gp = self.gdiplus
        dst = ctypes.c_void_p()
        if gp.GdipCreateBitmapFromScan0(sz, sz, 0, self.PIXEL_FORMAT_32BPP_PARGB, None, ctypes.byref(dst)) != 0 or not dst.value:
            return sp_src
        g = ctypes.c_void_p()
        if gp.GdipGetImageGraphicsContext(dst, ctypes.byref(g)) == 0:
            try:
                gp.GdipGraphicsClear(g, ctypes.c_uint32(0))
                gp.GdipSetSmoothingMode(g, 4)
                gp.GdipSetPixelOffsetMode(g, 4)
                # HighQualityBicubic ONCE onto exact target size (sharp for BOTH 768px original AND 6x-preupscaled 768px pixel!)
                gp.GdipSetInterpolationMode(g, 7)
                is_back_outfit = bool(out_src and outfit_path and "angel_wings" in os.path.basename(outfit_path).lower())
                if is_back_outfit:
                    gp.GdipDrawImageRect(g, out_src, ctypes.c_float(0.0), ctypes.c_float(0.0), ctypes.c_float(sz), ctypes.c_float(sz))
                gp.GdipDrawImageRect(g, sp_src, ctypes.c_float(0.0), ctypes.c_float(0.0), ctypes.c_float(sz), ctypes.c_float(sz))
                if out_src and not is_back_outfit:
                    if is_sleep:
                        gp.GdipTranslateWorldTransform(g, ctypes.c_float(sz * 0.512), ctypes.c_float(sz * 0.59), 0)
                        gp.GdipRotateWorldTransform(g, ctypes.c_float(-11.0), 0)
                        gp.GdipScaleWorldTransform(g, ctypes.c_float(0.92), ctypes.c_float(0.92), 0)
                        gp.GdipDrawImageRect(g, out_src, ctypes.c_float(-sz / 2.0), ctypes.c_float(-sz / 2.0), ctypes.c_float(sz), ctypes.c_float(sz))
                        gp.GdipResetWorldTransform(g)
                    else:
                        gp.GdipDrawImageRect(g, out_src, ctypes.c_float(0.0), ctypes.c_float(0.0), ctypes.c_float(sz), ctypes.c_float(sz))
            finally:
                gp.GdipDeleteGraphics(g)
            if len(self.scaled_images) > 48:
                for old_bmp in self.scaled_images.values():
                    try:
                        gp.GdipDisposeImage(old_bmp)
                    except Exception:
                        pass
                self.scaled_images.clear()
            self.scaled_images[key] = dst
            return dst
        try:
            gp.GdipDisposeImage(dst)
        except Exception:
            pass
        return sp_src

    def get_scaled_image(self, path, size):
        return self.get_composed_sprite(path, "", size, False)

    def clear_image_cache(self):
        for img in self.scaled_images.values():
            try:
                self.gdiplus.GdipDisposeImage(img)
            except Exception:
                pass
        self.scaled_images.clear()
        for img in self.images.values():
            try:
                self.gdiplus.GdipDisposeImage(img)
            except Exception:
                pass
        self.images.clear()

    def _add_round_rect(self, gp, path, x, y, w, h, r):
        d = min(r * 2.0, w, h)
        gp.GdipAddPathArc(path, ctypes.c_float(x), ctypes.c_float(y), ctypes.c_float(d), ctypes.c_float(d), ctypes.c_float(180), ctypes.c_float(90))
        gp.GdipAddPathArc(path, ctypes.c_float(x + w - d), ctypes.c_float(y), ctypes.c_float(d), ctypes.c_float(d), ctypes.c_float(270), ctypes.c_float(90))
        gp.GdipAddPathArc(path, ctypes.c_float(x + w - d), ctypes.c_float(y + h - d), ctypes.c_float(d), ctypes.c_float(d), ctypes.c_float(0), ctypes.c_float(90))
        gp.GdipAddPathArc(path, ctypes.c_float(x), ctypes.c_float(y + h - d), ctypes.c_float(d), ctypes.c_float(d), ctypes.c_float(90), ctypes.c_float(90))
        gp.GdipClosePathFigure(path)

    def _draw_dock_vector_icon(self, gp, g, bid, cx, cy, sz, color_argb, playing=False):
        """Draw ultra-crisp anti-aliased vector media icons via GDI+ (100% immune to font tofu □!)."""
        br = ctypes.c_void_p()
        if gp.GdipCreateSolidFill(ctypes.c_uint32(color_argb), ctypes.byref(br)) != 0:
            return
        try:
            r = sz * 0.46
            if bid == "prev":
                bar_w = max(2.2, sz * 0.16)
                gp.GdipFillRectangle(g, br, ctypes.c_float(cx - r), ctypes.c_float(cy - r), ctypes.c_float(bar_w), ctypes.c_float(r * 2.0))
                pts = (_PointF * 3)(
                    _PointF(cx - r + bar_w + 1.0, cy),
                    _PointF(cx + r, cy - r),
                    _PointF(cx + r, cy + r),
                )
                gp.GdipFillPolygon(g, br, pts, 3, 0)
            elif bid == "next":
                bar_w = max(2.2, sz * 0.16)
                pts = (_PointF * 3)(
                    _PointF(cx - r, cy - r),
                    _PointF(cx - r, cy + r),
                    _PointF(cx + r - bar_w - 1.0, cy),
                )
                gp.GdipFillPolygon(g, br, pts, 3, 0)
                gp.GdipFillRectangle(g, br, ctypes.c_float(cx + r - bar_w), ctypes.c_float(cy - r), ctypes.c_float(bar_w), ctypes.c_float(r * 2.0))
            elif bid == "playpause":
                if playing:
                    bw = max(2.6, sz * 0.22)
                    gap = max(2.2, sz * 0.18)
                    gp.GdipFillRectangle(g, br, ctypes.c_float(cx - gap * 0.5 - bw), ctypes.c_float(cy - r), ctypes.c_float(bw), ctypes.c_float(r * 2.0))
                    gp.GdipFillRectangle(g, br, ctypes.c_float(cx + gap * 0.5), ctypes.c_float(cy - r), ctypes.c_float(bw), ctypes.c_float(r * 2.0))
                else:
                    pts = (_PointF * 3)(
                        _PointF(cx - r * 0.72, cy - r),
                        _PointF(cx - r * 0.72, cy + r),
                        _PointF(cx + r * 0.95, cy),
                    )
                    gp.GdipFillPolygon(g, br, pts, 3, 0)
        finally:
            gp.GdipDeleteBrush(br)

    def render(self, hwnd, win_x, win_y, w, h, sprite_path, outfit_path, size, cx, sy,
               jump_y=0.0, rot_deg=0.0, scale_x=1.0, scale_y=1.0, facing=1.0,
               is_pixel=False, is_sleep=False, bubble_text="", bubble_bottom=94,
               particles=None, master_alpha=1.0, music_dock=None):
        if not self.ok or not hwnd:
            return False
        if not self.ensure_surface(w, h):
            return False
        gp = self.gdiplus
        g = ctypes.c_void_p()
        if gp.GdipGetImageGraphicsContext(self.gdip_bmp, ctypes.byref(g)) != 0:
            return False
        try:
            gp.GdipGraphicsClear(g, ctypes.c_uint32(0))
            gp.GdipSetSmoothingMode(g, 4)        # SmoothingModeHighQuality
            gp.GdipSetPixelOffsetMode(g, 4)      # PixelOffsetModeHighQuality
            gp.GdipSetTextRenderingHint(g, 4)    # TextRenderingHintAntiAlias (writes true 8-bit alpha!)

            # 1. Soft dynamic contact shadow under feet (shrinks smoothly as she hops!)
            lift = max(0.35, min(1.0, 1.0 - max(0.0, jump_y) / 90.0))
            sh_w = size * 0.48 * lift
            sh_h = max(7.0, size * 0.085 * lift)
            sh_alpha = int(48 * lift)
            sh_brush = ctypes.c_void_p()
            if gp.GdipCreateSolidFill(ctypes.c_uint32((sh_alpha << 24) | 0x2D1E5A), ctypes.byref(sh_brush)) == 0:
                gp.GdipFillEllipse(g, sh_brush, ctypes.c_float(cx - sh_w / 2.0), ctypes.c_float(sy - sh_h * 0.72), ctypes.c_float(sh_w), ctypes.c_float(sh_h))
                gp.GdipDeleteBrush(sh_brush)

            # 2. Pre-composited (Sprite + Outfit) single fast Bilinear blit (already HQBicubic-scaled to exact size!)
            gp.GdipSetInterpolationMode(g, 3)  # Bilinear on 1:1 pre-scaled bitmap -> ~4ms/frame even at 420px!
            comp_img = self.get_composed_sprite(sprite_path, outfit_path, size, is_sleep)
            if comp_img:
                gp.GdipTranslateWorldTransform(g, ctypes.c_float(cx), ctypes.c_float(sy - jump_y), 0)
                if abs(rot_deg) > 0.05:
                    gp.GdipRotateWorldTransform(g, ctypes.c_float(rot_deg), 0)
                sx_eff = float(facing) * float(scale_x)
                sy_eff = float(scale_y)
                if abs(sx_eff - 1.0) > 0.002 or abs(sy_eff - 1.0) > 0.002:
                    gp.GdipScaleWorldTransform(g, ctypes.c_float(sx_eff), ctypes.c_float(sy_eff), 0)
                gp.GdipDrawImageRect(g, comp_img, ctypes.c_float(-size / 2.0), ctypes.c_float(-size), ctypes.c_float(size), ctypes.c_float(size))
                gp.GdipResetWorldTransform(g)

            # 3. Floating Expressive Particles (hearts / stars / music notes / footprints!)
            if particles and self.font_fx and self.str_fmt_fx:
                for p in particles:
                    pa = max(0, min(255, int(p["alpha"] * 255)))
                    if pa < 6:
                        continue
                    col = (pa << 24) | (p.get("rgb", 0x7C3AED) & 0xFFFFFF)
                    br = ctypes.c_void_p()
                    if gp.GdipCreateSolidFill(ctypes.c_uint32(col), ctypes.byref(br)) == 0:
                        rf = _RectF(float(p["x"] - 16), float(p["y"] - 14), 32.0, 28.0)
                        gp.GdipDrawString(g, ctypes.c_wchar_p(p["ch"]), -1, self.font_fx, ctypes.byref(rf), self.str_fmt_fx, br)
                        gp.GdipDeleteBrush(br)

            # 4. Sleek Hover Music Switcher Pill directly ABOVE the floating pet (clickable ⏮ / ⏯ / ⏭ / 🎵 / 💃!)
            eff_bubble_bottom = bubble_bottom
            if music_dock and self.font_bubble and self.str_fmt:
                dx0, dy0, dw, dh = music_dock["box"]
                eff_bubble_bottom = min(eff_bubble_bottom, int(dy0 - 6 * self.dpi_scale))
                rad = dh / 2.0
                p_dsh = ctypes.c_void_p()
                if gp.GdipCreatePath(0, ctypes.byref(p_dsh)) == 0:
                    self._add_round_rect(gp, p_dsh, dx0, dy0 + 2.0, dw, dh, rad)
                    b_dsh = ctypes.c_void_p()
                    if gp.GdipCreateSolidFill(ctypes.c_uint32(0x342B1D52), ctypes.byref(b_dsh)) == 0:
                        gp.GdipFillPath(g, b_dsh, p_dsh)
                        gp.GdipDeleteBrush(b_dsh)
                    gp.GdipDeletePath(p_dsh)
                p_dbg = ctypes.c_void_p()
                if gp.GdipCreatePath(0, ctypes.byref(p_dbg)) == 0:
                    self._add_round_rect(gp, p_dbg, dx0, dy0, dw, dh, rad)
                    b_dfill = ctypes.c_void_p()
                    if gp.GdipCreateSolidFill(ctypes.c_uint32(0xF4FCF8FF), ctypes.byref(b_dfill)) == 0:
                        gp.GdipFillPath(g, b_dfill, p_dbg)
                        gp.GdipDeleteBrush(b_dfill)
                    dpen = ctypes.c_void_p()
                    if gp.GdipCreatePen1(ctypes.c_uint32(0xDD7C3AED), ctypes.c_float(1.5), 2, ctypes.byref(dpen)) == 0:
                        gp.GdipDrawPath(g, dpen, p_dbg)
                        gp.GdipDeletePen(dpen)
                    gp.GdipDeletePath(p_dbg)
                hov_id = music_dock.get("hover", "")
                for bid, lbl, bx0, by0, bx1, by1 in music_dock.get("buttons", []):
                    is_h = (bid == hov_id)
                    if is_h:
                        p_bh = ctypes.c_void_p()
                        if gp.GdipCreatePath(0, ctypes.byref(p_bh)) == 0:
                            self._add_round_rect(gp, p_bh, bx0 + 1.5, by0 + 2.0, max(8.0, bx1 - bx0 - 3.0), max(8.0, by1 - by0 - 4.0), max(6.0, (by1 - by0 - 4.0) / 2.0))
                            b_bh = ctypes.c_void_p()
                            if gp.GdipCreateSolidFill(ctypes.c_uint32(0xE87C3AED), ctypes.byref(b_bh)) == 0:
                                gp.GdipFillPath(g, b_bh, p_bh)
                                gp.GdipDeleteBrush(b_bh)
                            gp.GdipDeletePath(p_bh)
                    col_bt = 0xFFFFFFFF if is_h else (0xFF7C3AED if bid == "playpause" and music_dock.get("playing") else 0xFF3B2866)
                    if bid in ("prev", "playpause", "next"):
                        self._draw_dock_vector_icon(
                            gp, g, bid,
                            (bx0 + bx1) / 2.0, (by0 + by1) / 2.0,
                            min(bx1 - bx0, by1 - by0) * 0.44,
                            col_bt,
                            playing=bool(music_dock.get("playing")),
                        )
                    else:
                        b_bt = ctypes.c_void_p()
                        if gp.GdipCreateSolidFill(ctypes.c_uint32(col_bt), ctypes.byref(b_bt)) == 0:
                            brf = _RectF(float(bx0), float(by0), float(bx1 - bx0), float(by1 - by0))
                            gp.GdipDrawString(g, ctypes.c_wchar_p(_gdip_safe_text(lbl)), -1, self.font_bubble, ctypes.byref(brf), self.str_fmt, b_bt)
                            gp.GdipDeleteBrush(b_bt)

            # 5. Crisp Anti-Aliased Rounded Speech Bubble
            safe_bubble = _gdip_safe_text(bubble_text) if bubble_text else ""
            if safe_bubble and self.font_bubble and self.str_fmt:
                max_bw = float(max(130, w - 24))
                lay = _RectF(0.0, 0.0, max_bw - 18.0, float(max(44, eff_bubble_bottom - 12)))
                bnd = _RectF(0.0, 0.0, 0.0, 0.0)
                gp.GdipMeasureString(g, ctypes.c_wchar_p(safe_bubble), -1, self.font_bubble, ctypes.byref(lay), self.str_fmt, ctypes.byref(bnd), None, None)
                bw = min(max_bw, max(64.0, bnd.Width + 22.0))
                bh = min(float(max(40, eff_bubble_bottom - 8)), max(28.0, bnd.Height + 13.0))
                bx = max(8.0, min(float(w) - bw - 8.0, cx - bw / 2.0))
                by = max(6.0, float(eff_bubble_bottom) - bh)

                # Soft shadow
                p_sh = ctypes.c_void_p()
                if gp.GdipCreatePath(0, ctypes.byref(p_sh)) == 0:
                    self._add_round_rect(gp, p_sh, bx, by + 2.5, bw, bh, 11.0)
                    b_sh = ctypes.c_void_p()
                    if gp.GdipCreateSolidFill(ctypes.c_uint32(0x2A2B1D52), ctypes.byref(b_sh)) == 0:
                        gp.GdipFillPath(g, b_sh, p_sh)
                        gp.GdipDeleteBrush(b_sh)
                    gp.GdipDeletePath(p_sh)

                # Bubble body + lavender border
                p_bg = ctypes.c_void_p()
                if gp.GdipCreatePath(0, ctypes.byref(p_bg)) == 0:
                    self._add_round_rect(gp, p_bg, bx, by, bw, bh, 11.0)
                    b_fill = ctypes.c_void_p()
                    if gp.GdipCreateSolidFill(ctypes.c_uint32(0xF6FCF8FF), ctypes.byref(b_fill)) == 0:
                        gp.GdipFillPath(g, b_fill, p_bg)
                        gp.GdipDeleteBrush(b_fill)
                    pen = ctypes.c_void_p()
                    if gp.GdipCreatePen1(ctypes.c_uint32(0xCC8B78C8), ctypes.c_float(1.4), 2, ctypes.byref(pen)) == 0:
                        gp.GdipDrawPath(g, pen, p_bg)
                        gp.GdipDeletePen(pen)
                    gp.GdipDeletePath(p_bg)

                # Bubble text
                b_txt = ctypes.c_void_p()
                if gp.GdipCreateSolidFill(ctypes.c_uint32(0xFF272142), ctypes.byref(b_txt)) == 0:
                    tr = _RectF(bx + 8.0, by + 4.0, bw - 16.0, bh - 8.0)
                    gp.GdipDrawString(g, ctypes.c_wchar_p(safe_bubble), -1, self.font_bubble, ctypes.byref(tr), self.str_fmt, b_txt)
                    gp.GdipDeleteBrush(b_txt)
        finally:
            gp.GdipDeleteGraphics(g)

        pt_dst = wt.POINT(int(win_x), int(win_y))
        sz = wt.SIZE(int(w), int(h))
        pt_src = wt.POINT(0, 0)
        blend = _BLENDFUNCTION(0, 0, max(30, min(255, int(master_alpha * 255))), 1)  # AC_SRC_OVER=0, AC_SRC_ALPHA=1
        ULW_ALPHA = 2
        ok = self.user32.UpdateLayeredWindow(hwnd, 0, ctypes.byref(pt_dst), ctypes.byref(sz), self.hdc_mem, ctypes.byref(pt_src), 0, ctypes.byref(blend), ULW_ALPHA)
        return bool(ok)

    def shutdown(self):
        self.clear_image_cache()
        self._release_surface()
        if self.gdiplus:
            for obj, fn in (
                (self.font_bubble, "GdipDeleteFont"),
                (self.font_fx, "GdipDeleteFont"),
                (self.font_family, "GdipDeleteFontFamily"),
                (self.str_fmt, "GdipDeleteStringFormat"),
                (self.str_fmt_fx, "GdipDeleteStringFormat"),
            ):
                if obj:
                    try:
                        getattr(self.gdiplus, fn)(obj)
                    except Exception:
                        pass
            if self.token.value:
                try:
                    self.gdiplus.GdiplusShutdown(self.token)
                except Exception:
                    pass
        if self.hdc_mem:
            try:
                self.gdi32.DeleteDC(self.hdc_mem)
            except Exception:
                pass
        if self.hdc_scr:
            try:
                self.user32.ReleaseDC(0, self.hdc_scr)
            except Exception:
                pass


def get_virtual_screen_bounds(tk_root):
    """Return (vx, vy, vw, vh) covering all monitors on Windows so multi-monitor/HiDPI never clips the pet off-screen."""
    if sys.platform == "win32":
        try:
            u = ctypes.windll.user32
            vx = u.GetSystemMetrics(76)  # SM_XVIRTUALSCREEN
            vy = u.GetSystemMetrics(77)  # SM_YVIRTUALSCREEN
            vw = u.GetSystemMetrics(78)  # SM_CXVIRTUALSCREEN
            vh = u.GetSystemMetrics(79)  # SM_CYVIRTUALSCREEN
            if vw > 200 and vh > 200:
                return (vx, vy, vw, vh)
        except Exception:
            pass
    return (0, 0, tk_root.winfo_screenwidth(), tk_root.winfo_screenheight())


def force_win32_activate(tk_root):
    """Force true Win32 foreground + keyboard/IME input activation (critical when spawned from an overrideredirect pet!)."""
    if sys.platform != "win32":
        try:
            tk_root.focus_force()
        except Exception:
            pass
        return
    try:
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        tk_root.update_idletasks()
        hwnd = get_root_hwnd(tk_root)
        if not hwnd:
            return
        fg = user32.GetForegroundWindow()
        cur_tid = kernel32.GetCurrentThreadId()
        fg_tid = user32.GetWindowThreadProcessId(fg, None) if fg else 0
        attached = False
        if fg_tid and fg_tid != cur_tid:
            attached = bool(user32.AttachThreadInput(fg_tid, cur_tid, True))
        try:
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
            user32.BringWindowToTop(hwnd)
            user32.SetForegroundWindow(hwnd)
            user32.SetActiveWindow(hwnd)
            user32.SetFocus(hwnd)
        finally:
            if attached:
                user32.AttachThreadInput(fg_tid, cur_tid, False)
    except Exception:
        pass


def get_quick_chat_pid():
    try:
        if os.path.exists(QUICK_CHAT_PID_FILE):
            return int(open(QUICK_CHAT_PID_FILE, "r", encoding="utf-8").read().strip() or "0")
    except Exception:
        pass
    return 0


def pin_above_window(my_hwnd, target_hwnd, make_topmost=False):
    """Keep floating pet cleanly layered directly above Antigravity without EVER slipping behind it."""
    if sys.platform != "win32" or not my_hwnd:
        return
    user32 = ctypes.windll.user32
    SWP_NOMOVE = 0x0002
    SWP_NOSIZE = 0x0001
    SWP_NOACTIVATE = 0x0010
    SWP_SHOWWINDOW = 0x0040
    GWL_EXSTYLE = -20
    WS_EX_TOPMOST = 0x00000008
    flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW
    HWND_TOPMOST = wt.HWND(-1)
    HWND_NOTOPMOST = wt.HWND(-2)
    HWND_TOP = wt.HWND(0)

    if make_topmost:
        user32.SetWindowPos(my_hwnd, HWND_TOPMOST, 0, 0, 0, 0, flags)
        return

    # Remove topmost first, then find the nearest NON-TOPMOST sibling above target_hwnd!
    # Skipping WS_EX_TOPMOST siblings prevents SetWindowPos from failing and sinking us behind Antigravity.
    user32.SetWindowPos(my_hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, flags)
    if target_hwnd:
        GW_HWNDPREV = 3
        prev_hwnd = user32.GetWindow(target_hwnd, GW_HWNDPREV)
        steps = 0
        while prev_hwnd and steps < 64:
            if prev_hwnd == my_hwnd:
                return
            ex = user32.GetWindowLongW(prev_hwnd, GWL_EXSTYLE)
            if not (ex & WS_EX_TOPMOST):
                break
            prev_hwnd = user32.GetWindow(prev_hwnd, GW_HWNDPREV)
            steps += 1
        insert_after = wt.HWND(prev_hwnd) if (prev_hwnd and steps < 64) else HWND_TOP
        user32.SetWindowPos(my_hwnd, insert_after, 0, 0, 0, 0, flags)


def is_hwnd_antigravity_or_self(hwnd, my_hwnd):
    if not hwnd:
        return False
    if hwnd == my_hwnd:
        return True
    if sys.platform != "win32":
        return False
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    pid = wt.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    if not pid.value:
        return False
    if pid.value == os.getpid():
        return True
    qc_pid = get_quick_chat_pid()
    if qc_pid and pid.value == qc_pid:
        return True
    h = kernel32.OpenProcess(0x1000, False, pid.value)
    if not h:
        return False
    buf = ctypes.create_unicode_buffer(512)
    sz = wt.DWORD(512)
    ok = kernel32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(sz))
    kernel32.CloseHandle(h)
    return bool(ok and os.path.basename(buf.value).lower() in (
        "antigravity.exe", "textinputhost.exe", "ctfmon.exe", "deepseek-harness.exe", "dsh.exe"
    ))


def find_antigravity_window():
    """Return (hwnd, (left, top, right, bottom), dpi_scale, is_iconic, fg_hwnd) for the real main Antigravity.exe window."""
    if sys.platform != "win32":
        return None
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    dwmapi = ctypes.windll.dwmapi
    fg_hwnd = user32.GetForegroundWindow()
    GWL_EXSTYLE = -20
    WS_EX_TOOLWINDOW = 0x00000080
    DWMWA_CLOAKED = 14
    candidates = []

    WNDENUMPROC = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)

    def _cb(hwnd, _lp):
        if not user32.IsWindowVisible(hwnd):
            return True
        ex = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        if ex & WS_EX_TOOLWINDOW:
            return True
        cloaked = wt.DWORD(0)
        try:
            if dwmapi.DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, ctypes.byref(cloaked), ctypes.sizeof(cloaked)) == 0 and cloaked.value:
                return True
        except Exception:
            pass
        pid = wt.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if not pid.value:
            return True
        h = kernel32.OpenProcess(0x1000, False, pid.value)
        if not h:
            return True
        buf = ctypes.create_unicode_buffer(512)
        sz = wt.DWORD(512)
        ok = kernel32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(sz))
        kernel32.CloseHandle(h)
        if ok and os.path.basename(buf.value).lower() == "antigravity.exe":
            iconic = bool(user32.IsIconic(hwnd))
            r = wt.RECT()
            if dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(r), ctypes.sizeof(r)) != 0:
                user32.GetWindowRect(hwnd, ctypes.byref(r))
            w = r.right - r.left
            h_px = r.bottom - r.top
            if (w >= 480 and h_px >= 340) or iconic:
                try:
                    dpi = user32.GetDpiForWindow(hwnd) or 96
                except Exception:
                    dpi = 96
                is_fg = (hwnd == fg_hwnd)
                # Strongly prefer non-iconic real main windows over transient/minimized helpers
                candidates.append((0 if iconic else 1, 1 if is_fg else 0, w * h_px, hwnd, (r.left, r.top, r.right, r.bottom), dpi / 96.0, iconic))
        return True

    user32.EnumWindows(WNDENUMPROC(_cb), 0)
    if not candidates:
        return None
    candidates.sort(key=lambda x: (x[0], x[1], x[2]), reverse=True)
    _, _, _, hwnd, rect, scale, iconic = candidates[0]
    return (hwnd, rect, scale, iconic, fg_hwnd)


class FloatingGeminiPet:
    def __init__(self, initial_anchor=None):
        os.makedirs(GLOBAL_DIR, exist_ok=True)
        # Apply requested CLI anchor before launching
        if initial_anchor in ("corner_br", "composer_top", "free"):
            save_global_state(lambda s: s.setdefault("floating", dict(DEFAULT_FLOATING)).update({
                "enabled": True,
                "anchor": initial_anchor,
            }))

        # Single-instance check: if another floating pet is already alive, just let it pick up the updated JSON!
        try:
            if os.path.exists(PID_FILE):
                old_pid = int(open(PID_FILE, "r", encoding="utf-8").read().strip() or "0")
                if is_pid_alive(old_pid):
                    sys.exit(0)
        except Exception:
            pass
        with open(PID_FILE, "w", encoding="utf-8") as f:
            f.write(str(os.getpid()))
        try:
            with open(RUNTIME_FILE, "w", encoding="utf-8") as rf:
                json.dump({"pid": os.getpid(), "version": FLOATING_PET_VERSION, "startedAt": int(time.time() * 1000)}, rf)
        except Exception:
            pass

        self.root = tk.Tk()
        self.root.title("Starlight Gemini Pet")
        self.root.overrideredirect(True)
        self.root.wm_attributes("-topmost", True)

        # True 8-bit anti-aliased Win32 GDI+ layered window renderer (zero 1-bit jagged edges!)
        self.gdip = Win32GdipLayeredRenderer()
        self.use_gdip = bool(self.gdip.ok)
        if not self.use_gdip:
            self.root.wm_attributes("-transparentcolor", TRANS_COLOR)
            self.root.configure(bg=TRANS_COLOR)
        else:
            self.root.configure(bg="#000000")

        self.st = load_global_state()
        self.last_mtime = os.path.getmtime(STATE_FILE) if os.path.exists(STATE_FILE) else 0.0
        fl = self.st["floating"]

        self.anchor = fl.get("anchor", "corner_br")
        self.size = self._snap_size(fl.get("size", 175))
        self.alpha = max(0.45, min(1.0, float(fl.get("alpha", 1.0))))
        self.follow_ag = bool(fl.get("followAntigravity", True))
        self.sprite_style = "pixel" if self.st.get("spriteStyle") == "pixel" else "original"
        self.outfit = self.st.get("outfit", "classic")
        if not self.use_gdip:
            self.root.wm_attributes("-alpha", self.alpha)
        self.last_ag_active_ts = time.time()
        self.quick_chat_grace_until = 0.0

        self.pose = "idle"
        self.pose_until = 0.0
        self.sleeping = False
        self.drag_moved = False
        self.dragging = False
        self.drag_sx = 0
        self.drag_sy = 0
        self.win_sx = 0
        self.win_sy = 0
        self.speech_after = None
        self.bubble_text = ""
        self.menu_open = False
        self.chat_win = None
        self.hidden_for_focus = False
        self.active_job = None  # dict(name, remaining, coins, xp)
        self.last_sec_tick = time.time()
        self.last_sync_check = 0.0
        self.last_frame_ts = time.perf_counter()
        self.last_ag_info = None
        ft_init = self.st.get("fieldTimestamps") or {}
        self.local_float_ts = int(ft_init.get("floating") or 0)
        self.local_style_ts = int(ft_init.get("spriteStyle") or 0)
        self.base_x = 100
        self.base_y = 100
        self.cached_bounds = (0, 0, 1920, 1080)
        self.last_geom_size = (0, 0)
        self.next_proactive_at = time.time() + random.uniform(35, 55)
        self.pending_prompt_until = 0.0
        self.sulking = bool(self.st.get("sulking", False))
        self.last_quick_reply_ts = int(self.st.get("lastQuickReplyTs", 0))
        self.consecutive_pokes = 0

        # Rich 2nd-order spring physics + expressive choreography + autonomous patrol AI!
        self.scale_x = 1.0
        self.scale_y = 1.0
        self.sx_v = 0.0
        self.sy_v = 0.0
        self.rot_deg = 0.0
        self.rot_v = 0.0
        self.jump_y = 0.0
        self.jump_vy = 0.0
        self.current_bob = 0.0     # Smoothed vertical bob shared by ALL render calls (zero 1-frame drop/twitch!)
        self.facing = 1.0          # +1 right, -1 left (target facing)
        self.visual_facing = 1.0   # Smoothly interpolated facing for plush turn-around!
        self.anim_mode = ""        # "" | "pat" | "tail" | "poke" | "eat" | "sing" | "magic" | "rps"
        self.anim_until = 0.0
        self.anim_start = 0.0
        self.anim_fx_accum = 0.0
        self.particles = []        # list of {ch, x, y, vx, vy, alpha, life, max_life, rgb}

        self.patrol_mode = False
        self.patrol_offset = 0.0
        self.patrol_dir = 1.0
        self.patrol_state = "walk"  # "walk" | "hop_skip" | "look_around" | "happy_hop"
        self.patrol_state_start = 0.0
        self.patrol_state_until = 0.0
        self.patrol_look_turned = False
        self.patrol_phase = 0.0
        self.patrol_step_fx = 0.0
        self.last_reanchor_check = 0.0
        self.magic_cooldown_until = 0.0
        self.win_x = 100
        self.win_y = 100

        # v6.0 Media, CoreAudio Beat, Scene & 12-Idle-Routine Engine
        self.idle_routine = ""
        self.idle_routine_start = 0.0
        self.idle_routine_until = 0.0
        self.idle_next_trigger = time.time() + random.uniform(7.5, 13.0)
        self.idle_last_name = ""
        self.idle_fx_done = False
        self.last_track_announced = ""
        self.last_scene_seen = "other"
        self.last_scene_remark_t = 0.0
        self.coding_active_sec = 0.0
        self.was_afk_sleeping = False
        self.music_note_accum = 0.0
        self.music_mood_accum = 0.0
        self.music_dance = dict(MUSIC_DANCE_ROUTINES[0])
        self.music_dance_start = time.time()
        self.music_dance_until = time.time() + 6.2
        self.music_phase = 0.0
        self.music_smooth_bpm = 108.0
        self.music_hop_cd = 0.0
        self.music_step_dir = 1.0
        self.music_step_offset = 0.0
        self.hovering = False
        self.music_dock_visible_until = 0.0
        self.dock_hover_btn = ""
        self.dock_pressed_btn = ""
        self.active_ambient = "off"
        self.media_sensor = None
        if MediaSensorService is not None:
            try:
                self.media_sensor = MediaSensorService(
                    data_dir=GLOBAL_DIR,
                    read_prefs_cb=lambda: (self.st.get("preferences") or {"sceneAwareness": True, "musicSync": True}),
                )
                self.media_sensor.start()
            except Exception:
                self.media_sensor = None

        self.canvas = tk.Canvas(self.root, bg=TRANS_COLOR, highlightthickness=0, bd=0)
        self.canvas.pack(fill="both", expand=True)

        self.sprites = {}
        self.outfit_imgs = {}
        self.load_assets(self.size)

        self.img_item = self.canvas.create_image(self.win_width() // 2, self.sprite_bottom_y(), anchor="s", image=self.sprites.get("idle"))
        self.outfit_item = self.canvas.create_image(self.win_width() // 2, self.sprite_bottom_y(), anchor="s", state="hidden")
        self.bubble_bg = self.canvas.create_rectangle(0, 0, 0, 0, fill="#FAF6FA", outline="#8B78C8", width=1, state="hidden")
        self.bubble_txt = self.canvas.create_text(
            self.win_width() // 2, self.bubble_bottom_y(), anchor="s", justify="center", text="", fill="#272142",
            font=("Microsoft YaHei UI", -13, "bold"), width=self.win_width() - 26, state="hidden"
        )
        self.refresh_outfit_visual()
        self.reposition_for_anchor(force=True)
        if self.use_gdip:
            self.root.update_idletasks()
            self.gdip.attach_hwnd(get_root_hwnd(self.root))
            self.render_gdip_frame()

        self.canvas.bind("<Enter>", self.on_enter)
        self.canvas.bind("<Motion>", self.on_motion)
        self.canvas.bind("<Leave>", self.on_leave)
        self.canvas.bind("<ButtonPress-1>", self.on_down)
        self.canvas.bind("<B1-Motion>", self.on_drag)
        self.canvas.bind("<ButtonRelease-1>", self.on_up)
        self.canvas.bind("<Double-Button-1>", self.on_double_click)
        self.canvas.bind("<Button-3>", self.on_right_click)
        self.canvas.bind("<MouseWheel>", self.on_wheel)

        anchor_label = {"corner_br": "窗口右下角", "composer_top": "输入框上方", "free": "自由桌面位"}.get(self.anchor, "挂件位")
        self.say(f"Lv.{self.st['level']} 报到（{anchor_label}）✨ 右键切换位置 / 滚轮调大小", 4200)
        self.tick()
        try:
            self.root.mainloop()
        finally:
            if self.media_sensor is not None:
                try:
                    self.media_sensor.stop()
                except Exception:
                    pass
            try:
                self.gdip.shutdown()
            except Exception:
                pass
            self._cleanup_pid()

    def _cleanup_pid(self):
        try:
            if os.path.exists(PID_FILE):
                cur = int(open(PID_FILE, "r", encoding="utf-8").read().strip() or "0")
                if cur == os.getpid():
                    os.remove(PID_FILE)
        except Exception:
            pass
        try:
            if os.path.exists(RUNTIME_FILE):
                rt = json.load(open(RUNTIME_FILE, "r", encoding="utf-8"))
                if int(rt.get("pid") or 0) == os.getpid():
                    os.remove(RUNTIME_FILE)
        except Exception:
            pass

    @staticmethod
    def _snap_size(val):
        try:
            v = int(val)
        except Exception:
            v = 175
        return min(SIZES, key=lambda s: abs(s - v))

    def _hi_sprite_path(self, pose):
        s_dir = SPRITE_PIXEL_DIR if self.sprite_style == "pixel" else SPRITE_DIR
        for fname in (f"{pose}_hi.png", f"{pose}_{self.size}.png", f"{pose}_200.png"):
            p = os.path.join(s_dir, fname)
            if os.path.exists(p):
                return p
        return os.path.join(SPRITE_DIR, f"{pose}_hi.png")

    def _hi_outfit_path(self, oid):
        if not oid or oid == "classic":
            return ""
        o_dir = OUTFIT_PIXEL_DIR if self.sprite_style == "pixel" else OUTFIT_DIR
        for fname in (f"{oid}_hi.png", f"{oid}_{self.size}.png"):
            p = os.path.join(o_dir, fname)
            if os.path.exists(p):
                return p
        p2 = os.path.join(OUTFIT_DIR, f"{oid}_hi.png")
        return p2 if os.path.exists(p2) else ""

    def load_assets(self, size):
        if self.use_gdip:
            # Preload & pre-scale crisp 768px _hi.png sprites & outfits into GDI+ cache (60fps zero-lag!)
            for name in ALL_POSES:
                self.gdip.get_scaled_image(self._hi_sprite_path(name), size)
            for oid in ALL_OUTFITS:
                p = self._hi_outfit_path(oid)
                if p:
                    self.gdip.get_scaled_image(p, size)
            return
        s_dir = SPRITE_PIXEL_DIR if self.sprite_style == "pixel" else SPRITE_DIR
        o_dir = OUTFIT_PIXEL_DIR if self.sprite_style == "pixel" else OUTFIT_DIR
        self.sprites.clear()
        for name in ALL_POSES:
            p = os.path.join(s_dir, f"{name}_{size}.png")
            if not os.path.exists(p):
                p = os.path.join(s_dir, f"{name}_hi.png")
            if not os.path.exists(p):
                p = os.path.join(SPRITE_DIR, f"{name}_hi.png")
            if os.path.exists(p):
                self.sprites[name] = tk.PhotoImage(file=p)
        self.outfit_imgs.clear()
        for oid in ALL_OUTFITS:
            p = os.path.join(o_dir, f"{oid}_{size}.png")
            if not os.path.exists(p):
                p = os.path.join(OUTFIT_DIR, f"{oid}_hi.png")
            if os.path.exists(p):
                self.outfit_imgs[oid] = tk.PhotoImage(file=p)

    def spawn_particles(self, chars, count=4, rgb=0x9333EA, spread_x=42, spread_y=20, base_y_ratio=0.72):
        cx = self.win_width() / 2.0
        sy = self.sprite_bottom_y() - self.size * base_y_ratio
        for _ in range(count):
            ch = random.choice(chars)
            self.particles.append({
                "ch": ch,
                "x": cx + random.uniform(-spread_x, spread_x),
                "y": sy + random.uniform(-spread_y, spread_y),
                "vx": random.uniform(-24.0, 24.0),
                "vy": random.uniform(-68.0, -34.0),
                "alpha": 1.0,
                "life": 0.0,
                "max_life": random.uniform(0.85, 1.35),
                "rgb": rgb,
            })
        if len(self.particles) > 28:
            self.particles = self.particles[-28:]

    def trigger_anim(self, mode, dur):
        self.anim_mode = mode
        self.anim_start = time.time()
        self.anim_until = self.anim_start + dur
        self.anim_fx_accum = 0.0

    def is_music_dock_visible(self):
        return bool(self.hovering or time.time() < self.music_dock_visible_until or self.dock_hover_btn)

    def _compute_music_dock(self):
        w = self.win_width()
        sc = getattr(self.gdip, "dpi_scale", 1.0) if self.use_gdip else 1.0
        snap = self.media_sensor.get_snapshot() if self.media_sensor else {}
        is_playing = bool(snap.get("musicPlaying"))
        dock_h = max(28.0, round(28.0 * sc))
        btn_specs = [
            ("prev", "", 30.0),
            ("playpause", "", 32.0),
            ("next", "", 30.0),
            ("pick", "♪切歌", 54.0),
            ("dance", "★舞步", 54.0),
        ]
        pad_x = round(6.0 * sc)
        total_w = pad_x * 2.0 + sum(round(bw * sc) for _, _, bw in btn_specs)
        max_w = float(w - 10)
        scale_fit = min(1.0, max_w / max(1.0, total_w))
        dw = total_w * scale_fit
        dx0 = (w - dw) / 2.0
        sprite_top = self.sprite_bottom_y() - self.size
        dy0 = max(8.0, sprite_top - dock_h - round(6.0 * sc))
        buttons = []
        cur_x = dx0 + pad_x * scale_fit
        for bid, lbl, bw in btn_specs:
            bw_s = round(bw * sc) * scale_fit
            buttons.append((bid, lbl, cur_x, dy0, cur_x + bw_s, dy0 + dock_h))
            cur_x += bw_s
        return {
            "box": (dx0, dy0, dw, dock_h),
            "buttons": buttons,
            "hover": self.dock_hover_btn,
            "playing": is_playing,
        }

    def _hit_test_music_dock(self, x, y):
        if not self.is_music_dock_visible():
            return ""
        dock = self._compute_music_dock()
        for bid, _lbl, x0, y0, x1, y1 in dock["buttons"]:
            if x0 <= x <= x1 and y0 <= y <= y1:
                return bid
        return ""

    def on_enter(self, e):
        self.hovering = True
        self.music_dock_visible_until = time.time() + 2.4
        self.dock_hover_btn = self._hit_test_music_dock(e.x, e.y)

    def on_motion(self, e):
        self.hovering = True
        self.music_dock_visible_until = time.time() + 2.4
        self.dock_hover_btn = self._hit_test_music_dock(e.x, e.y)

    def on_leave(self, _e):
        self.hovering = False
        self.dock_hover_btn = ""
        self.music_dock_visible_until = max(self.music_dock_visible_until, time.time() + 1.2)

    def on_double_click(self, e):
        if self._hit_test_music_dock(e.x, e.y):
            return
        self.open_quick_chat()

    def render_gdip_frame(self):
        if not self.use_gdip or self.hidden_for_focus:
            return
        hwnd = get_root_hwnd(self.root)
        if not hwnd:
            return
        w, h = self.win_width(), self.win_height()
        cx = w / 2.0 + self.music_step_offset
        sy = self.sprite_bottom_y()
        vf = self.visual_facing
        if abs(vf) < 0.12:
            vf = 0.12 if self.facing >= 0 else -0.12
        dock = self._compute_music_dock() if (self.is_music_dock_visible() and not self.dragging) else None
        self.gdip.render(
            hwnd=hwnd,
            win_x=self.win_x,
            win_y=self.win_y,
            w=w,
            h=h,
            sprite_path=self._hi_sprite_path(self.pose),
            outfit_path=self._hi_outfit_path(self.outfit),
            size=float(self.size),
            cx=cx,
            sy=sy,
            jump_y=self.jump_y + self.current_bob,
            rot_deg=self.rot_deg,
            scale_x=self.scale_x,
            scale_y=self.scale_y,
            facing=vf,
            is_pixel=(self.sprite_style == "pixel"),
            is_sleep=(self.pose in ("sleep", "yawn")),
            bubble_text=self.bubble_text,
            bubble_bottom=self.bubble_bottom_y(),
            particles=self.particles,
            master_alpha=self.alpha,
            music_dock=dock,
        )

    def set_sprite_style(self, style, persist=True):
        st_val = "pixel" if style == "pixel" else "original"
        if st_val == self.sprite_style:
            return
        self.sprite_style = st_val
        self.load_assets(self.size)
        if not self.use_gdip:
            self.canvas.itemconfig(self.img_item, image=self.sprites.get(self.pose, self.sprites["idle"]))
        self.refresh_outfit_visual()
        self.scale_x, self.scale_y = 1.16, 0.86
        self.jump_vy = 140.0
        self.spawn_particles(["✨", "⭐", "💫"], count=6, rgb=0x7C3AED)
        if persist:
            ts = int(time.time() * 1000)
            self.local_style_ts = ts
            def _save_style(s):
                s["spriteStyle"] = st_val
                s.setdefault("fieldTimestamps", {})["spriteStyle"] = ts
            self.st = save_global_state(_save_style)
            self.last_mtime = os.path.getmtime(STATE_FILE)
        self.say("已切换为【👾 HD 像素体素风】超清无锯齿点阵 ✨" if st_val == "pixel" else "已切换为【✨ 2K 高清原版】超清零白边立绘 ✨", 2800)

    def refresh_outfit_visual(self):
        if self.use_gdip:
            self.render_gdip_frame()
            return
        oid = self.outfit
        if oid in self.outfit_imgs:
            self.canvas.itemconfig(self.outfit_item, image=self.outfit_imgs[oid], state="normal")
            self.canvas.tag_raise(self.outfit_item, self.img_item)
        else:
            self.canvas.itemconfig(self.outfit_item, state="hidden")
        self.canvas.tag_raise(self.bubble_bg)
        self.canvas.tag_raise(self.bubble_txt)

    def win_width(self):
        sc = getattr(self.gdip, "dpi_scale", 1.0) if self.use_gdip else 1.0
        return max(int(self.size * 1.24), int(236 * sc))

    def bubble_headroom(self):
        sc = getattr(self.gdip, "dpi_scale", 1.0) if self.use_gdip else 1.0
        return max(132, int(116 * sc))

    def win_height(self):
        return self.size + self.bubble_headroom() + 14

    def sprite_bottom_y(self):
        return self.win_height() - 10

    def bubble_bottom_y(self):
        # Strictly above her fox ears & ahoge, NEVER overlaps the sprite or clips at top!
        return self.bubble_headroom() - 8

    def apply_geometry(self, force_tk=False):
        w = self.win_width()
        h = self.win_height()
        if self.use_gdip:
            # Only call Tk geometry when window DIMENSIONS change (UpdateLayeredWindow moves pt_dst atomically at 60fps!)
            if force_tk or self.last_geom_size != (w, h):
                self.last_geom_size = (w, h)
                self.root.geometry(f"{w}x{h}+{int(self.win_x)}+{int(self.win_y)}")
                self.canvas.config(width=w, height=h)
            self.render_gdip_frame()
        else:
            self.root.geometry(f"{w}x{h}+{int(self.win_x)}+{int(self.win_y)}")
            self.canvas.config(width=w, height=h)

    def reposition_for_anchor(self, force=False):
        if self.dragging:
            return
        if self.menu_open:
            return
        fl = self.st.get("floating", DEFAULT_FLOATING)
        vx, vy, vw, vh = get_virtual_screen_bounds(self.root)
        h = self.win_height()
        now_t = time.time()

        ag = find_antigravity_window()
        self.last_ag_info = ag

        # Visibility & rock-solid Z-order follow logic (with 1.5s focus-switch grace period so switching conversations NEVER hides her!)
        my_hwnd = get_root_hwnd(self.root)
        if self.follow_ag and ag is not None:
            ag_hwnd, ag_rect, dpi_scale, iconic, fg_hwnd = ag
            if iconic:
                if not self.hidden_for_focus:
                    self.root.withdraw()
                    self.hidden_for_focus = True
                return
            if self.hidden_for_focus:
                self.root.deiconify()
                self.hidden_for_focus = False
            # While quick-chat window is open or launching, NEVER fight its Z-order!
            qc_pid = get_quick_chat_pid()
            qc_alive = bool(qc_pid and is_pid_alive(qc_pid))
            fg_is_ag = self.menu_open or is_hwnd_antigravity_or_self(fg_hwnd, my_hwnd) or (now_t < self.quick_chat_grace_until)
            if fg_is_ag or not fg_hwnd:
                self.last_ag_active_ts = now_t
            # Only drop topmost after >1.5s of another unrelated app holding foreground AND quick-chat isn't active
            keep_topmost = (not qc_alive) and ((now_t - self.last_ag_active_ts) < 1.5)
            pin_above_window(my_hwnd, ag_hwnd, make_topmost=keep_topmost)
        else:
            if self.hidden_for_focus:
                self.root.deiconify()
                self.hidden_for_focus = False
            qc_pid = get_quick_chat_pid()
            qc_alive = bool(qc_pid and is_pid_alive(qc_pid))
            pin_above_window(my_hwnd, 0, make_topmost=(not qc_alive))

        w = self.win_width()
        ag_rect = ag[1] if ag is not None else None
        sc = ag[2] if ag is not None else 1.0
        if compute_anchor_position is not None:
            nx, ny = compute_anchor_position(
                self.anchor, ag_rect, sc, w, h, self.size, self.sprite_bottom_y(), fl, (vx, vy, vw, vh)
            )
        else:
            nx = int(vx + vw - w - 24)
            ny = int(vy + vh - h - 56)
        self.cached_bounds = (vx, vy, vw, vh)
        if self.patrol_mode and not self.sleeping and not force:
            # During active patrol, only absorb real Antigravity window moves (>= 4px) and NEVER yank win_x back!
            if abs(nx - self.base_x) >= 4:
                self.base_x = nx
            if abs(ny - self.base_y) >= 4:
                self.base_y = ny
                self.win_y = ny
            return
        self.base_x, self.base_y = nx, ny
        eff_x = max(vx, min(vx + vw - w, int(round(nx + self.patrol_offset)))) if (self.patrol_mode and not self.sleeping) else nx
        if force or abs(eff_x - self.win_x) >= 2 or abs(ny - self.win_y) >= 2:
            self.win_x, self.win_y = eff_x, ny
            self.apply_geometry(force_tk=force)

    def set_size(self, new_size, persist=True):
        snapped = self._snap_size(new_size)
        if snapped == self.size:
            return
        self.size = snapped
        self.load_assets(snapped)
        self.apply_geometry()
        if not self.use_gdip:
            cx = self.win_width() // 2
            sy = self.sprite_bottom_y()
            self.canvas.coords(self.img_item, cx, sy)
            self.canvas.coords(self.outfit_item, cx, sy)
            self.canvas.itemconfig(self.img_item, image=self.sprites[self.pose])
            self.canvas.itemconfig(self.bubble_txt, width=self.win_width() - 26)
        self.refresh_outfit_visual()
        if persist:
            ts = int(time.time() * 1000)
            self.local_float_ts = ts
            def _save_sz(s):
                s.setdefault("floating", dict(DEFAULT_FLOATING)).update({"size": snapped})
                s.setdefault("fieldTimestamps", {})["floating"] = ts
            self.st = save_global_state(_save_sz)
            self.last_mtime = os.path.getmtime(STATE_FILE)
        self.reposition_for_anchor(force=True)

    def set_anchor(self, anchor):
        self.anchor = anchor
        self.patrol_offset = 0.0
        ts = int(time.time() * 1000)
        self.local_float_ts = ts
        def _save_anc(s):
            fl = s.setdefault("floating", dict(DEFAULT_FLOATING))
            fl["enabled"] = True
            fl["anchor"] = anchor
            if anchor == "corner_br":
                fl["brOffsetX"] = ANCHOR_DEFAULTS["brOffsetX"]
                fl["brOffsetY"] = ANCHOR_DEFAULTS["brOffsetY"]
            elif anchor == "composer_top":
                fl["composerOffsetX"] = ANCHOR_DEFAULTS["composerOffsetX"]
                fl["composerOffsetY"] = ANCHOR_DEFAULTS["composerOffsetY"]
            elif anchor == "free":
                fl["freeX"] = int(self.win_x)
                fl["freeY"] = int(self.win_y)
            s.setdefault("fieldTimestamps", {})["floating"] = ts
        self.st = save_global_state(_save_anc)
        self.last_mtime = os.path.getmtime(STATE_FILE)
        self.reposition_for_anchor(force=True)
        names = {
            "corner_br": "已精准停靠到【窗口右下角】↘✨",
            "composer_top": "已精准停靠到【聊天输入框正上方】💬✨ 可小幅拖拽微调！",
            "free": "已切换为【自由拖拽模式】✨ 拖到任意位置都会自动记住~",
        }
        self.say(names.get(anchor, "位置已更新 ✨"), 4000)

    def set_alpha(self, a):
        self.alpha = max(0.45, min(1.0, float(a)))
        if not self.use_gdip:
            self.root.wm_attributes("-alpha", self.alpha)
        else:
            self.render_gdip_frame()
        self.st = save_global_state(lambda s: s.setdefault("floating", dict(DEFAULT_FLOATING)).update({"alpha": self.alpha}))
        self.last_mtime = os.path.getmtime(STATE_FILE)

    def toggle_follow(self):
        self.follow_ag = not self.follow_ag
        self.st = save_global_state(lambda s: s.setdefault("floating", dict(DEFAULT_FLOATING)).update({"followAntigravity": self.follow_ag}))
        self.last_mtime = os.path.getmtime(STATE_FILE)
        self.say("已开启：仅在 Antigravity 前台时置顶 ✨" if self.follow_ag else "已开启：全桌面始终置顶 📌", 3200)
        self.reposition_for_anchor(force=True)

    def say(self, text, ms=3400):
        self.bubble_text = str(text or "")
        if self.use_gdip:
            self.render_gdip_frame()
        else:
            cx = self.win_width() // 2
            by = self.bubble_bottom_y()
            self.canvas.itemconfig(self.bubble_txt, text=self.bubble_text, state="normal")
            self.canvas.coords(self.bubble_txt, cx, by)
            bbox = self.canvas.bbox(self.bubble_txt)
            if bbox:
                x0, y0, x1, y1 = bbox
                if y0 < 6:
                    shift = 6 - y0
                    self.canvas.move(self.bubble_txt, 0, shift)
                    y0 += shift
                    y1 += shift
                self.canvas.coords(self.bubble_bg, x0 - 9, y0 - 5, x1 + 9, y1 + 5)
                self.canvas.itemconfig(self.bubble_bg, state="normal")
                self.canvas.tag_raise(self.bubble_bg)
                self.canvas.tag_raise(self.bubble_txt, self.bubble_bg)
        if self.speech_after:
            self.root.after_cancel(self.speech_after)
        self.speech_after = self.root.after(ms, self.hide_speech)

    def hide_speech(self):
        self.bubble_text = ""
        if self.use_gdip:
            self.render_gdip_frame()
        else:
            self.canvas.itemconfig(self.bubble_bg, state="hidden")
            self.canvas.itemconfig(self.bubble_txt, state="hidden")

    def grant_reward(self, coins, xp, stat_key, mood_delta=5, hunger_delta=0, energy_delta=0):
        def _patch(s):
            s["coins"] = int(s.get("coins", 0)) + coins
            s["xp"] = float(s.get("xp", 0)) + xp
            s["mood"] = max(0, min(100, float(s.get("mood", 85)) + mood_delta))
            s["hunger"] = max(0, min(100, float(s.get("hunger", 80)) + hunger_delta))
            s["energy"] = max(0, min(100, float(s.get("energy", 90)) + energy_delta))
            st = s.setdefault("stats", {})
            if stat_key:
                st[stat_key] = int(st.get(stat_key, 0)) + 1
            if coins > 0:
                st["coinsEarned"] = int(st.get("coinsEarned", 0)) + coins
            while s.get("level", 1) < len(TITLES):
                need = 80 + (int(s["level"]) - 1) * 35
                if s["xp"] >= need:
                    s["xp"] -= need
                    s["level"] = int(s["level"]) + 1
                    s["coins"] = int(s["coins"]) + 50
                    st["coinsEarned"] = int(st.get("coinsEarned", 0)) + 50
                else:
                    break
        self.st = save_global_state(_patch)
        self.last_mtime = os.path.getmtime(STATE_FILE)

    def set_pose(self, pose, dur=0.0):
        self.pose = pose
        self.pose_until = time.time() + dur if dur > 0 else 0.0
        if not self.use_gdip:
            self.canvas.itemconfig(self.img_item, image=self.sprites[pose])
        else:
            self.render_gdip_frame()

    def on_down(self, e):
        hit_btn = self._hit_test_music_dock(e.x, e.y)
        if hit_btn:
            self.dock_pressed_btn = hit_btn
            self.dragging = False
            self.drag_moved = False
            self.music_dock_visible_until = time.time() + 3.0
            return
        self.dock_pressed_btn = ""
        self.dragging = True
        self.drag_moved = False
        # Absorb any active patrol offset seamlessly so grabbing mid-patrol NEVER jumps on release!
        if self.patrol_offset != 0.0:
            self.base_x = self.win_x
            self.patrol_offset = 0.0
        self.drag_sx = e.x_root
        self.drag_sy = e.y_root
        self.win_sx = self.win_x
        self.win_sy = self.win_y

    def on_drag(self, e):
        if self.dock_pressed_btn or not self.dragging:
            return
        dx = e.x_root - self.drag_sx
        dy = e.y_root - self.drag_sy
        if abs(dx) > 4 or abs(dy) > 4:
            self.drag_moved = True
            self.win_x = int(self.win_sx + dx)
            self.win_y = int(self.win_sy + dy)
            self.base_x = self.win_x
            self.base_y = self.win_y
            self.apply_geometry(force_tk=False)

    def on_up(self, e):
        if self.dock_pressed_btn:
            btn = self.dock_pressed_btn
            self.dock_pressed_btn = ""
            self.music_dock_visible_until = time.time() + 3.2
            if btn in ("prev", "playpause", "next"):
                self.smart_music_action(btn)
            elif btn == "pick":
                self.open_music_switcher_menu(e.x_root, e.y_root)
            elif btn == "dance":
                self.cycle_music_dance()
            return
        self.dragging = False
        if self.drag_moved:
            # Persist exact position WITHOUT corrupting preset anchor offsets on far drags!
            self.patrol_offset = 0.0
            self.base_x = int(self.win_x)
            self.base_y = int(self.win_y)
            ag = find_antigravity_window()
            ag_rect = ag[1] if ag is not None else None
            sc = ag[2] if ag is not None else 1.0
            h = self.win_height()
            w = self.win_width()
            ts = int(time.time() * 1000)
            self.local_float_ts = ts
            drag_res = (
                classify_drag_result(self.anchor, ag_rect, sc, w, h, self.size, self.sprite_bottom_y(), self.win_x, self.win_y)
                if classify_drag_result is not None
                else {"anchor": "free", "freeX": int(self.win_x), "freeY": int(self.win_y)}
            )
            self.anchor = drag_res["anchor"]
            def _save_pos(s):
                fl = s.setdefault("floating", dict(DEFAULT_FLOATING))
                fl.update(drag_res)
                s.setdefault("fieldTimestamps", {})["floating"] = ts
            self.st = save_global_state(_save_pos)
            self.last_mtime = os.path.getmtime(STATE_FILE)
            self.say("已自由停靠并记住新位置 ✨（右键可随时一键回右下角/输入框）" if self.anchor == "free" else "微调位置已牢牢记住 ✨", 2600)
            return

        self.sleeping = False
        responded_msg = None
        if self.pending_prompt_until > 0:
            self.pending_prompt_until = 0.0
            self.grant_reward(2, 4, None, mood_delta=5)
            responded_msg = "嘿嘿~ 主人理我啦！开心 +2🪙 ♡"
        sprite_top = self.sprite_bottom_y() - self.size
        rel_y = (e.y - sprite_top) / max(1.0, float(self.size))
        rel_x = (e.x - (self.win_width() - self.size) / 2.0) / max(1.0, float(self.size))
        if rel_y < 0.42:
            # Zone 1: Fox ears & head -> Rub Fox Ears / Pat Head!
            self.consecutive_pokes = 0
            was_sulk = self.sulking
            if was_sulk:
                self.sulking = False
                save_global_state(lambda s: s.__setitem__("sulking", False))
            self.set_pose("pat", 1.9)
            self.scale_x, self.scale_y = 1.18, 0.83
            self.rot_v += random.choice([-65.0, 65.0])
            self.trigger_anim("pat", 1.2)
            self.spawn_particles(["♡", "♥", "✨"], count=5, rgb=0xEC4899)
            self.grant_reward(3, 9, "pats", mood_delta=(12 if was_sulk else 6))
            if was_sulk:
                self.say("哼…看在你特地摸狐耳哄我的份上，原谅你啦 ♡", 3600)
            elif responded_msg:
                self.say(responded_msg, 3200)
            elif float(self.st.get("hunger", 80)) < 12:
                self.say("唔…摸狐耳很舒服，但肚子饿晕啦，右键喂点吃的吧 🍚", 3400)
            elif float(self.st.get("energy", 80)) < 12:
                self.say("唔喵…困得睁不开眼啦，右键点「💤 哄睡」补觉吧~", 3400)
            elif rel_y < 0.24:
                self.say(f"狐耳抖抖~ 呼噜呼噜好痒呀 ♡ +3🪙（现有 {self.st['coins']}🪙）")
            else:
                self.say(f"唔喵~ 摸头 +3🪙（Lv.{self.st['level']} · 现有 {self.st['coins']}🪙）♡")
        elif rel_y >= 0.64 and rel_x >= 0.52:
            # Zone 3: Fluffy Fox Tail!
            self.consecutive_pokes = 0
            was_sulk = self.sulking
            if was_sulk:
                self.sulking = False
                save_global_state(lambda s: s.__setitem__("sulking", False))
            self.set_pose("cheer", 2.0)
            self.scale_x, self.scale_y = 0.88, 1.15
            self.jump_vy = 195.0
            self.trigger_anim("tail", 1.4)
            self.spawn_particles(["✨", "★", "♡"], count=6, rgb=0x8B5CF6)
            self.grant_reward(4, 11, "pats", mood_delta=(14 if was_sulk else 8))
            self.say(f"哇呀！rua 大尾巴好蓬松好舒服！隐藏彩蛋 +4🪙 ✨（现有 {self.st['coins']}🪙）")
        else:
            # Zone 2: Cheek poke!
            self.consecutive_pokes += 1
            self.set_pose("poke", 1.7)
            self.scale_x, self.scale_y = 0.84, 1.16
            self.rot_deg = random.choice([-11.0, 11.0])
            self.trigger_anim("poke", 0.9)
            self.spawn_particles(["!", "✦"], count=3, rgb=0xE11D48)
            if self.consecutive_pokes >= 5:
                self.sulking = True
                save_global_state(lambda s: s.__setitem__("sulking", True))
                self.grant_reward(1, 3, "pokes", mood_delta=-5)
                self.say("不许一直戳我脸啦！真的生小气了！(｀へ´) 摸头才好！", 3800)
            else:
                self.grant_reward(2, 6, "pokes", mood_delta=(2 if self.consecutive_pokes < 3 else -2))
                self.say(responded_msg or f"不许乱戳脸颊啦！+2🪙（现有 {self.st['coins']}🪙）(>_<)")

    def on_wheel(self, e):
        idx = SIZES.index(self.size)
        if e.delta > 0 and idx < len(SIZES) - 1:
            self.set_size(SIZES[idx + 1])
            self.say(f"放大到 {self.size}px ✨", 1600)
        elif e.delta < 0 and idx > 0:
            self.set_size(SIZES[idx - 1])
            self.say(f"缩小到 {self.size}px ✨", 1600)

    def feed_food(self, fid):
        f = next((x for x in FOODS if x[0] == fid), None)
        if not f:
            return
        fid, label, is_free, dh, dm, de, xp, line = f
        if not is_free and int(self.st.get("inventory", {}).get(fid, 0)) <= 0:
            self.say(f"{label} 库存为 0，在对话内点 🏪 逛美食摊购买哦！", 3200)
            return
        def _consume(s):
            if not is_free:
                inv = s.setdefault("inventory", {})
                inv[fid] = max(0, int(inv.get(fid, 0)) - 1)
        if not is_free:
            self.st = save_global_state(_consume)
        self.sleeping = False
        self.pending_prompt_until = 0.0
        was_sulk = self.sulking
        if was_sulk:
            self.sulking = False
            save_global_state(lambda s: s.__setitem__("sulking", False))
        self.set_pose("eat", 2.4)
        self.trigger_anim("eat", 1.8)
        self.scale_x, self.scale_y = 1.14, 0.88
        self.spawn_particles(["✦", "★", "♡"], count=5, rgb=0xD97706)
        self.grant_reward(0, xp, "feeds", mood_delta=dm + (10 if was_sulk else 0), hunger_delta=dh, energy_delta=de)
        self.say(f"{line}（气消啦 ♡ +{xp}XP）" if was_sulk else f"{line} (+{xp}XP)", 3400)

    def equip_outfit(self, oid):
        self.outfit = oid
        self.st = save_global_state(lambda s: s.__setitem__("outfit", oid))
        self.last_mtime = os.path.getmtime(STATE_FILE)
        self.refresh_outfit_visual()
        self.set_pose("cheer", 1.8)
        self.say(f"换上「{OUTFIT_NAMES.get(oid, oid)}」啦 ✨", 3000)

    def start_job(self, jid):
        if self.active_job:
            self.say(f"正在打工中（剩 {self.active_job['remaining']}s）💼", 2600)
            return
        j = next((x for x in JOBS if x[0] == jid), None)
        if not j:
            return
        _, label, sec, en, coins, xp = j
        hunger_cost = 18 if jid == "cafe" else (12 if jid == "stream" else 8)
        if float(self.st.get("energy", 90)) < en:
            self.set_pose("sleep", 2.0)
            self.say(f"太累啦（精力不足 {en}%），先右键点「💤 哄睡」补觉吧 ⚡", 3200)
            return
        if float(self.st.get("hunger", 80)) < max(20, hunger_cost):
            self.set_pose("poke", 2.0)
            self.say(f"肚子饿扁啦（饱食度不足 20%），先右键喂点美食才有力气打工 🍚", 3400)
            return
        self.pending_prompt_until = 0.0
        self.grant_reward(0, 0, None, mood_delta=0, hunger_delta=-hunger_cost, energy_delta=-en)
        self.active_job = {"name": label.split(" (")[0], "remaining": sec, "coins": coins, "xp": xp}
        self.sleeping = False
        self.set_pose("cheer", 2.0)
        self.say(f"开始 {self.active_job['name']}（{sec}s → +{coins}🪙）💼✨", 3600)

    def claim_daily(self):
        today = time.strftime("%Y-%m-%d")
        if self.st.get("lastDailyClaim") == today:
            self.say("今天的 +80🪙 星光津贴已经领过啦，明天再来 ✨", 2800)
            return
        save_global_state(lambda s: s.__setitem__("lastDailyClaim", today))
        self.grant_reward(80, 15, None, mood_delta=12)
        self.set_pose("cheer", 2.2)
        self.say(f"领取每日津贴 +80🪙 成功！现有 {self.st['coins']}🪙 🎁✨", 3800)

    def toggle_sleep(self):
        self.sleeping = not self.sleeping
        if self.sleeping:
            self.set_pose("sleep", 0)
            self.say("抱着大尾巴呼呼大睡中…Zzz", 2800)
        else:
            self.set_pose("idle", 0)
            self.say("睡饱醒来啦 ✨", 2400)

    def hide_and_exit(self):
        save_global_state(lambda s: s.setdefault("floating", dict(DEFAULT_FLOATING)).update({"enabled": False}))
        self.root.destroy()

    def play_rps(self, user_choice):
        """Play Rock-Paper-Scissors with lively 3-beat wind-up animation before revealing result!"""
        choices = ["rock", "scissors", "paper"]
        labels = {"rock": "✊石头", "scissors": "✌️剪刀", "paper": "🖐️布"}
        pet_choice = random.choice(choices)
        self.pending_prompt_until = 0.0
        self.sleeping = False
        self.set_pose("cheer", 1.2)
        self.trigger_anim("rps", 0.9)
        self.say("剪刀…石头…布！！✊✌️🖐️", 1000)

        def _reveal():
            if user_choice == pet_choice:
                self.set_pose("pat", 2.2)
                self.scale_x, self.scale_y = 1.14, 0.88
                self.rot_deg = 7.0
                self.spawn_particles(["✦", "★"], count=5, rgb=0x7C3AED)
                self.grant_reward(6, 8, None, mood_delta=5)
                self.say(f"我也出了 {labels[pet_choice]}！默契平局 +6🪙 ✨", 3400)
            elif (user_choice == "rock" and pet_choice == "scissors") or (user_choice == "scissors" and pet_choice == "paper") or (user_choice == "paper" and pet_choice == "rock"):
                self.set_pose("poke", 2.4)
                self.scale_x, self.scale_y = 0.86, 1.16
                self.jump_vy = 210.0
                self.rot_v = 110.0
                self.spawn_particles(["★", "✦", "♡"], count=8, rgb=0xD97706)
                self.grant_reward(18, 16, None, mood_delta=8)
                self.say(f"呜哇！我出了 {labels[pet_choice]}，主人赢啦！奖励 +18🪙 🎉", 3800)
            else:
                self.set_pose("cheer", 2.4)
                self.scale_x, self.scale_y = 1.18, 0.84
                self.jump_vy = 185.0
                self.spawn_particles(["♪", "★", "♡"], count=6, rgb=0xEC4899)
                self.grant_reward(4, 6, None, mood_delta=10)
                self.say(f"嘿嘿！我出了 {labels[pet_choice]}，Gemini 娘获胜！安慰奖 +4🪙 ✌", 3600)

        self.root.after(720, _reveal)

    def cast_starlight_magic(self):
        now = time.time()
        if now < self.magic_cooldown_until:
            self.say(f"星光魔力充能中（还剩 {int(self.magic_cooldown_until - now) + 1}s）🪄", 2400)
            return
        if float(self.st.get("energy", 80)) < 8:
            self.set_pose("sleep", 2.0)
            self.say("魔力（精力）不足啦，先哄睡补觉再变魔术吧 💤", 3000)
            return
        self.magic_cooldown_until = now + 12.0
        self.pending_prompt_until = 0.0
        self.sleeping = False
        self.set_pose("cheer", 2.8)
        self.trigger_anim("magic", 1.8)
        self.say("🪄 星芒咒语咏唱中… 叮咚！", 900)

        def _burst():
            self.jump_vy = 230.0
            self.scale_x, self.scale_y = 1.24, 0.78
            self.spawn_particles(["★", "✦", "✧", "♡", "♪"], count=10, rgb=0x7C3AED, spread_x=58, spread_y=36)
            roll = random.random()
            if roll < 0.45:
                bonus = random.randint(15, 38)
                self.set_pose("cheer", 2.6)
                self.grant_reward(bonus, 14, None, mood_delta=12, energy_delta=-6)
                self.say(f"🪄 星光变魔术大成功！变出了 +{bonus}🪙 闪亮星币雨 ✨", 4000)
            elif roll < 0.78:
                snack_id, snack_name = random.choice([("candy", "⭐星芒糖"), ("fish", "🐟小鱼干"), ("daifuku", "🍓草莓大福"), ("boba", "🧋星云奶茶")])
                def _gift(s):
                    inv = s.setdefault("inventory", {})
                    inv[snack_id] = int(inv.get(snack_id, 0)) + 1
                save_global_state(_gift)
                self.set_pose("eat", 2.5)
                self.grant_reward(5, 12, None, mood_delta=10, energy_delta=-5)
                self.say(f"🪄 叮咚！从星光帽里变出 1 份「{snack_name}」+5🪙 ✨", 4000)
            else:
                self.set_pose("pat", 2.5)
                self.grant_reward(10, 18, None, mood_delta=20, energy_delta=-4)
                self.say("🪄 彩虹狐尾星尘爆发！心情 +20% · +10🪙 · +18XP 🌈✨", 4000)

        self.root.after(620, _burst)

    def sing_and_dance(self):
        if float(self.st.get("energy", 80)) < 10:
            self.set_pose("sleep", 2.0)
            self.say("嗓子累啦（精力不足 10%），先哄睡休息一下再唱歌吧 💤", 3000)
            return
        self.pending_prompt_until = 0.0
        self.sleeping = False
        self.set_pose("cheer", 4.0)
        self.trigger_anim("sing", 4.0)
        self.jump_vy = 165.0
        self.spawn_particles(["♪", "♫", "✦", "♡"], count=6, rgb=0xEC4899)
        self.grant_reward(12, 16, None, mood_delta=16, energy_delta=-8)
        self.say("🎤 ♪ 啦啦啦~ 星芒异瞳为你打 call！心情 +16% · +12🪙 ♫✨", 4200)

    def toggle_patrol(self):
        self.patrol_mode = not self.patrol_mode
        if not self.patrol_mode:
            self.patrol_offset = 0.0
            self.facing = 1.0
            self.rot_deg = 0.0
            self.reposition_for_anchor(force=True)
            self.say("巡游散步结束，乖乖站回原地 ✨", 2600)
        else:
            self.sleeping = False
            now = time.time()
            # Choose unobstructed initial walk direction (e.g. walk LEFT immediately if docked at corner_br!)
            vx, _vy, vw, _vh = self.cached_bounds
            right_room = (vx + vw - self.win_width() - 16) - self.base_x
            left_room = self.base_x - (vx + 16)
            self.patrol_dir = -1.0 if right_room < 60 and left_room > right_room else 1.0
            self.patrol_state = "walk"
            self.patrol_state_start = now
            self.patrol_state_until = now + random.uniform(3.2, 5.4)
            self.patrol_look_turned = False
            self.patrol_phase = 0.0
            self.patrol_step_fx = 0.0
            self.jump_vy = 135.0
            self.spawn_particles(["✨", "★"], count=4, rgb=0x7C3AED)
            self.say("开启自由巡游模式！看我悠闲散步巡逻工作台 🚶✨", 3000)

    def open_quick_chat(self):
        """Launch native Edge --app Chromium quick-chat window strictly inside the visible monitor work area!"""
        self.pending_prompt_until = 0.0
        self.quick_chat_grace_until = time.time() + 3.0
        work_rect, dpi_scale = get_monitor_work_area_and_dpi(self.win_x + self.win_width() // 2, self.win_y + self.win_height() // 2)
        wl, wt_y, wr, wb = work_rect
        phy_w = int(round(476 * dpi_scale))
        phy_h = int(round(640 * dpi_scale))
        phy_w = min(phy_w, max(380, wr - wl - 48))
        phy_h = min(phy_h, max(440, wb - wt_y - 48))
        # Position neatly beside the pet, clamped 100% inside the current monitor's visible work area!
        desired_x = int(self.win_x - phy_w - 16)
        if desired_x < wl + 16:
            desired_x = int(self.win_x + self.win_width() + 16)
        px = max(wl + 20, min(wr - phy_w - 20, desired_x))
        py = max(wt_y + 20, min(wb - phy_h - 20, int(self.win_y + self.win_height() - phy_h)))
        if sys.platform == "win32":
            try:
                ctypes.windll.user32.AllowSetForegroundWindow(-1)
            except Exception:
                pass
        try:
            exe = sys.executable
            subprocess.Popen(
                [exe, os.path.abspath(__file__), "--quick-chat", f"--px={px}", f"--py={py}"],
                close_fds=True,
            )
        except Exception as exc:
            self.say(f"打开快捷对话失败：{exc}", 3200)

    def announce_telemetry_bubble(self):
        t = load_telemetry_summary()
        parts = []
        if t["agyText"]:
            parts.append(f"📡 {t['agyText']}")
        parts.append(f"💬 本话 {t['sessTok']}tok / ¥{t['sessCny']:.3f}（累计 ¥{t['globCny']:.3f}）")
        self.set_pose("cheer", 2.5)
        self.say("\n".join(parts), 6500)

    def _demote_pet_for_overlay(self):
        """Temporarily drop pet out of WS_EX_TOPMOST (staying right above Antigravity) so popup menus & dialogs ALWAYS stay on top!"""
        try:
            self.root.wm_attributes("-topmost", False)
        except Exception:
            pass
        my_hwnd = get_root_hwnd(self.root)
        ag = find_antigravity_window()
        ag_hwnd = ag[0] if ag is not None else 0
        pin_above_window(my_hwnd, ag_hwnd, make_topmost=False)

    def popup_menu_above_pet(self, menu, rx, ry):
        """Show a Tk popup menu & all cascading submenus strictly ABOVE the floating pet on Windows."""
        self.menu_open = True
        self._demote_pet_for_overlay()
        force_win32_activate(self.root)
        try:
            menu.tk_popup(int(rx), int(ry))
        finally:
            try:
                menu.grab_release()
            except Exception:
                pass
            self.menu_open = False
            self.root.after(40, lambda: self.reposition_for_anchor(force=False))

    def on_right_click(self, e):
        self.st = load_global_state()
        self.menu_open = True
        m = tk.Menu(self.root, tearoff=0)
        lv = int(self.st.get("level", 1))
        title = TITLES[min(lv - 1, len(TITLES) - 1)]
        sulk_tag = " · 💢生小气" if self.sulking else ""
        m.add_command(label=f"✨ Lv.{lv} {title} · 🪙{self.st.get('coins', 0)} · 🍚{int(self.st.get('hunger',80))}% ⚡{int(self.st.get('energy',90))}% 💗{int(self.st.get('mood',86))}%{sulk_tag}", state="disabled")
        tel = load_telemetry_summary()
        if tel["agyText"]:
            m.add_command(label=f"📡 {tel['agyText']}", command=self.announce_telemetry_bubble)
        m.add_command(label=f"💰 API费用：本话 {tel['sessTok']}t (¥{tel['sessCny']:.3f}) · 累计 ¥{tel['globCny']:.3f}", command=self.announce_telemetry_bubble)
        m.add_command(label="💬 AI 快捷对话（独立窗口 · 支持中文打字/切模型）", command=self.open_quick_chat)
        m.add_separator()

        # 3-position quick switch
        m.add_command(label=f"{'● ' if self.anchor == 'corner_br' else '   '}📍 窗口右下角", command=lambda: self.set_anchor("corner_br"))
        m.add_command(label=f"{'● ' if self.anchor == 'composer_top' else '   '}💬 聊天输入框正上方", command=lambda: self.set_anchor("composer_top"))
        m.add_command(label=f"{'● ' if self.anchor == 'free' else '   '}🔓 自由拖拽位置", command=lambda: self.set_anchor("free"))
        m.add_separator()

        # Style submenu (2K Hi-Res Original vs Pixel/Voxel!)
        st_m = tk.Menu(m, tearoff=0)
        st_m.add_command(label=f"{'● ' if self.sprite_style == 'original' else '   '}✨ 2K 高清原版（细腻立绘）", command=lambda: self.set_sprite_style("original"))
        st_m.add_command(label=f"{'● ' if self.sprite_style == 'pixel' else '   '}👾 像素体素风（16-bit 清晰点阵）", command=lambda: self.set_sprite_style("pixel"))
        m.add_cascade(label=f"🎨 画风切换（{'像素体素' if self.sprite_style == 'pixel' else '高清原版'}）", menu=st_m)

        # Size submenu
        sz_m = tk.Menu(m, tearoff=0)
        for s in SIZES:
            sz_m.add_command(label=f"{'✓ ' if self.size == s else '   '}{s} px", command=lambda v=s: self.set_size(v))
        m.add_cascade(label=f"📏 挂件大小（当前 {self.size}px）", menu=sz_m)

        # Opacity submenu
        al_m = tk.Menu(m, tearoff=0)
        for pct in [100, 90, 80, 65, 50]:
            al_m.add_command(label=f"{'✓ ' if round(self.alpha * 100) == pct else '   '}{pct}%", command=lambda p=pct: self.set_alpha(p / 100.0))
        m.add_cascade(label=f"👁️ 透明度（{round(self.alpha * 100)}%）", menu=al_m)

        m.add_command(label=f"{'☑' if self.follow_ag else '☐'} 仅在 Antigravity 前台置顶", command=self.toggle_follow)
        m.add_separator()

        # Feed submenu (8 foods)
        fd_m = tk.Menu(m, tearoff=0)
        inv = self.st.get("inventory", {})
        for fid, label, is_free, *_ in FOODS:
            cnt_txt = "∞" if is_free else f"×{inv.get(fid, 0)}"
            fd_m.add_command(label=f"{label}（{cnt_txt}）", command=lambda x=fid: self.feed_food(x))
        m.add_cascade(label="🍱 随身投喂（8种美食）", menu=fd_m)

        # Outfits submenu (owned outfits)
        out_m = tk.Menu(m, tearoff=0)
        owned = self.st.get("unlockedOutfits", ["classic"])
        for oid in owned:
            nm = OUTFIT_NAMES.get(oid, oid)
            out_m.add_command(label=f"{'✓ ' if self.outfit == oid else '   '}{nm}", command=lambda x=oid: self.equip_outfit(x))
        m.add_cascade(label=f"🎀 切换换装（已购 {len(owned)}/12）", menu=out_m)

        # v6.0 Quick Action Wheel submenu (15 poses)
        act_m = tk.Menu(m, tearoff=0)
        for p_id, p_lbl, p_msg in [
            ("music", "🎧 戴耳听歌摇摆", "🎧 戴上星芒耳机摇摆起来~ ♫✨"),
            ("music_sing", "🎤 星星麦副歌开唱", "🎤 举起星星麦为你开唱！啦啦啦~ ♫✨"),
            ("music_glow", "🪄 双色荧光棒打 Call", "🪄 左粉右金荧光棒全开！打 Call 啦 ✨"),
            ("music_chill", "🎶 闭眼陶醉听慢歌", "🎶 闭上眼睛一起陶醉在旋律里~ ♬"),
            ("code", "💻 专注陪写代码", "💻 打开小本本陪主人敲代码 ✨"),
            ("shy", "😳 害羞捂脸", "😳 呜哇…别一直盯着人家看嘛 ♡"),
            ("curious", "🔍 侦探放大镜", "🔍 举起放大镜帮主人查 Bug~"),
            ("yawn", "🥱 软萌打哈欠", "🥱 哈欠…主人也要记得休息哦"),
            ("sulk", "💢 鼓腮撒娇", "💢 哼！快摸摸头哄我嘛~"),
        ]:
            act_m.add_command(label=p_lbl, command=lambda pid=p_id, msg=p_msg: self.perform_quick_action(pid, msg))
        m.add_cascade(label="🎭 快捷动作表演 (15姿)", menu=act_m)

        # v6.0 PC Music & Sensory submenu
        pr = self.st.get("preferences") or {}
        mus_m = tk.Menu(m, tearoff=0)
        snap = self.media_sensor.get_snapshot() if self.media_sensor else {}
        if snap.get("trackTitle"):
            mus_m.add_command(label=f"🎵 正在听：{snap['trackTitle'][:28]}", state="disabled")
        mus_m.add_command(label="🎼 打开悬浮切歌面板（选歌 / 氛围音 / 选文件夹）", command=lambda rx=e.x_root, ry=e.y_root: self.root.after(10, lambda: self.open_music_switcher_menu(rx, ry)))
        mus_m.add_command(label=f"💃 切换听歌舞步（当前：{self.music_dance.get('name', '听歌')}）", command=self.cycle_music_dance)
        mus_m.add_command(label="⏮ 上一首 (智能切歌)", command=lambda: self.smart_music_action("prev"))
        mus_m.add_command(label="⏯ 播放 / 暂停 (智能控制)", command=lambda: self.smart_music_action("playpause"))
        mus_m.add_command(label="⏭ 下一首 (智能切歌)", command=lambda: self.smart_music_action("next"))
        mus_m.add_separator()
        mus_m.add_command(label=f"{'☑' if pr.get('musicSync', True) else '☐'} 跟随电脑音乐实时律动", command=lambda: self.toggle_pref("musicSync"))
        mus_m.add_command(label=f"{'☑' if pr.get('sceneAwareness', True) else '☐'} 本地前台场景感知 (不上传标题)", command=lambda: self.toggle_pref("sceneAwareness"))
        mus_m.add_command(label=f"{'☑' if pr.get('autoIdleActions', True) else '☐'} 12 种自主待机微动作", command=lambda: self.toggle_pref("autoIdleActions"))
        m.add_cascade(label="🎵 音乐切换 & 全感官开关", menu=mus_m)

        # Interactive Fun submenu (RPS / Magic / Sing / Patrol)
        fun_m = tk.Menu(m, tearoff=0)
        rps_m = tk.Menu(fun_m, tearoff=0)
        rps_m.add_command(label="✊ 出石头", command=lambda: self.play_rps("rock"))
        rps_m.add_command(label="✌️ 出剪刀", command=lambda: self.play_rps("scissors"))
        rps_m.add_command(label="🖐️ 出布", command=lambda: self.play_rps("paper"))
        fun_m.add_cascade(label="✊ 剪刀石头布 (+星币)", menu=rps_m)
        fun_m.add_command(label="🪄 星光变魔术 (随机掉落星币/零食)", command=self.cast_starlight_magic)
        fun_m.add_command(label="🎤 唱歌打 call (+心情/+星币)", command=self.sing_and_dance)
        fun_m.add_command(label=f"{'✓ ' if self.patrol_mode else '   '}🚶 巡逻散步模式", command=self.toggle_patrol)
        m.add_cascade(label="🎮 趣味互动（猜拳/魔术/唱歌/散步）", menu=fun_m)

        # Jobs submenu
        jb_m = tk.Menu(m, tearoff=0)
        for jid, jlabel, *_ in JOBS:
            jb_m.add_command(label=jlabel, command=lambda x=jid: self.start_job(x))
        m.add_cascade(label="💼 快捷打工赚星币", menu=jb_m)
        m.add_command(label="🎁 领取每日星光津贴 (+80🪙)", command=self.claim_daily)

        m.add_separator()
        m.add_command(label="☀️ 唤醒" if self.sleeping else "💤 哄睡补精力", command=self.toggle_sleep)
        m.add_command(label="👁️ 暂时隐藏悬浮挂件（对话内嵌面板可随时重新唤出）", command=self.hide_and_exit)
        self.popup_menu_above_pet(m, e.x_root, e.y_root)

    def sync_from_disk(self):
        try:
            if not os.path.exists(STATE_FILE):
                return
            mt = os.path.getmtime(STATE_FILE)
            if mt <= self.last_mtime:
                return
            self.last_mtime = mt
            fresh = load_global_state()
            self.st = fresh
            fl = fresh.get("floating", DEFAULT_FLOATING)
            ft = fresh.get("fieldTimestamps") or {}
            disk_float_ts = int(ft.get("floating") or 0)
            disk_style_ts = int(ft.get("spriteStyle") or 0)
            if fl.get("enabled") is False:
                self.root.destroy()
                return
            # Only apply external floating anchor/size/alpha/offset changes if newer than our local drag!
            if disk_float_ts >= self.local_float_ts:
                self.local_float_ts = disk_float_ts
                new_anchor = fl.get("anchor", "corner_br")
                if new_anchor != self.anchor:
                    self.anchor = new_anchor
                    self.reposition_for_anchor(force=True)
                new_size = self._snap_size(fl.get("size", self.size))
                if new_size != self.size:
                    self.set_size(new_size, persist=False)
                new_alpha = max(0.45, min(1.0, float(fl.get("alpha", 1.0))))
                if abs(new_alpha - self.alpha) > 0.01:
                    self.alpha = new_alpha
                    if not self.use_gdip:
                        self.root.wm_attributes("-alpha", self.alpha)
                self.follow_ag = bool(fl.get("followAntigravity", True))
            self.sulking = bool(fresh.get("sulking", False))
            qr_ts = int(fresh.get("lastQuickReplyTs", 0))
            if qr_ts > self.last_quick_reply_ts:
                self.last_quick_reply_ts = qr_ts
                self.pending_prompt_until = 0.0
                self.sulking = False
                snip = str(fresh.get("lastQuickReply") or "").strip()
                if snip:
                    self.set_pose("pat", 2.8)
                    self.say(snip, 4600)
            new_style = "pixel" if fresh.get("spriteStyle") == "pixel" else "original"
            if new_style != self.sprite_style and disk_style_ts >= self.local_style_ts:
                self.local_style_ts = disk_style_ts
                self.set_sprite_style(new_style, persist=False)
            new_outfit = fresh.get("outfit", "classic")
            if new_outfit != self.outfit:
                self.outfit = new_outfit
                self.refresh_outfit_visual()
            if disk_float_ts >= self.local_float_ts and not self.dragging:
                self.reposition_for_anchor(force=False)
        except Exception:
            pass

    def perform_quick_action(self, pose_id, msg):
        self.sleeping = False
        self.sulking = False
        self.set_pose(pose_id, 3.8)
        anim_id = "sing" if pose_id in ("music", "music_sing", "music_glow", "music_chill") else "pat"
        self.trigger_anim(anim_id, 2.8 if anim_id == "sing" else 2.0)
        self.jump_vy = 150.0 if pose_id in ("music_glow", "music_sing") else 115.0
        fx_map = {
            "music": ["♪", "♫", "✨"], "music_sing": ["♪", "♫", "♡"],
            "music_glow": ["★", "✦", "♫"], "music_chill": ["♬", "✨", "✧"],
            "code": ["★", "✨"], "shy": ["♡", "💗"], "curious": ["?", "✨"],
            "yawn": ["z", "Z"], "sulk": ["💢"],
        }
        rgb = 0xEC4899 if pose_id in ("music_sing", "music_glow") else 0x8B5CF6
        self.spawn_particles(fx_map.get(pose_id, ["✨"]), count=5, rgb=rgb)
        self.say(msg, 3400)

    def cycle_music_dance(self):
        cur_id = self.music_dance.get("id", "")
        idx = next((i for i, r in enumerate(MUSIC_DANCE_ROUTINES) if r["id"] == cur_id), -1)
        nxt = dict(MUSIC_DANCE_ROUTINES[(idx + 1) % len(MUSIC_DANCE_ROUTINES)])
        now = time.time()
        self.music_dance = nxt
        self.music_dance_start = now
        self.music_dance_until = now + random.uniform(5.2, 7.8)
        self.music_step_dir = random.choice([-1.0, 1.0])
        self.sleeping = False
        self.set_pose(nxt["pose"], 4.0)
        self.trigger_anim("sing", 3.2)
        self.jump_vy = 145.0
        self.spawn_particles(nxt.get("fx", ["♪", "♫"]), count=5, rgb=0xEC4899)
        self.say(f"💃 切换听歌舞步：{nxt['name']} ✨", 2800)

    def send_sys_media(self, action):
        if send_media_key is not None:
            send_media_key(action)
        lbl = {"prev": "⏮ 上一首", "playpause": "⏯ 播放/暂停", "next": "⏭ 下一首"}.get(action, action)
        self.set_pose("music", 2.0)
        self.spawn_particles(["♪", "♫"], count=3, rgb=0xEC4899)
        self.say(f"🎵 已切换外部播放器：{lbl}", 2000)

    def _get_local_tracks(self):
        folders = (self.st.get("music") or {}).get("folders") or []
        return scan_local_music_tracks(folders, max_tracks=120)

    def play_local_track(self, track, queue=None):
        if not self.media_sensor or not track:
            return
        q = queue if isinstance(queue, list) and queue else self._get_local_tracks()
        vol = float((self.st.get("music") or {}).get("volume", 0.7))
        pmode = str((self.st.get("music") or {}).get("playMode", "list"))
        self.active_ambient = "off"
        self.media_sensor.player.handle_command({
            "op": "play",
            "trackId": track.get("id", ""),
            "trackName": track.get("name", ""),
            "filePath": track.get("filePath", ""),
            "volume": vol,
            "playMode": pmode,
            "queue": q,
        })
        self.sleeping = False
        self.set_pose("music", 3.0)
        self.spawn_particles(["♪", "♫", "✨"], count=4, rgb=0xEC4899)
        self.say(f"💿 开始播放本地音乐：《{track.get('name', '')[:22]}》♪", 3200)

    def play_ambient_preset(self, preset):
        if not self.media_sensor:
            return
        if preset == "off" or preset == self.active_ambient:
            self.active_ambient = "off"
            self.media_sensor.player.handle_command({"op": "stop"})
            self.say("🔇 已关闭放松氛围音", 2000)
            return
        if ensure_ambient_wav is None:
            return
        labels = {"starlight_box": "🌌 星光八音盒", "soft_rain": "🌧️ 细雨夜读", "warm_fire": "🔥 深夜篝火"}
        wav_path = ensure_ambient_wav(GLOBAL_DIR, preset)
        vol = float((self.st.get("music") or {}).get("volume", 0.7))
        self.active_ambient = preset
        item = {"id": f"amb_{preset}", "name": labels.get(preset, preset), "filePath": wav_path}
        self.media_sensor.player.handle_command({
            "op": "play",
            "trackId": item["id"],
            "trackName": item["name"],
            "filePath": wav_path,
            "volume": vol,
            "playMode": "loop",
            "queue": [item],
        })
        self.sleeping = False
        self.set_pose("music_chill", 3.5)
        self.spawn_particles(["♬", "✨"], count=4, rgb=0x8B5CF6)
        self.say(f"🎵 已开启放松氛围音：{labels.get(preset, preset)} ✨", 3000)

    def set_jukebox_volume(self, vol):
        v = max(0.0, min(1.0, float(vol)))
        if self.media_sensor:
            self.media_sensor.player.handle_command({"op": "volume", "volume": v})
        ts = int(time.time() * 1000)
        def _upd(s):
            s.setdefault("music", {})["volume"] = round(v, 2)
            s.setdefault("fieldTimestamps", {})["music"] = ts
        self.st = save_global_state(_upd)
        self.last_mtime = os.path.getmtime(STATE_FILE)
        self.say(f"🔊 桌宠音量已调至 {int(round(v * 100))}%", 1800)

    def add_music_folder_dialog(self):
        self.menu_open = True
        self._demote_pet_for_overlay()
        try:
            picked = filedialog.askdirectory(parent=self.root, title="选择电脑本地音乐文件夹")
        except Exception:
            picked = ""
        finally:
            self.menu_open = False
            self.root.after(40, lambda: self.reposition_for_anchor(force=False))
        if not picked or not os.path.isdir(picked):
            return
        ts = int(time.time() * 1000)
        def _add(s):
            m = s.setdefault("music", {"folders": [], "volume": 0.7, "playMode": "list", "favorites": [], "ambientPreset": "off"})
            fl = list(m.get("folders") or [])
            if picked not in fl:
                fl.append(picked)
            m["folders"] = fl
            s.setdefault("fieldTimestamps", {})["music"] = ts
        self.st = save_global_state(_add)
        self.last_mtime = os.path.getmtime(STATE_FILE)
        tracks = self._get_local_tracks()
        self.say(f"📁 已添加歌单文件夹（共发现 {len(tracks)} 首本地音乐）♪", 3600)

    def smart_music_action(self, action):
        """Directly switch/toggle music right on top of the floating pet (local jukebox OR external PC player)."""
        snap = self.media_sensor.get_snapshot() if self.media_sensor else {}
        jb = snap.get("jukeboxState") or {}
        jb_active = bool(jb.get("playing") or (jb.get("paused") and jb.get("trackId")))
        if jb_active and self.media_sensor:
            if action == "playpause":
                res = self.media_sensor.player.handle_command({"op": "toggle"})
                self.say("▶ 继续播放本地点唱机 ♪" if res.get("playing") else "⏸ 已暂停本地点唱机", 2000)
            elif action in ("prev", "next"):
                res = self.media_sensor.player.handle_command({"op": action})
                nm = res.get("trackName") or ("上一首" if action == "prev" else "下一首")
                self.set_pose("music", 2.4)
                self.spawn_particles(["♪", "♫"], count=3, rgb=0xEC4899)
                self.say(f"{'⏮' if action == 'prev' else '⏭'} 已切换：《{nm[:22]}》♪", 2600)
            return
        if action == "playpause" and snap.get("smtcStatus") not in ("playing", "paused"):
            tracks = self._get_local_tracks()
            if tracks:
                self.play_local_track(tracks[0], tracks)
                return
        self.send_sys_media(action)

    def open_music_switcher_menu(self, rx, ry):
        """Open crisp direct music-switching menu right on top of the floating pet."""
        self.st = load_global_state()
        self.menu_open = True
        m = tk.Menu(self.root, tearoff=0)
        snap = self.media_sensor.get_snapshot() if self.media_sensor else {}
        jb = snap.get("jukeboxState") or {}
        now_title = str(snap.get("trackTitle") or "").strip()
        src_tag = "💿 本地点唱机" if jb.get("playing") else ("🎧 电脑播放器" if snap.get("smtcStatus") == "playing" else "🎵 待机")
        m.add_command(label=f"{src_tag}：{now_title[:26] if now_title else '未检测到正在播放'}", state="disabled")
        m.add_separator()
        m.add_command(label="⏮ 上一首", command=lambda: self.smart_music_action("prev"))
        m.add_command(label="⏸ 暂停" if snap.get("musicPlaying") else "▶ 播放 / 继续", command=lambda: self.smart_music_action("playpause"))
        m.add_command(label="⏭ 下一首", command=lambda: self.smart_music_action("next"))
        if jb.get("playing") or jb.get("paused"):
            m.add_command(label="⏹ 停止本地点唱机 / 氛围音", command=lambda: self.play_ambient_preset("off"))
        m.add_command(label=f"💃 切换听歌舞步（{self.music_dance.get('name', '踩点')}）", command=self.cycle_music_dance)
        m.add_separator()

        # Local PC music tracks directly switchable from the floating pet!
        tracks = self._get_local_tracks()
        tr_m = tk.Menu(m, tearoff=0)
        if tracks:
            cur_tid = jb.get("trackId", "")
            for tr in tracks[:28]:
                mark = "▶ " if (jb.get("playing") and tr["id"] == cur_tid) else "   "
                tr_m.add_command(label=f"{mark}{tr['name'][:34]}", command=lambda t=tr, q=tracks: self.play_local_track(t, q))
            if len(tracks) > 28:
                tr_m.add_command(label=f"… 共 {len(tracks)} 首（用 ⏮/⏭ 可继续切）", state="disabled")
        else:
            tr_m.add_command(label="（暂未扫描到本地歌曲，请点下方添加文件夹）", state="disabled")
        tr_m.add_separator()
        tr_m.add_command(label="📁 添加电脑本地音乐文件夹...", command=lambda: self.root.after(10, self.add_music_folder_dialog))
        m.add_cascade(label=f"📂 本地歌单点歌（{len(tracks)} 首）", menu=tr_m)

        # Relaxing ambient soundscapes directly playable on the floating pet!
        amb_m = tk.Menu(m, tearoff=0)
        for pid, plbl in [("starlight_box", "🌌 星光八音盒"), ("soft_rain", "🌧️ 细雨夜读"), ("warm_fire", "🔥 深夜篝火"), ("off", "🔇 关闭氛围音")]:
            mark = "● " if self.active_ambient == pid else "   "
            amb_m.add_command(label=f"{mark}{plbl}", command=lambda x=pid: self.play_ambient_preset(x))
        m.add_cascade(label="🌧️ 放松氛围白噪音", menu=amb_m)

        # Volume submenu
        cur_vol = int(round(float((self.st.get("music") or {}).get("volume", 0.7)) * 100))
        vol_m = tk.Menu(m, tearoff=0)
        for pct in (30, 50, 70, 90, 100):
            vol_m.add_command(label=f"{'✓ ' if abs(cur_vol - pct) <= 6 else '   '}{pct}%", command=lambda p=pct: self.set_jukebox_volume(p / 100.0))
        m.add_cascade(label=f"🔊 音量调节（{cur_vol}%）", menu=vol_m)

        # Explicit external PC player controls
        ext_m = tk.Menu(m, tearoff=0)
        ext_m.add_command(label="⏮ 外部播放器上一首", command=lambda: self.send_sys_media("prev"))
        ext_m.add_command(label="⏯ 外部播放器播放 / 暂停", command=lambda: self.send_sys_media("playpause"))
        ext_m.add_command(label="⏭ 外部播放器下一首", command=lambda: self.send_sys_media("next"))
        m.add_cascade(label="🎧 电脑外部音乐软件控制", menu=ext_m)

        self.popup_menu_above_pet(m, rx, ry)

    def toggle_pref(self, key):
        ts = int(time.time() * 1000)
        def _upd(s):
            pr = s.setdefault("preferences", {"sceneAwareness": True, "musicSync": True, "beatSensitivity": "normal", "autoIdleActions": True})
            pr[key] = not bool(pr.get(key, True))
            s.setdefault("fieldTimestamps", {})["preferences"] = ts
        self.st = save_global_state(_upd)
        self.last_mtime = os.path.getmtime(STATE_FILE)
        val = bool((self.st.get("preferences") or {}).get(key, True))
        names = {"musicSync": "跟随电脑音乐律动", "sceneAwareness": "本地前台场景感知", "autoIdleActions": "自主待机微动作"}
        self.say(f"⚙️ {names.get(key, key)}：{'已开启 ✨' if val else '已关闭'}", 2400)

    def tick(self):
        now = time.time()
        perf_now = time.perf_counter()
        dt = max(0.004, min(0.05, perf_now - self.last_frame_ts))
        self.last_frame_ts = perf_now

        if self.pose_until > 0 and now >= self.pose_until:
            self.pose = "sleep" if self.sleeping else ("sulk" if self.sulking else ("cheer" if self.active_job else "idle"))
            self.pose_until = 0.0
            if not self.use_gdip and self.pose in self.sprites:
                self.canvas.itemconfig(self.img_item, image=self.sprites[self.pose])

        # 1. Gravity & bouncy landing on jump_y
        if self.jump_y > 0.0 or self.jump_vy != 0.0:
            self.jump_vy -= 980.0 * dt
            self.jump_y += self.jump_vy * dt
            if self.jump_y <= 0.0:
                imp = abs(self.jump_vy)
                self.jump_y = 0.0
                self.jump_vy = 0.0
                if imp > 90.0:
                    self.scale_x = min(1.22, 1.0 + imp * 0.0007)
                    self.scale_y = max(0.80, 1.0 - imp * 0.0007)

        # 2. Target transforms (2nd-order spring physics for plush Q-bouncy feel!)
        target_sx, target_sy, target_rot = 1.0, 1.0, 0.0
        extra_bob = 0.0

        # Expressive active interaction choreographies
        if self.anim_mode and now < self.anim_until:
            elapsed = now - self.anim_start
            self.anim_fx_accum += dt
            if self.anim_mode == "pat":
                target_rot = math.sin(elapsed * 14.0) * 6.5
                target_sx = 1.04 + math.sin(elapsed * 12.0) * 0.05
                target_sy = 0.96 - math.sin(elapsed * 12.0) * 0.05
            elif self.anim_mode == "tail":
                target_rot = math.sin(elapsed * 18.0) * 9.5
            elif self.anim_mode == "poke":
                target_rot = math.sin(elapsed * 22.0) * 8.0 * max(0.0, 1.0 - elapsed)
            elif self.anim_mode == "eat":
                chomp = abs(math.sin(elapsed * 10.5))
                target_sx = 1.0 + chomp * 0.08
                target_sy = 1.0 - chomp * 0.06
                target_rot = math.sin(elapsed * 7.0) * 3.5
            elif self.anim_mode == "rps":
                beat = abs(math.sin(elapsed * 14.0))
                extra_bob = beat * 11.0
                target_rot = math.sin(elapsed * 14.0) * 8.0
                target_sx = 1.0 - beat * 0.06
                target_sy = 1.0 + beat * 0.07
            elif self.anim_mode == "magic":
                if elapsed < 0.62:
                    prog = elapsed / 0.62
                    target_rot = math.sin(elapsed * 28.0) * (10.0 + prog * 8.0)
                    target_sx = 1.0 + prog * 0.14
                    target_sy = 1.0 - prog * 0.14
                else:
                    target_rot = math.sin(elapsed * 10.0) * 6.0
            elif self.anim_mode == "sing":
                target_rot = math.sin(elapsed * 5.2) * 7.2
                beat = abs(math.sin(elapsed * 5.2))
                extra_bob = beat * 8.0
                target_sx = 1.0 - beat * 0.04
                target_sy = 1.0 + beat * 0.045
                self.facing = -1.0 if (int(elapsed * 0.65) % 2 == 1) else 1.0
                if self.anim_fx_accum >= 0.55:
                    self.anim_fx_accum = 0.0
                    self.spawn_particles(["♪", "♫", "✦", "♡"], count=2, rgb=random.choice([0xEC4899, 0x7C3AED, 0xD97706]))
        elif self.anim_mode:
            self.anim_mode = ""
            if not self.patrol_mode:
                self.facing = 1.0

        # 3. Calm, Smooth Autonomous Patrol State Machine (ZERO wall-slam, ZERO manic flipping!)
        if self.patrol_mode and not self.sleeping and not self.dragging:
            if now >= self.patrol_state_until:
                roll = random.random()
                self.patrol_state_start = now
                self.patrol_look_turned = False
                if self.patrol_state in ("walk", "hop_skip") and roll < 0.36:
                    self.patrol_state = "look_around"
                    self.patrol_state_until = now + random.uniform(2.4, 3.8)
                    if random.random() < 0.45 and not self.bubble_text:
                        self.say(random.choice([
                            "巡逻中~ 工作台星光一切正常 ✨",
                            "哒哒哒~ 发现一颗野生星星 ⭐！",
                            "主人加油写代码，我替你四处放哨 🦊",
                            "甩甩蓬松大尾巴，巡游真开心 ♡",
                        ]), 2600)
                elif roll < 0.44:
                    # Single cute celebratory hop (NO rapid 9Hz flipping!)
                    self.patrol_state = "happy_hop"
                    self.patrol_state_until = now + 0.95
                    self.jump_vy = 145.0
                    self.pose = "cheer"
                    self.pose_until = now + 0.95
                    self.spawn_particles(["✨", "★", "♡"], count=4, rgb=0x8B5CF6)
                elif roll < 0.60:
                    self.patrol_state = "hop_skip"
                    self.patrol_state_until = now + random.uniform(1.8, 3.0)
                    if random.random() < 0.30:
                        self.patrol_dir *= -1.0
                    self.pose = "cheer"
                    self.pose_until = now + 1.8
                else:
                    self.patrol_state = "walk"
                    self.patrol_state_until = now + random.uniform(3.2, 5.6)
                    if random.random() < 0.22:
                        self.patrol_dir *= -1.0

            if self.patrol_state in ("walk", "hop_skip"):
                is_skip = (self.patrol_state == "hop_skip")
                speed = 90.0 if is_skip else 62.0
                vx, _vy, vw, _vh = self.cached_bounds
                # Always patrol strictly within unobstructed visible screen bounds (NEVER run into edge wall!)
                min_off = max(-360.0, float(vx + 16 - self.base_x))
                max_off = min(360.0, float(vx + vw - self.win_width() - 16 - self.base_x))
                if min_off > max_off:
                    min_off = max_off = 0.0
                self.patrol_offset += self.patrol_dir * speed * dt
                if self.patrol_offset >= max_off:
                    self.patrol_offset = max_off
                    self.patrol_dir = -1.0
                elif self.patrol_offset <= min_off:
                    self.patrol_offset = min_off
                    self.patrol_dir = 1.0
                self.facing = 1.0 if self.patrol_dir >= 0 else -1.0
                self.patrol_phase += dt * (6.8 if is_skip else 5.2)
                arc = abs(math.sin(self.patrol_phase))
                extra_bob = max(extra_bob, arc * (11.0 if is_skip else 5.5))
                target_rot += math.sin(self.patrol_phase) * (5.8 if is_skip else 4.2)
                sq = (0.5 - arc) * (0.07 if is_skip else 0.05)
                target_sx *= (1.0 + sq)
                target_sy *= (1.0 - sq)
                self.patrol_step_fx += dt
                if self.patrol_step_fx >= (0.95 if is_skip else 1.35):
                    self.patrol_step_fx = 0.0
                    self.spawn_particles(["✨", "★"] if is_skip else ["✦", "·"], count=1, rgb=(0xD97706 if is_skip else 0x8B5CF6), spread_x=16, spread_y=6, base_y_ratio=0.08)
                self.win_x = max(vx, min(vx + vw - self.win_width(), int(round(self.base_x + self.patrol_offset))))
                if not self.use_gdip:
                    self.apply_geometry()
            elif self.patrol_state == "look_around":
                # Smooth single head-turn halfway through curious pause
                dur = max(0.5, self.patrol_state_until - self.patrol_state_start)
                if (now - self.patrol_state_start) / dur >= 0.5 and not self.patrol_look_turned:
                    self.patrol_look_turned = True
                    self.facing = -self.facing
                target_rot += math.sin(now * 2.8) * 3.2
                extra_bob = max(extra_bob, (0.5 + 0.5 * math.sin(now * 2.4)) * 2.2)
            elif self.patrol_state == "happy_hop":
                el = now - self.patrol_state_start
                target_rot += math.sin(el * 9.0) * 5.5
        else:
            # v6.0 Silky-Smooth CoreAudio 8-Routine Music Dance Choreography (monotonic phase, zero window-fighting!)
            prefs = self.st.get("preferences") or {}
            snap = self.media_sensor.get_snapshot() if self.media_sensor else {}
            m_playing = bool(snap.get("musicPlaying")) and bool(prefs.get("musicSync", True))
            music_poses = ("music", "music_sing", "music_glow", "music_chill")
            if m_playing and not self.sleeping and not self.dragging:
                sens = prefs.get("beatSensitivity", "normal")
                mul = 1.25 if sens == "party" else (0.65 if sens == "soft" else 1.0)
                peak = float(snap.get("audioPeak", 0.0))
                beat = float(snap.get("beatPulse", 0.0))
                tgt_bpm = max(72.0, min(156.0, float(snap.get("beatBpmEst", 108))))
                self.music_phase, self.music_smooth_bpm = advance_music_phase(self.music_phase, self.music_smooth_bpm, tgt_bpm, dt)
                bps = self.music_smooth_bpm / 60.0
                ph = self.music_phase
                wave = (0.5 + 0.5 * math.sin(ph)) ** 2
                raw_energy = min(1.0, max(beat, peak * 1.1, wave * 0.35))
                energy = min(1.25, raw_energy * mul)

                if self.music_hop_cd > 0.0:
                    self.music_hop_cd = max(0.0, self.music_hop_cd - dt)
                if now >= self.music_dance_until:
                    pick_e = max(0.55, raw_energy) if sens == "party" else (0.12 if sens == "soft" else raw_energy)
                    self.music_dance = dict(pick_next_music_dance(self.music_dance.get("id", ""), energy=pick_e, is_ambient=(sens == "soft" and peak < 0.14)))
                    self.music_dance_start = now
                    self.music_dance_until = now + random.uniform(5.5, 8.5)
                    self.music_step_dir = random.choice([-1.0, 1.0])
                    self.facing = 1.0

                rid = self.music_dance.get("id", "head_nod")
                el = now - self.music_dance_start
                tgt_step_x = 0.0
                if not self.anim_mode:
                    if rid == "head_nod":
                        nod = abs(math.sin(ph * 0.5)) ** 1.4
                        extra_bob = max(extra_bob, min(12.0, nod * 7.5 * mul))
                        target_rot += math.sin(ph * 0.25) * 5.2 * mul
                        target_sx *= (1.0 + (0.45 - nod) * 0.065)
                        target_sy *= (1.0 + (nod - 0.45) * 0.075)
                    elif rid == "sway_groove":
                        sw = math.sin(ph * 0.25)
                        target_rot += sw * 8.5 * mul
                        extra_bob = max(extra_bob, (0.5 + 0.5 * math.cos(ph * 0.5)) * 5.5 * mul)
                        target_sx *= (1.0 - abs(sw) * 0.03)
                        target_sy *= (1.0 + abs(sw) * 0.035)
                    elif rid == "side_step":
                        step_osc = math.sin(ph * 0.25)
                        step_vel = math.cos(ph * 0.25) * self.music_step_dir
                        step_hop = abs(math.sin(ph * 0.5))
                        if abs(step_vel) > 0.25:
                            self.facing = 1.0 if step_vel > 0 else -1.0
                        extra_bob = max(extra_bob, step_hop * 7.5 * mul)
                        target_rot += math.sin(ph * 0.25) * 5.8 * mul
                        target_sx *= (1.0 + (0.4 - step_hop) * 0.045)
                        target_sy *= (1.0 + (step_hop - 0.4) * 0.055)
                        # Pure in-canvas horizontal groove (NEVER moves Win32 window or fights anchor!)
                        tgt_step_x = step_osc * min(16.0, self.size * 0.09) * self.music_step_dir
                    elif rid == "hop_bounce":
                        # Clean beat-timed gravity hops without stacking high-freq bobbing!
                        target_rot += math.sin(ph * 0.25) * 6.0 * mul
                        if self.jump_y <= 0.0 and self.music_hop_cd <= 0.0 and (beat > 0.52 or math.sin(ph * 0.5) > 0.94):
                            self.jump_vy = 135.0 + min(35.0, energy * 25.0)
                            self.music_hop_cd = max(0.85, 2.0 / bps)
                    elif rid == "glow_cheer":
                        # Smooth half-beat concert wave (NO 2.5Hz shiver!)
                        cw = math.sin(ph * 0.5)
                        pump = abs(cw)
                        target_rot += cw * 7.8 * mul
                        extra_bob = max(extra_bob, pump * 8.5 * mul)
                        target_sx *= (1.0 - pump * 0.04)
                        target_sy *= (1.0 + pump * 0.055)
                        self.facing = 1.0 if (int(el / 2.2) % 2 == 0) else -1.0
                    elif rid == "idol_spin":
                        prog = (el % 3.2) / 3.2
                        self.facing = 1.0 if prog < 0.5 else -1.0
                        target_rot += math.sin(prog * math.pi * 2.0) * 8.0 * mul
                        extra_bob = max(extra_bob, math.sin(prog * math.pi) * 9.5 * mul)
                        target_sx *= (1.0 - math.sin(prog * math.pi) * 0.05)
                        target_sy *= (1.0 + math.sin(prog * math.pi) * 0.065)
                    elif rid == "chorus_sing":
                        sway = math.sin(ph * 0.25)
                        passion = (0.5 + 0.5 * math.sin(ph * 0.5)) ** 2
                        target_rot += sway * 7.2 * mul
                        extra_bob = max(extra_bob, passion * 7.5 * mul)
                        target_sy *= (1.0 + passion * 0.06)
                        target_sx *= (1.0 - passion * 0.04)
                    else:
                        # chill_float
                        lev = 0.5 + 0.5 * math.sin(ph * 0.2)
                        extra_bob = max(extra_bob, 4.0 + lev * 8.0)
                        target_rot += math.sin(ph * 0.15) * 4.8
                        target_sx *= (1.0 - lev * 0.022)
                        target_sy *= (1.0 + lev * 0.028)

                self.music_step_offset += (tgt_step_x - self.music_step_offset) * min(1.0, dt * 8.0)

                want_pose = self.music_dance.get("pose", "music")
                if self.pose_until <= 0 and not self.active_job and self.pose != want_pose and want_pose in ALL_POSES:
                    self.pose = want_pose
                self.music_note_accum += dt
                tier = self.music_dance.get("tier", "groove")
                n_period = 0.65 if tier == "hype" else (1.20 if tier == "calm" else 0.90)
                if self.music_note_accum >= (n_period * 0.78 if sens == "party" else n_period) and (beat > 0.28 or peak > 0.12):
                    self.music_note_accum = 0.0
                    fx_pool = self.music_dance.get("fx") or ["♪", "♫", "♬", "✨"]
                    self.spawn_particles(fx_pool, count=1, rgb=random.choice([0xEC4899, 0x8B5CF6, 0xD97706]))
                self.music_mood_accum += dt
                if self.music_mood_accum >= 90.0:
                    self.music_mood_accum = 0.0
                    save_global_state(lambda s: s.__setitem__("mood", min(100.0, float(s.get("mood", 85)) + 1.0)))
                tr_t = str(snap.get("trackTitle") or "").strip()
                if tr_t and tr_t != self.last_track_announced:
                    self.last_track_announced = tr_t
                    if not self.bubble_text:
                        self.say(f"🎵 正在听：《{tr_t[:24]}》~ {self.music_dance.get('name', '跟着踩点摇摆')} ♪", 3600)
            else:
                if abs(self.music_step_offset) > 0.2:
                    self.music_step_offset *= max(0.0, 1.0 - dt * 10.0)
                else:
                    self.music_step_offset = 0.0
                if self.pose in music_poses and self.pose_until <= 0 and not self.sleeping:
                    self.pose = "idle"
                    self.facing = 1.0
                # Gentle living breathing + 12 autonomous idle micro-animations
                breath = math.sin(now * (1.7 if self.sleeping else 2.8))
                target_sx *= (1.0 - breath * (0.020 if self.sleeping else 0.015))
                target_sy *= (1.0 + breath * (0.022 if self.sleeping else 0.018))
                if not self.anim_mode and not self.sleeping and not self.dragging and prefs.get("autoIdleActions", True):
                    if self.idle_routine and now < self.idle_routine_until:
                        el = now - self.idle_routine_start
                        dur = max(0.5, self.idle_routine_until - self.idle_routine_start)
                        rn = self.idle_routine
                        if rn == "ear_twitch":
                            tw = math.sin(el * 24.0) * max(0.0, 1.0 - el / dur)
                            target_rot += tw * 6.5
                            target_sy *= (1.0 + abs(tw) * 0.05)
                        elif rn == "look_around":
                            self.facing = -1.0 if el < dur * 0.5 else 1.0
                            target_rot += math.sin(el * 3.5) * 4.5
                        elif rn == "stretch":
                            p = math.sin((el / dur) * math.pi)
                            target_sy *= (1.0 + p * 0.14)
                            target_sx *= (1.0 - p * 0.09)
                            extra_bob = max(extra_bob, p * 6.0)
                        elif rn == "happy_hop":
                            hop = abs(math.sin(el * 8.5))
                            extra_bob = max(extra_bob, hop * 15.0)
                            target_sx *= (1.0 - hop * 0.06)
                            target_sy *= (1.0 + hop * 0.07)
                        elif rn == "spin_twirl":
                            self.facing = -1.0 if (el / dur) < 0.5 else 1.0
                            target_rot += math.sin((el / dur) * math.pi * 2.0) * 10.0
                            extra_bob = max(extra_bob, math.sin((el / dur) * math.pi) * 9.0)
                        elif rn == "tail_wag":
                            target_rot += math.sin(el * 11.0) * 7.0
                        elif rn == "hum_tune":
                            target_rot += math.sin(el * 5.2) * 6.0
                            extra_bob = max(extra_bob, abs(math.sin(el * 5.2)) * 4.0)
                            if not self.idle_fx_done and el > 0.45:
                                self.idle_fx_done = True
                                self.spawn_particles(["♪", "♫"], count=1, rgb=0xA855F7)
                        elif rn == "daydream_nod":
                            if el < dur * 0.72:
                                target_rot += math.sin(el * 2.4) * 9.0
                                target_sy *= 0.96
                            else:
                                extra_bob = max(extra_bob, 10.0)
                                target_sy *= 1.08
                        elif rn == "yawn_drowsy":
                            target_sy *= (1.0 + math.sin((el / dur) * math.pi) * 0.06)
                        elif rn == "sulk_stomp":
                            st = abs(math.sin(el * 12.0))
                            extra_bob = max(extra_bob, st * 7.0)
                            target_rot += math.sin(el * 12.0) * 6.0
                    elif self.idle_routine:
                        self.idle_last_name = self.idle_routine
                        self.idle_routine = ""
                        self.facing = 1.0
                        self.idle_next_trigger = now + random.uniform(7.5, 15.5)
                    elif now >= self.idle_next_trigger and self.pose_until <= 0:
                        hr = time.localtime().tm_hour
                        if self.sulking or float(self.st.get("hunger", 80)) < 28:
                            nxt = "sulk_stomp"
                        elif float(self.st.get("energy", 85)) < 42 or hr >= 23 or hr <= 4 or int(snap.get("afkSec", 0)) >= 300:
                            nxt = "yawn_drowsy"
                        else:
                            pool = [x for x in ("breath_soft", "ear_twitch", "look_around", "stretch", "happy_hop", "spin_twirl", "tail_wag", "hum_tune", "daydream_nod") if x != self.idle_last_name]
                            nxt = random.choice(pool)
                        dur = random.uniform(1.8, 3.4)
                        self.idle_routine = nxt
                        self.idle_routine_start = now
                        self.idle_routine_until = now + dur
                        self.idle_fx_done = False
                        if nxt == "look_around":
                            self.set_pose("curious", dur)
                        elif nxt == "yawn_drowsy":
                            self.set_pose("yawn", dur)
                            self.spawn_particles(["z", "Z"], count=2, rgb=0x6366F1)
                        elif nxt == "sulk_stomp":
                            self.set_pose("sulk", dur)
                            self.spawn_particles(["💢"], count=1, rgb=0xE11D48)
                        elif nxt == "spin_twirl":
                            self.set_pose("cheer", dur)
                            self.spawn_particles(["✨", "★"], count=3, rgb=0x8B5CF6)
                elif not self.anim_mode:
                    target_rot += math.sin(now * (1.1 if self.sleeping else 1.9)) * (1.2 if self.sleeping else 2.0)
                    extra_bob = max(extra_bob, (0.5 + 0.5 * breath) * (2.0 if self.sleeping else 3.2))

            # Local foreground scene, AFK & continuous coding awareness (throttled & non-intrusive)
            if self.media_sensor and not self.dragging:
                afk = int(snap.get("afkSec", 0))
                if afk >= 900 and not self.sleeping and not self.active_job:
                    self.sleeping = True
                    self.was_afk_sleeping = True
                    self.pose = "sleep"
                    self.say("主人离开一会儿啦…我先蜷起来眯会儿，回来叫我哦 💤", 4000)
                elif afk < 10 and self.was_afk_sleeping:
                    self.was_afk_sleeping = False
                    self.sleeping = False
                    self.set_pose("cheer", 2.8)
                    self.jump_vy = 140.0
                    self.say("欢迎回来主人！我一直乖乖守着屏幕哦 ✨♡", 3400)
                sc = str(snap.get("sceneCategory") or "other")
                if sc == "coding" and afk < 60:
                    self.coding_active_sec += dt
                    if self.coding_active_sec >= 5400.0:
                        self.coding_active_sec = 0.0
                        self.set_pose("yawn", 3.5)
                        self.say("主人已经连续写代码 90 分钟啦！起来喝口水伸个懒腰吧 ☕✨", 5200)
                elif afk >= 180:
                    self.coding_active_sec = 0.0
                if prefs.get("sceneAwareness", True) and not self.sleeping and not m_playing and sc != "other" and sc != self.last_scene_seen and (now - self.last_scene_remark_t) > 95.0:
                    self.last_scene_seen = sc
                    self.last_scene_remark_t = now
                    sc_map = {
                        "coding": ("code", "💻 看到主人在认真敲代码，我也打开小本本陪你一起肝 ✨"),
                        "music": ("music", "🎧 切到音乐软件啦~ 放首歌让我跟着节奏摇摆吧 ♪"),
                        "video": ("eat", "🍿 主人在看视频放松嘛？我也捧起小零食陪你看~"),
                        "gaming": ("cheer", "🎮 哇开黑/玩游戏啦！Gemini 娘在旁边给你疯狂打 call ✨"),
                        "reading": ("curious", "📖 查阅资料中…需要我举起放大镜帮忙找重点吗？"),
                    }
                    if sc in sc_map and not self.bubble_text:
                        sp, stxt = sc_map[sc]
                        self.set_pose(sp, 3.6)
                        self.say(stxt, 4000)

        # Smoothly blend bob & facing + integrate 2nd-order springs
        self.current_bob += (extra_bob - self.current_bob) * min(1.0, dt * 16.0)
        self.visual_facing += (self.facing - self.visual_facing) * min(1.0, dt * 14.0)
        stiff, damp = 150.0, 14.0
        self.sx_v += ((target_sx - self.scale_x) * stiff - self.sx_v * damp) * dt
        self.sy_v += ((target_sy - self.scale_y) * stiff - self.sy_v * damp) * dt
        self.rot_v += ((target_rot - self.rot_deg) * 120.0 - self.rot_v * 12.0) * dt
        self.scale_x = max(0.75, min(1.28, self.scale_x + self.sx_v * dt))
        self.scale_y = max(0.75, min(1.28, self.scale_y + self.sy_v * dt))
        self.rot_deg = max(-20.0, min(20.0, self.rot_deg + self.rot_v * dt))

        # Update floating particles
        if self.particles:
            alive_p = []
            for p in self.particles:
                p["life"] += dt
                if p["life"] < p["max_life"]:
                    p["x"] += p["vx"] * dt
                    p["y"] += p["vy"] * dt
                    p["vy"] *= 0.96
                    p["alpha"] = max(0.0, 1.0 - (p["life"] / p["max_life"]) ** 1.3)
                    alive_p.append(p)
            self.particles = alive_p

        if self.use_gdip:
            self.render_gdip_frame()
        else:
            cx = self.win_width() // 2
            cy = self.sprite_bottom_y() - (self.jump_y + self.current_bob)
            self.canvas.coords(self.img_item, cx, cy)
            self.canvas.coords(self.outfit_item, cx, cy)

        # Live disk sync every 300ms; Win32 EnumWindows anchor check throttled to 800ms during patrol so 60fps never hitches!
        if now - self.last_sync_check >= 0.30:
            self.last_sync_check = now
            self.sync_from_disk()
            if not self.dragging:
                reanchor_interval = 0.80 if (self.patrol_mode and not self.sleeping) else 0.30
                if now - self.last_reanchor_check >= reanchor_interval:
                    self.last_reanchor_check = now
                    self.reposition_for_anchor(force=False)

        # 1s job timer, proactive speech & sulking check
        if now - self.last_sec_tick >= 1.0:
            self.last_sec_tick = now
            # Check if pending proactive speech was ignored -> sulk ("生小气")!
            if self.pending_prompt_until > 0 and now >= self.pending_prompt_until:
                self.pending_prompt_until = 0.0
                self.sulking = True
                def _sulk_patch(s):
                    s["sulking"] = True
                    s["mood"] = max(0.0, float(s.get("mood", 85)) - 10.0)
                self.st = save_global_state(_sulk_patch)
                self.last_mtime = os.path.getmtime(STATE_FILE)
                self.set_pose("poke", 3.5)
                self.say("哼！叫了你好久都不理我，Gemini 娘生小气啦！(｀へ´) 摸头或喂零食才哄得好！", 5400)

            # Proactive speech in floating window (even when inline card is closed!)
            if not self.sleeping and not self.active_job and not self.menu_open and now >= self.next_proactive_at:
                self.next_proactive_at = now + random.uniform(48, 82)
                if self.sulking:
                    self.set_pose("poke", 2.4)
                    self.say(random.choice(SULK_MUMBLES), 4400)
                else:
                    h_val = float(self.st.get("hunger", 80))
                    e_val = float(self.st.get("energy", 85))
                    if h_val < 22:
                        self.set_pose("poke", 2.2)
                        self.say(f"肚子咕咕叫啦（饱食度 {int(h_val)}%），右键喂我点好吃的嘛 🍚", 4800)
                    elif e_val < 20:
                        self.set_pose("sleep", 2.2)
                        self.say(f"有点困困了（精力 {int(e_val)}%），右键点「💤 哄睡」让我补觉吧~", 4800)
                    elif random.random() < 0.25:
                        tel = load_telemetry_summary()
                        if tel["agyText"]:
                            self.set_pose("cheer", 2.2)
                            self.say(f"悄悄播报 ✨ {tel['agyText']}", 5000)
                        else:
                            self.pending_prompt_until = now + 38.0
                            self.set_pose("cheer", 2.4)
                            self.say(random.choice(PROACTIVE_PROMPTS), 6500)
                    else:
                        self.pending_prompt_until = now + 38.0
                        self.set_pose("cheer", 2.4)
                        self.say(random.choice(PROACTIVE_PROMPTS), 6500)

            if self.active_job:
                self.active_job["remaining"] -= 1
                if self.active_job["remaining"] <= 0:
                    done = self.active_job
                    self.active_job = None
                    self.grant_reward(done["coins"], done["xp"], "jobsDone", mood_delta=10)
                    self.set_pose("pat", 2.8)
                    self.say(f"打工「{done['name']}」完成！+{done['coins']}🪙 +{done['xp']}XP 🎉", 4200)

            # Gentle passive decay when inline card isn't actively writing every second
            if (now - self.last_mtime) > 4.0:
                if self.sleeping:
                    self.st = save_global_state(lambda s: s.update({"energy": min(100.0, float(s.get("energy", 80)) + 4.5)}))
                    self.last_mtime = os.path.getmtime(STATE_FILE)
                    if float(self.st.get("energy", 100)) >= 100:
                        self.sleeping = False
                        self.set_pose("idle", 0)
                        self.say("睡饱醒来啦 ✨ 精力 100%！", 3000)
                elif self.sulking:
                    self.st = save_global_state(lambda s: s.update({"mood": max(0.0, float(s.get("mood", 60)) - 0.15)}))
                    self.last_mtime = os.path.getmtime(STATE_FILE)

        # 16ms (~60 FPS) butter-smooth animation & patrol loop!
        self.root.after(16, self.tick)


def find_chromium_app_exe():
    """Find installed Microsoft Edge or Google Chrome binary for native --app quick-chat window."""
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
    ]
    for p in candidates:
        if p and os.path.isfile(p):
            return p
    return None


QUICK_CHAT_HTML = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>🦊 Gemini 娘 · AI 快捷对话</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    background: #FAF6FA; color: #272142;
    font-family: "Microsoft YaHei UI", "PingFang SC", system-ui, -apple-system, sans-serif;
    font-size: 13.5px;
  }
  .wrap { display: flex; flex-direction: column; height: 100dvh; width: 100%; }
  .top {
    flex: 0 0 auto; padding: 8px 10px 6px;
    background: linear-gradient(90deg, #F4ECFF, #FFF5FB);
    border-bottom: 1px dashed rgba(125, 110, 185, 0.35);
    display: flex; flex-direction: column; gap: 6px;
  }
  .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pill {
    border: 1px solid rgba(88, 73, 184, 0.28); background: #fff; color: #272142;
    border-radius: 999px; padding: 3px 9px; font-size: 12px; font-weight: 600; cursor: pointer;
    transition: all 0.12s ease;
  }
  .pill:hover { border-color: #5849B8; color: #5849B8; }
  .pill.active { background: #1E6E58; color: #fff; border-color: #1E6E58; }
  .pill.fun { background: #FFF8EB; border-color: rgba(217,155,38,0.45); color: #8A5300; }
  select.model-sel {
    flex: 1; min-width: 140px; height: 28px; padding: 0 8px; border-radius: 8px;
    border: 1px solid rgba(125, 110, 185, 0.35); background: #fff; color: #272142;
    font-family: ui-monospace, Consolas, monospace; font-size: 12px;
  }
  .btn-sm {
    height: 28px; padding: 0 9px; border-radius: 8px; border: 1px solid rgba(88,73,184,0.32);
    background: #fff; color: #5849B8; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .btn-sm:hover { background: #F1ECFF; }
  .cost-bar {
    font-size: 11.5px; color: #5849B8; background: rgba(88,73,184,0.08);
    padding: 4px 8px; border-radius: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .feed {
    flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 10px 12px;
    display: flex; flex-direction: column; gap: 10px;
  }
  .msg { display: flex; flex-direction: column; max-width: 90%; gap: 3px; }
  .msg.user { align-self: flex-end; align-items: flex-end; }
  .msg.assistant { align-self: flex-start; align-items: flex-start; }
  .meta { font-size: 11px; color: #786F96; }
  .bubble {
    padding: 8px 12px; border-radius: 14px; line-height: 1.55; word-break: break-word;
    user-select: text; -webkit-user-select: text;
  }
  .msg.user .bubble { background: #5849B8; color: #fff; border-bottom-right-radius: 4px; }
  .msg.assistant .bubble {
    background: #fff; color: #272142; border: 1px solid rgba(125, 110, 185, 0.28);
    border-bottom-left-radius: 4px; box-shadow: 0 2px 8px rgba(45, 32, 95, 0.06);
  }
  .bubble pre {
    margin: 6px 0; padding: 8px 10px; border-radius: 8px; overflow-x: auto;
    background: #F4F1FA; border: 1px solid rgba(125,110,185,0.22);
    font-family: ui-monospace, Consolas, monospace; font-size: 12px;
  }
  .bubble code {
    background: rgba(88,73,184,0.1); padding: 1px 4px; border-radius: 4px;
    font-family: ui-monospace, Consolas, monospace; font-size: 12px;
  }
  .bubble pre code { background: none; padding: 0; }
  .composer {
    flex: 0 0 auto; padding: 8px 10px 10px;
    background: #fff; border-top: 1px solid rgba(125, 110, 185, 0.25);
    display: flex; gap: 8px; align-items: flex-end;
  }
  textarea {
    flex: 1; resize: none; min-height: 40px; max-height: 120px; padding: 8px 10px;
    border-radius: 10px; border: 1.5px solid rgba(125, 110, 185, 0.36);
    font-family: inherit; font-size: 13.5px; line-height: 1.4; color: #272142; background: #FDFBFF;
    outline: none;
  }
  textarea:focus { border-color: #5849B8; background: #fff; }
  .send-btn {
    height: 40px; padding: 0 16px; border: none; border-radius: 10px;
    background: #5849B8; color: #fff; font-size: 13.5px; font-weight: 700; cursor: pointer;
  }
  .send-btn:hover { background: #493AA8; }
  .send-btn:disabled { opacity: 0.55; cursor: not-allowed; }
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <div class="row" style="justify-content:space-between;">
      <div id="envRow" class="row"></div>
      <div class="row">
        <button class="pill fun" id="btnPat" title="摸头 +3🪙">💕摸头</button>
        <button class="pill fun" id="btnRps" title="来一局猜拳">✊猜拳</button>
        <button class="pill fun" id="btnMagic" title="星光变魔术">🪄魔术</button>
      </div>
    </div>
    <div class="row">
      <select id="modelSel" class="model-sel"></select>
      <button id="pullBtn" class="btn-sm">🔄 拉取全模型</button>
    </div>
    <div id="costBar" class="cost-bar">读取额度与费用中…</div>
  </div>
  <div id="feed" class="feed"></div>
  <div class="composer">
    <textarea id="inp" rows="1" placeholder="输入消息回车发送（支持中文输入法，Shift+Enter 换行）…"></textarea>
    <button id="sendBtn" class="send-btn">发送</button>
  </div>
</div>
<script>
const TOKEN = new URLSearchParams(location.search).get("t") || "";
async function api(path, body) {
  const opts = { method: body !== undefined ? "POST" : "GET", headers: { "X-Token": TOKEN } };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(path, opts);
  return await r.json();
}
function esc(s) {
  return String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function renderMd(raw) {
  let s = esc(raw);
  s = s.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, _l, code) => `<pre><code>${code}</code></pre>`);
  s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\n/g, "<br>");
  return s;
}
const feed = document.getElementById("feed");
const inp = document.getElementById("inp");
const sendBtn = document.getElementById("sendBtn");
const envRow = document.getElementById("envRow");
const modelSel = document.getElementById("modelSel");
const costBar = document.getElementById("costBar");
let busy = false;

function addMsg(role, sender, text, meta) {
  const row = document.createElement("div");
  row.className = "msg " + (role === "user" ? "user" : "assistant");
  const m = document.createElement("div");
  m.className = "meta";
  m.textContent = meta ? `${sender} · ${meta}` : sender;
  const b = document.createElement("div");
  b.className = "bubble";
  b.innerHTML = role === "user" ? esc(text).replace(/\n/g, "<br>") : renderMd(text);
  row.appendChild(m);
  row.appendChild(b);
  feed.appendChild(row);
  feed.scrollTop = feed.scrollHeight;
}

function renderCost(t) {
  const agy = t.agyText ? `📡 ${t.agyText}  |  ` : "";
  costBar.textContent = `${agy}💬 本话 ${t.sessTok}t · ¥${Number(t.sessCny || 0).toFixed(3)}（累计 ¥${Number(t.globCny || 0).toFixed(3)}）`;
}

function fillModels(models, current) {
  modelSel.innerHTML = "";
  const uniq = Array.from(new Set([current, ...(models || [])].filter(Boolean)));
  for (const id of uniq.slice(0, 120)) {
    const o = document.createElement("option");
    o.value = id;
    o.textContent = id;
    if (id === current) o.selected = true;
    modelSel.appendChild(o);
  }
}

async function loadBundle(renderHistory) {
  const d = await api("/api/bundle");
  envRow.innerHTML = "";
  for (const item of (d.envList || []).slice(0, 5)) {
    const btn = document.createElement("button");
    btn.className = "pill" + (d.cfg.keySource === "env" && d.cfg.envVar === item.envVar ? " active" : "");
    btn.textContent = (btn.classList.contains("active") ? "✓ " : "🌿 ") + item.shortLabel;
    btn.onclick = async () => {
      await api("/api/switch-env", { envVar: item.envVar });
      await loadBundle(false);
    };
    envRow.appendChild(btn);
  }
  fillModels(d.models, d.cfg.model);
  renderCost(d.telemetry);
  if (renderHistory) {
    feed.innerHTML = "";
    const msgs = d.messages || [];
    if (!msgs.length) {
      addMsg("assistant", "🦊 Gemini 娘", "主人你好呀 ✨ 直接打字就能和我聊天（共享主面板上下文与计费）！");
    } else {
      for (const m of msgs) {
        const u = m.usage;
        const meta = u ? `↑${u.input||0} ↓${u.output||0}t · ¥${Number(u.costCny||0).toFixed(3)}` : "";
        addMsg(m.role, m.role === "user" ? "我" : `🦊 ${m.model || "Gemini 娘"}`, m.content, meta);
      }
    }
  }
}

modelSel.onchange = async () => {
  await api("/api/model", { model: modelSel.value });
};

document.getElementById("pullBtn").onclick = async () => {
  const btn = document.getElementById("pullBtn");
  btn.textContent = "⏳ 拉取中…";
  const d = await api("/api/models", {});
  fillModels(d.models, d.current);
  btn.textContent = `🔄 已拉取(${(d.models||[]).length})`;
  setTimeout(() => { btn.textContent = "🔄 拉取全模型"; }, 1800);
};

async function doAction(act) {
  const r = await api("/api/action", { action: act });
  if (r.line) addMsg("assistant", "✨ 互动反馈", r.line);
}
document.getElementById("btnPat").onclick = () => doAction("pat");
document.getElementById("btnRps").onclick = () => doAction("rps");
document.getElementById("btnMagic").onclick = () => doAction("magic");

async function doSend() {
  if (busy) return;
  const txt = inp.value.trim();
  if (!txt) return;
  inp.value = "";
  inp.style.height = "40px";
  busy = true;
  sendBtn.disabled = true;
  sendBtn.textContent = "思考中…";
  addMsg("user", "我", txt);
  try {
    const r = await api("/api/chat", { message: txt });
    const u = r.usage;
    const meta = u ? `↑${u.input} ↓${u.output}t · $${Number(u.costUsd||0).toFixed(4)} (¥${Number(u.costCny||0).toFixed(3)})` : "";
    addMsg("assistant", r.ok ? "🦊 Gemini 娘" : "⚠️ 提示", r.reply, meta);
    if (r.telemetry) renderCost(r.telemetry);
  } catch (e) {
    addMsg("assistant", "⚠️ 提示", "请求失败：" + e);
  } finally {
    busy = false;
    sendBtn.disabled = false;
    sendBtn.textContent = "发送";
    inp.focus();
  }
}

sendBtn.onclick = doSend;
inp.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    doSend();
  }
});
inp.addEventListener("input", () => {
  inp.style.height = "40px";
  inp.style.height = Math.min(120, inp.scrollHeight) + "px";
});

setInterval(() => { fetch("/api/heartbeat?t=" + encodeURIComponent(TOKEN)).catch(() => {}); }, 2500);
window.addEventListener("beforeunload", () => {
  try { navigator.sendBeacon("/api/bye?t=" + encodeURIComponent(TOKEN)); } catch (_) {}
});

loadBundle(true).then(() => inp.focus());
</script>
</body>
</html>
"""


def run_web_quick_chat(px=None, py=None):
    """Serve quick-chat on localhost and open in a native Edge/Chrome --app window (100% native Windows IME + crisp UI!)."""
    browser_exe = find_chromium_app_exe()
    if not browser_exe:
        return False

    token = secrets.token_urlsafe(16)
    last_hb = {"t": time.time(), "bye": False}
    server_ref = {"s": None}

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def _check_tok(self):
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            tok = self.headers.get("X-Token") or (qs.get("t") or [""])[0]
            return tok == token

        def _send_json(self, code, obj):
            raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self):
            p = urllib.parse.urlparse(self.path).path
            if not self._check_tok():
                self.send_response(403)
                self.end_headers()
                return
            last_hb["t"] = time.time()
            if p == "/" or p == "/quick-chat":
                raw = QUICK_CHAT_HTML.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            if p == "/api/heartbeat":
                self._send_json(200, {"ok": True})
                return
            if p == "/api/bundle":
                cur_cfg, _, env_list = resolve_effective_api_config()
                models = [cur_cfg.get("model", "")] + BUILTIN_MODELS.get(cur_cfg.get("provider", "deepseek"), [])
                msgs = []
                try:
                    if os.path.exists(CHAT_HISTORY_FILE):
                        hd = json.load(open(CHAT_HISTORY_FILE, "r", encoding="utf-8"))
                        ss = next((s for s in hd.get("sessions", []) if s.get("id") == hd.get("activeSessionId")), (hd.get("sessions") or [{}])[0])
                        msgs = ss.get("messages", [])[-16:]
                except Exception:
                    pass
                safe_cfg = {k: v for k, v in cur_cfg.items() if k != "apiKey"}
                self._send_json(200, {
                    "cfg": safe_cfg,
                    "envList": [{"envVar": e["envVar"], "shortLabel": e["shortLabel"]} for e in env_list],
                    "models": models,
                    "messages": msgs,
                    "telemetry": load_telemetry_summary(),
                })
                return
            self.send_response(404)
            self.end_headers()

        def do_POST(self):
            p = urllib.parse.urlparse(self.path).path
            if not self._check_tok():
                self.send_response(403)
                self.end_headers()
                return
            last_hb["t"] = time.time()
            if p == "/api/bye":
                last_hb["bye"] = True
                self._send_json(200, {"ok": True})
                return
            n = int(self.headers.get("Content-Length", "0") or "0")
            try:
                body = json.loads(self.rfile.read(n).decode("utf-8")) if n > 0 else {}
            except Exception:
                body = {}
            if p == "/api/switch-env":
                switch_floating_env_api(body.get("envVar", ""))
                self._send_json(200, {"ok": True})
                return
            if p == "/api/model":
                save_floating_model(body.get("model", ""))
                self._send_json(200, {"ok": True})
                return
            if p == "/api/models":
                ms = fetch_floating_models()
                cur_cfg, _, _ = resolve_effective_api_config()
                self._send_json(200, {"models": ms, "current": cur_cfg.get("model", "")})
                return
            if p == "/api/action":
                act = body.get("action")
                line = ""
                if act == "pat":
                    def _pat(s):
                        s["sulking"] = False
                        s["coins"] = int(s.get("coins", 0)) + 3
                        s["xp"] = float(s.get("xp", 0)) + 9
                        s["mood"] = min(100.0, float(s.get("mood", 85)) + 6.0)
                        s["lastQuickReply"] = "呼噜呼噜~ 快捷窗摸头 +3🪙 ♡"
                        s["lastQuickReplyTs"] = int(time.time() * 1000)
                    st = save_global_state(_pat)
                    line = f"呼噜呼噜~ 摸头成功 +3🪙（Lv.{st['level']} · 现有 {st['coins']}🪙）♡"
                elif act == "rps":
                    uc = random.choice(["rock", "scissors", "paper"])
                    pc = random.choice(["rock", "scissors", "paper"])
                    lb = {"rock": "✊石头", "scissors": "✌️剪刀", "paper": "🖐️布"}
                    if uc == pc:
                        rew, txt = 6, f"你出 {lb[uc]} vs 我出 {lb[pc]} → 默契平局 +6🪙 ✨"
                    elif (uc == "rock" and pc == "scissors") or (uc == "scissors" and pc == "paper") or (uc == "paper" and pc == "rock"):
                        rew, txt = 18, f"你出 {lb[uc]} vs 我出 {lb[pc]} → 主人获胜 +18🪙 🎉"
                    else:
                        rew, txt = 4, f"你出 {lb[uc]} vs 我出 {lb[pc]} → Gemini 娘赢啦！安慰奖 +4🪙 ✌"
                    def _rps(s):
                        s["coins"] = int(s.get("coins", 0)) + rew
                        s["xp"] = float(s.get("xp", 0)) + 10
                        s["lastQuickReply"] = txt[:44]
                        s["lastQuickReplyTs"] = int(time.time() * 1000)
                    save_global_state(_rps)
                    line = txt
                elif act == "magic":
                    bonus = random.randint(12, 32)
                    txt = f"🪄 星光变魔术！叮咚掉落 +{bonus}🪙 闪亮星币 ✨"
                    def _mg(s):
                        s["coins"] = int(s.get("coins", 0)) + bonus
                        s["mood"] = min(100.0, float(s.get("mood", 85)) + 10.0)
                        s["lastQuickReply"] = txt
                        s["lastQuickReplyTs"] = int(time.time() * 1000)
                    save_global_state(_mg)
                    line = txt
                self._send_json(200, {"ok": True, "line": line})
                return
            if p == "/api/chat":
                txt = str(body.get("message") or "").strip()
                if not txt:
                    self._send_json(200, {"ok": False, "reply": "请输入内容哦~"})
                    return
                st_now = load_global_state()
                ok, reply, usage_info = call_configured_llm(txt, st_now)
                if ok:
                    short = reply.replace("\n", " ")[:40]
                    def _reward(s):
                        s["sulking"] = False
                        s["coins"] = int(s.get("coins", 0)) + 4
                        s["xp"] = float(s.get("xp", 0)) + 8
                        s["mood"] = min(100.0, float(s.get("mood", 85)) + 6.0)
                        s["lastQuickReply"] = short + ("…" if len(reply) > 40 else "")
                        s["lastQuickReplyTs"] = int(time.time() * 1000)
                    save_global_state(_reward)
                self._send_json(200, {
                    "ok": ok,
                    "reply": reply,
                    "usage": usage_info,
                    "telemetry": load_telemetry_summary(),
                })
                return
            self.send_response(404)
            self.end_headers()

    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server_ref["s"] = httpd
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()

    profile_dir = os.path.join(GLOBAL_DIR, "quick_chat_edge_profile")
    os.makedirs(profile_dir, exist_ok=True)
    # Clear any stale off-screen window placement saved by Chromium in Preferences!
    pref_file = os.path.join(profile_dir, "Default", "Preferences")
    try:
        if os.path.exists(pref_file):
            pdata = json.load(open(pref_file, "r", encoding="utf-8"))
            if isinstance(pdata, dict) and "browser" in pdata and isinstance(pdata["browser"], dict):
                pdata["browser"].pop("window_placement", None)
                pdata["browser"].pop("window_placement_popup", None)
                with open(pref_file, "w", encoding="utf-8") as pf:
                    json.dump(pdata, pf)
    except Exception:
        pass

    work_rect, dpi_scale = get_monitor_work_area_and_dpi(px, py)
    wl, wt_y, wr, wb = work_rect
    phy_w = min(int(round(476 * dpi_scale)), max(380, wr - wl - 48))
    phy_h = min(int(round(640 * dpi_scale)), max(440, wb - wt_y - 48))
    safe_px = max(wl + 20, min(wr - phy_w - 20, int(px) if px is not None else (wr - phy_w - 40)))
    safe_py = max(wt_y + 20, min(wb - phy_h - 20, int(py) if py is not None else (wb - phy_h - 48)))
    # Convert physical pixels to logical DIP for Edge's --window-position flag!
    dip_x = int(round(safe_px / max(1.0, dpi_scale)))
    dip_y = int(round(safe_py / max(1.0, dpi_scale)))

    url = f"http://127.0.0.1:{port}/?t={token}"
    args = [
        browser_exe,
        f"--app={url}",
        "--window-size=476,640",
        f"--window-position={dip_x},{dip_y}",
        f"--user-data-dir={profile_dir}",
        "--no-first-run",
        "--no-default-browser-check",
    ]

    proc = subprocess.Popen(args, close_fds=True)

    # Guarantee via Win32 SetWindowPos that the real Edge window sits 100% INSIDE the visible monitor work area!
    def _ensure_on_screen():
        for _ in range(25):
            time.sleep(0.15)
            if clamp_window_to_monitor_by_title("Gemini 娘 · AI 快捷对话", safe_px, safe_py, phy_w, phy_h, work_rect):
                break

    threading.Thread(target=_ensure_on_screen, daemon=True).start()
    # Wait until user closes the Edge app window (heartbeat stops or bye beacon arrives)
    started = time.time()
    while True:
        time.sleep(0.5)
        if last_hb["bye"]:
            time.sleep(0.3)
            break
        if time.time() - started > 10.0 and (time.time() - last_hb["t"]) > 7.5:
            break
        if proc.poll() is not None and (time.time() - last_hb["t"]) > 4.0:
            break
    try:
        httpd.shutdown()
        httpd.server_close()
    except Exception:
        pass
    return True


def run_standalone_quick_chat(px=None, py=None):
    """Launch native Edge --app quick-chat (guaranteed Windows Chinese IME + rich Markdown!), falling back to fixed Tk if no browser."""
    os.makedirs(GLOBAL_DIR, exist_ok=True)
    if os.path.exists(QUICK_CHAT_PID_FILE):
        try:
            old_pid = int(open(QUICK_CHAT_PID_FILE, "r", encoding="utf-8").read().strip() or "0")
            if is_pid_alive(old_pid):
                return
        except Exception:
            pass
    with open(QUICK_CHAT_PID_FILE, "w", encoding="utf-8") as f:
        f.write(str(os.getpid()))

    try:
        try:
            if run_web_quick_chat(px=px, py=py):
                return
        except Exception:
            pass

        # Fallback: Fixed Tk quick-chat (pack bottom input bar BEFORE chat log so it NEVER clips off-screen!)
        _run_fallback_tk_quick_chat(px=px, py=py)
    finally:
        try:
            if os.path.exists(QUICK_CHAT_PID_FILE) and int(open(QUICK_CHAT_PID_FILE).read().strip() or "0") == os.getpid():
                os.remove(QUICK_CHAT_PID_FILE)
        except Exception:
            pass


def _run_fallback_tk_quick_chat(px=None, py=None):
    root = tk.Tk()
    root.title("🦊 Gemini 娘 · AI 快捷对话（共享上下文 & 计费）")
    w, h = 460, 560
    vx, vy, vw, vh = get_virtual_screen_bounds(root)
    x = max(vx + 16, min(vx + vw - w - 16, int(px) if px is not None else vx + vw - w - 40))
    y = max(vy + 16, min(vy + vh - h - 60, int(py) if py is not None else vy + vh - h - 90))
    root.geometry(f"{w}x{h}+{x}+{y}")
    root.minsize(360, 420)
    root.configure(bg="#FAF6FA")
    topmost_var = tk.BooleanVar(value=False)
    root.wm_attributes("-topmost", False)

    top_bar = tk.Frame(root, bg="#FAF6FA")
    top_bar.pack(side="top", fill="x", padx=10, pady=(8, 3))
    env_btn_frame = tk.Frame(top_bar, bg="#FAF6FA")
    env_btn_frame.pack(side="left")
    tk.Checkbutton(
        top_bar, text="置顶", variable=topmost_var, bg="#FAF6FA", fg="#665E82",
        font=("Microsoft YaHei UI", -11), command=lambda: root.wm_attributes("-topmost", bool(topmost_var.get())),
    ).pack(side="right")

    model_bar = tk.Frame(root, bg="#FAF6FA")
    model_bar.pack(side="top", fill="x", padx=10, pady=(0, 3))
    model_var = tk.StringVar(value="")
    model_menu_btn = tk.Menubutton(model_bar, textvariable=model_var, bg="#FFFFFF", fg="#272142", font=("Microsoft YaHei UI", -12), relief="solid", bd=1, padx=8, pady=2, anchor="w")
    model_menu_btn.pack(side="left", fill="x", expand=True)
    model_menu = tk.Menu(model_menu_btn, tearoff=0)
    model_menu_btn.config(menu=model_menu)

    cost_lbl = tk.Label(root, text="", bg="#F2ECF8", fg="#5849B8", font=("Microsoft YaHei UI", -11), anchor="w", padx=8, pady=3)
    cost_lbl.pack(side="top", fill="x", padx=10, pady=(0, 4))

    # CRITICAL: Pack bottom composer bar BEFORE the expandable chat log so the input box is NEVER pushed off-screen!
    bar = tk.Frame(root, bg="#FAF6FA")
    bar.pack(side="bottom", fill="x", padx=10, pady=(4, 10))
    inp = tk.Text(
        bar, height=2, wrap="word", bg="#FFFFFF", fg="#272142",
        insertbackground="#5849B8", font=("Microsoft YaHei UI", -13),
        relief="solid", bd=1, padx=6, pady=4, takefocus=1, undo=True,
    )
    inp.pack(side="left", fill="x", expand=True)
    btn = tk.Button(bar, text="发送", bg="#5849B8", fg="#FFFFFF", font=("Microsoft YaHei UI", -12, "bold"), relief="flat", padx=14, pady=8)
    btn.pack(side="right", padx=(6, 0))

    def refresh_cost_bar():
        t = load_telemetry_summary()
        agy_p = f"📡 {t['agyText']}  |  " if t["agyText"] else ""
        cost_lbl.config(text=f"{agy_p}💬 本话 {t['sessTok']}t · ¥{t['sessCny']:.3f}  (累计 ¥{t['globCny']:.3f})")

    def populate_models(models_list):
        model_menu.delete(0, "end")
        for m_id in models_list[:80]:
            model_menu.add_command(label=m_id, command=lambda x=m_id: (save_floating_model(x), model_var.set(f"⚡ {x}")))

    def load_models_async():
        def _bg():
            ms = fetch_floating_models()
            try:
                root.after(0, lambda: populate_models(ms))
            except Exception:
                pass
        threading.Thread(target=_bg, daemon=True).start()

    tk.Button(model_bar, text="🔄 拉取全模型", bg="#FFFFFF", fg="#5849B8", font=("Microsoft YaHei UI", -11), relief="solid", bd=1, padx=6, pady=1, command=load_models_async).pack(side="right", padx=(5, 0))

    def refresh_api_bar():
        cur_cfg, _, env_list = resolve_effective_api_config()
        model_var.set(f"⚡ {cur_cfg.get('model', '')}")
        populate_models([cur_cfg.get("model", "")] + BUILTIN_MODELS.get(cur_cfg.get("provider", "deepseek"), []))
        for child in env_btn_frame.winfo_children():
            child.destroy()
        for item in env_list[:4]:
            active = cur_cfg.get("keySource") == "env" and cur_cfg.get("envVar") == item["envVar"]
            tk.Button(
                env_btn_frame,
                text=f"{'✓ ' if active else '🌿 '}{item['shortLabel']}",
                bg=("#1E6E58" if active else "#FFFFFF"),
                fg=("#FFFFFF" if active else "#272142"),
                font=("Microsoft YaHei UI", -11, "bold" if active else "normal"),
                relief="solid", bd=1, padx=6, pady=1,
                command=lambda ev=item["envVar"]: (switch_floating_env_api(ev), refresh_api_bar()),
            ).pack(side="left", padx=(0, 4))
        refresh_cost_bar()
        load_models_async()

    refresh_api_bar()

    log = tk.Text(root, height=8, wrap="word", bg="#FFFFFF", fg="#272142", font=("Microsoft YaHei UI", -13), relief="solid", bd=1, padx=8, pady=6, state="disabled")
    log.pack(side="top", fill="both", expand=True, padx=10, pady=(0, 4))

    def append_log(sender, content, meta=""):
        log.config(state="normal")
        hdr = f"{sender}  ({meta})" if meta else sender
        log.insert("end", f"{hdr}：\n{content}\n\n")
        log.see("end")
        log.config(state="disabled")

    try:
        if os.path.exists(CHAT_HISTORY_FILE):
            hd = json.load(open(CHAT_HISTORY_FILE, "r", encoding="utf-8"))
            ss = next((s for s in hd.get("sessions", []) if s.get("id") == hd.get("activeSessionId")), (hd.get("sessions") or [{}])[0])
            for m in ss.get("messages", [])[-10:]:
                u = m.get("usage")
                meta = f"↑{u.get('input',0)} ↓{u.get('output',0)}t · ¥{float(u.get('costCny',0)):.3f}" if isinstance(u, dict) else ""
                append_log("我" if m.get("role") == "user" else f"🦊 {m.get('model') or 'Gemini 娘'}", m.get("content", ""), meta)
    except Exception:
        pass

    def activate_input(_evt=None):
        force_win32_activate(root)
        inp.focus_force()

    inp.bind("<Button-1>", lambda _e: root.after(10, activate_input))
    root.bind("<Map>", lambda _e: root.after(30, activate_input))

    busy = {"v": False}

    def do_send(evt=None):
        if evt and (evt.state & 0x0001):
            return None
        if busy["v"]:
            return "break"
        txt = inp.get("1.0", "end").strip()
        if not txt:
            return "break"
        inp.delete("1.0", "end")
        busy["v"] = True
        btn.config(state="disabled", text="思考中")
        append_log("我", txt)

        def worker():
            st_now = load_global_state()
            ok, reply, usage_info = call_configured_llm(txt, st_now)
            def done():
                busy["v"] = False
                btn.config(state="normal", text="发送")
                meta = f"↑{usage_info['input']} ↓{usage_info['output']}t · ${usage_info['costUsd']:.4f} (¥{usage_info['costCny']:.3f})" if usage_info else ""
                append_log("🦊 Gemini 娘" if ok else "⚠️ 提示", reply, meta)
                refresh_cost_bar()
                if ok:
                    short = reply.replace("\n", " ")[:40]
                    def _reward(s):
                        s["sulking"] = False
                        s["coins"] = int(s.get("coins", 0)) + 4
                        s["xp"] = float(s.get("xp", 0)) + 8
                        s["mood"] = min(100.0, float(s.get("mood", 85)) + 6.0)
                        s["lastQuickReply"] = short + ("…" if len(reply) > 40 else "")
                        s["lastQuickReplyTs"] = int(time.time() * 1000)
                    save_global_state(_reward)
                inp.focus_set()
            root.after(0, done)

        threading.Thread(target=worker, daemon=True).start()
        return "break"

    btn.config(command=do_send)
    inp.bind("<Return>", do_send)
    inp.bind("<Control-Return>", do_send)
    root.after(80, activate_input)
    root.after(260, activate_input)

    try:
        root.mainloop()
    finally:
        try:
            if os.path.exists(QUICK_CHAT_PID_FILE) and int(open(QUICK_CHAT_PID_FILE).read().strip() or "0") == os.getpid():
                os.remove(QUICK_CHAT_PID_FILE)
        except Exception:
            pass


if __name__ == "__main__":
    arg_anchor = None
    quick_chat_mode = False
    arg_px = None
    arg_py = None
    for a in sys.argv[1:]:
        if a.startswith("--anchor="):
            arg_anchor = a.split("=", 1)[1].strip()
        elif a == "--quick-chat":
            quick_chat_mode = True
        elif a.startswith("--px="):
            arg_px = int(a.split("=", 1)[1])
        elif a.startswith("--py="):
            arg_py = int(a.split("=", 1)[1])
    try:
        if quick_chat_mode:
            run_standalone_quick_chat(px=arg_px, py=arg_py)
        else:
            FloatingGeminiPet(initial_anchor=arg_anchor)
    except Exception:
        import traceback
        os.makedirs(GLOBAL_DIR, exist_ok=True)
        with open(os.path.join(GLOBAL_DIR, "floating.log"), "a", encoding="utf-8") as lf:
            lf.write(f"\n[{time.strftime('%Y-%m-%d %H:%M:%S')}] CRASH:\n")
            lf.write(traceback.format_exc())
