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

    def test_music_dance_phase_continuity_and_no_jitter_regression(self):
        # Verify monotonic smooth phase accumulator never teleports when BPM changes abruptly
        self.assertTrue(hasattr(wmc, "advance_music_phase"), "Missing monotonic advance_music_phase helper")
        phase, smooth_bpm = 0.0, 108.0
        phase1, smooth_bpm1 = wmc.advance_music_phase(phase, smooth_bpm, target_bpm=108.0, dt=0.016)
        # Abrupt BPM jump from 108 -> 156 must NOT jump phase by more than 0.35 rad in one 16ms frame!
        phase2, smooth_bpm2 = wmc.advance_music_phase(phase1, smooth_bpm1, target_bpm=156.0, dt=0.016)
        self.assertLess(abs(phase2 - phase1), 0.35)
        self.assertGreater(phase2, phase1)
        self.assertLess(smooth_bpm2, 120.0)

        # Static hygiene checks on floating-pet.pyw against known shaking bugs
        fp_path = os.path.join(os.path.dirname(__file__), "..", "bin", "floating-pet.pyw")
        with open(fp_path, "r", encoding="utf-8") as f:
            fp_src = f.read()
        self.assertNotIn("now * bps * math.pi", fp_src, "Must accumulate phase with dt, never multiply epoch now * bps!")
        self.assertNotIn("want_pose in self.sprites", fp_src, "GDI+ mode has empty self.sprites; check ALL_POSES instead!")
        self.assertIn("self.music_step_offset", fp_src)
        # reposition_for_anchor must respect music_step_offset or never fight side_step
        self.assertNotIn("self.win_x = max(vx, min(vx + vw - self.win_width(), int(round(self.base_x + self.music_step_offset))))", fp_src,
                         "Side-step must not fight Win32 window position; animate smoothly inside canvas/transform instead!")


if __name__ == "__main__":
    unittest.main()
