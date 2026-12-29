import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "bin")))
import win_media_core as wmc  # noqa: E402


class TestWinMediaCore(unittest.TestCase):
    def test_beat_detector_triggers_pulse_on_spike(self):
        det = wmc.CoreAudioBeatDetector(use_com=False)
        t = 100.0
        for _ in range(20):
            res = det.process_peak(0.04, now=t)
            t += 0.04
        self.assertEqual(res["beatPulse"], 0.0)
        spike = det.process_peak(0.42, now=t + 0.04)
        self.assertGreater(spike["beatPulse"], 0.5)
        self.assertTrue(spike["audioActive"])
        # Within 220ms cooldown, another high sample should not re-trigger a fresh pulse >= 0.9
        soon = det.process_peak(0.42, now=t + 0.12)
        self.assertLess(soon["beatPulse"], spike["beatPulse"])
        # Silent sample
        for i in range(45):
            silent = det.process_peak(0.0, now=t + 0.5 + i * 0.05)
        self.assertFalse(silent["audioActive"])

    def test_scene_classifier_privacy_and_categories(self):
        valid = {"coding", "music", "video", "gaming", "reading", "other"}
        cases = [
            ("Code.exe", "main.py - Visual Studio Code", "coding"),
            ("Antigravity.exe", "Antigravity Workspace", "coding"),
            ("cloudmusic.exe", "网易云音乐 - 秘密歌单", "music"),
            ("QQMusic.exe", "QQ音乐", "music"),
            ("javaw.exe", "Minecraft 1.21", "gaming"),
            ("chrome.exe", "哔哩哔哩 (゜-゜)つロ 干杯~ - 番剧", "video"),
            ("msedge.exe", "网易云音乐 - 网页版", "music"),
            ("chrome.exe", "私密银行账单 2026 - Google Chrome", "reading"),
            ("firefox.exe", "github.com/dzhuo801-spec - Mozilla Firefox", "coding"),
            ("explorer.exe", "文件资源管理器", "other"),
        ]
        for proc, title, expected in cases:
            cat = wmc.classify_scene_from_process_and_title(proc, title)
            self.assertIn(cat, valid)
            self.assertEqual(cat, expected, f"proc={proc} title={title}")
            self.assertNotIn("银行", cat)
            self.assertNotIn("账单", cat)
            self.assertNotIn("秘密", cat)

    def test_live_context_atomic_write_has_no_raw_title(self):
        with tempfile.TemporaryDirectory() as td:
            svc = wmc.MediaSensorService(data_dir=td)
            ctx_path = svc.write_live_context({
                "audioPeak": 0.25,
                "beatPulse": 0.72,
                "beatBpmEst": 120,
                "musicPlaying": True,
                "trackTitle": "Starlight Waltz",
                "trackArtist": "Gemini",
                "sceneCategory": "coding",
                "afkSec": 12,
                "jukeboxState": {"playing": False},
            })
            with open(ctx_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            for key in [
                "audioPeak", "beatPulse", "beatBpmEst", "musicPlaying",
                "trackTitle", "trackArtist", "sceneCategory", "afkSec",
                "jukeboxState", "updatedAt",
            ]:
                self.assertIn(key, data)
            self.assertNotIn("windowTitle", data)
            self.assertNotIn("rawTitle", data)

    def test_coreaudio_and_smtc_smoke_no_crash(self):
        det = wmc.CoreAudioBeatDetector(use_com=True)
        snap = det.sample()
        self.assertIn("peak", snap)
        self.assertGreaterEqual(snap["peak"], 0.0)
        smtc = wmc.query_smtc(timeout_sec=2.0)
        self.assertIn(smtc["status"], ("playing", "paused", "stopped"))
        afk = wmc.get_afk_seconds()
        self.assertGreaterEqual(afk, 0)

    def test_win32_pid_alive_does_not_terminate_self(self):
        # Finding #1: checking liveness on Windows MUST NEVER call os.kill(pid, 0) (which kills the process!)
        self.assertTrue(hasattr(wmc, "is_pid_alive_safe"), "Missing safe Win32 liveness helper")
        self.assertTrue(wmc.is_pid_alive_safe(os.getpid()))
        self.assertFalse(wmc.is_pid_alive_safe(0))
        self.assertFalse(wmc.is_pid_alive_safe(-1))
        daemon_src = open(
            os.path.join(os.path.dirname(__file__), "..", "bin", "win_sensor_daemon.pyw"),
            "r", encoding="utf-8"
        ).read()
        self.assertNotIn("os.kill(", daemon_src, "win_sensor_daemon.pyw must not use os.kill on Windows")

    def test_stale_music_cmd_not_replayed_on_startup(self):
        # Finding #7: pre-existing stale music_cmd.json from prior session must not replay on MediaSensorService boot
        with tempfile.TemporaryDirectory() as td:
            cmd_path = os.path.join(td, "music_cmd.json")
            with open(cmd_path, "w", encoding="utf-8") as f:
                json.dump({"op": "play", "filePath": "C:\\nonexistent.mp3", "ts": 1000}, f)
            svc = wmc.MediaSensorService(data_dir=td)
            called = []
            svc.player.handle_command = lambda c: called.append(c)
            svc._consume_cmd_file()
            self.assertEqual(called, [], "Stale music_cmd.json must not be replayed on startup")

    def test_music_dance_choreography_picker(self):
        self.assertTrue(hasattr(wmc, "MUSIC_DANCE_ROUTINES"))
        self.assertEqual(len(wmc.MUSIC_DANCE_ROUTINES), 8)
        valid_poses = {"music", "music_sing", "music_glow", "music_chill"}
        for r in wmc.MUSIC_DANCE_ROUTINES:
            self.assertIn(r["pose"], valid_poses)
        for _ in range(20):
            nxt = wmc.pick_next_music_dance("head_nod", energy=0.32, is_ambient=False)
            self.assertNotEqual(nxt["id"], "head_nod")
        calm_ids = {"chill_float", "sway_groove", "head_nod", "chorus_sing"}
        for _ in range(20):
            nxt = wmc.pick_next_music_dance("chill_float", energy=0.05, is_ambient=True)
            self.assertIn(nxt["id"], calm_ids)
        hype_ids = {"glow_cheer", "hop_bounce", "idol_spin", "chorus_sing", "side_step"}
        for _ in range(20):
            nxt = wmc.pick_next_music_dance("glow_cheer", energy=0.78, is_ambient=False)
            self.assertIn(nxt["id"], hype_ids)


if __name__ == "__main__":
    unittest.main()
