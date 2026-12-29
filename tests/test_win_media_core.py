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
        with open(
            os.path.join(os.path.dirname(__file__), "..", "bin", "win_sensor_daemon.pyw"),
            "r", encoding="utf-8"
        ) as _df:
            daemon_src = _df.read()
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

    def test_anchor_position_math_and_corrupted_offset_sanitization(self):
        self.assertTrue(hasattr(wmc, "compute_anchor_position"), "Missing compute_anchor_position helper")
        self.assertTrue(hasattr(wmc, "classify_drag_result"), "Missing classify_drag_result helper")
        ag_rect = (545, 121, 3102, 1975)  # Real 4K 1.5x Antigravity window
        dpi = 1.5
        vbounds = (0, 0, 3840, 2160)
        size = 420
        win_w = int(size * 1.24)
        bubble_hr = int(112 * dpi)
        win_h = size + bubble_hr + 14
        sprite_bottom_y = win_h - 10

        # 1. Corrupted brOffsetY=772 must be sanitized back to default bottom-right corner!
        corrupted_fl = {"brOffsetX": 4.67, "brOffsetY": 772, "composerOffsetX": 649.67, "composerOffsetY": 168.67}
        bx, by = wmc.compute_anchor_position("corner_br", ag_rect, dpi, win_w, win_h, size, sprite_bottom_y, corrupted_fl, vbounds)
        feet_y = by + sprite_bottom_y
        # Feet must sit neatly near bottom of Antigravity window (ab=1975), NOT 1158px up!
        self.assertGreaterEqual(feet_y, 1975 - 60)
        self.assertLessEqual(feet_y, 1975 + 10)
        # Right edge of sprite must sit neatly inside ar=3102
        sprite_right = bx + (win_w - size) / 2.0 + size
        self.assertGreaterEqual(sprite_right, 3102 - 60)
        self.assertLessEqual(sprite_right, 3102 + 10)

        # 2. Corrupted composerOffsetX=649.67 must be sanitized back near the chat input composer column!
        cx, cy = wmc.compute_anchor_position("composer_top", ag_rect, dpi, win_w, win_h, size, sprite_bottom_y, corrupted_fl, vbounds)
        sprite_center_x = cx + win_w / 2.0
        ag_center_x = (ag_rect[0] + ag_rect[2]) / 2.0
        self.assertLess(abs(sprite_center_x - (ag_center_x + 60 * dpi)), 120)
        comp_feet_y = cy + sprite_bottom_y
        # Feet must perch right above the chat composer box (~128-175 logical px above bottom)
        self.assertGreaterEqual(comp_feet_y, 1975 - 280 * dpi)
        self.assertLessEqual(comp_feet_y, 1975 - 90 * dpi)

        # 3. Dragging far away from corner_br must switch to 'free' WITHOUT corrupting brOffsetY!
        res = wmc.classify_drag_result("corner_br", ag_rect, dpi, win_w, win_h, size, sprite_bottom_y, 2600, 300)
        self.assertEqual(res["anchor"], "free")
        self.assertNotIn("brOffsetY", res)
        self.assertEqual(res["freeX"], 2600)
        self.assertEqual(res["freeY"], 300)

        # 4. Small local nudge near composer_top keeps composer_top and saves fine-tuned offset
        res_small = wmc.classify_drag_result("composer_top", ag_rect, dpi, win_w, win_h, size, sprite_bottom_y, cx + 30, cy - 15)
        self.assertEqual(res_small["anchor"], "composer_top")
        self.assertIn("composerOffsetX", res_small)
        self.assertIn("composerOffsetY", res_small)

    def test_ambient_wav_generator_and_local_track_scanner(self):
        self.assertTrue(hasattr(wmc, "scan_local_music_tracks"), "Missing scan_local_music_tracks helper")
        self.assertTrue(hasattr(wmc, "ensure_ambient_wav"), "Missing ensure_ambient_wav helper")
        with tempfile.TemporaryDirectory() as td:
            m_dir = os.path.join(td, "music")
            os.makedirs(m_dir)
            sample_mp3 = os.path.join(m_dir, "Starlight Theme.mp3")
            with open(sample_mp3, "wb") as f:
                f.write(b"ID3mock")
            tracks = wmc.scan_local_music_tracks([m_dir])
            self.assertEqual(len(tracks), 1)
            self.assertEqual(tracks[0]["name"], "Starlight Theme")
            self.assertEqual(os.path.abspath(tracks[0]["filePath"]), os.path.abspath(sample_mp3))

            for preset in ("starlight_box", "soft_rain", "warm_fire"):
                wav_path = wmc.ensure_ambient_wav(td, preset)
                self.assertTrue(os.path.isfile(wav_path), f"Missing generated ambient wav for {preset}")
                self.assertGreater(os.path.getsize(wav_path), 10000)

    def test_floating_pet_has_hover_music_dock_and_anchor_helpers(self):
        fp_path = os.path.join(os.path.dirname(__file__), "..", "bin", "floating-pet.pyw")
        with open(fp_path, "r", encoding="utf-8") as f:
            fp_src = f.read()
        for sym in ("compute_anchor_position", "classify_drag_result", "_hit_test_music_dock", "open_music_switcher_menu", "smart_music_action"):
            self.assertIn(sym, fp_src, f"floating-pet.pyw missing {sym}")
        # GDI+ Microsoft YaHei UI cannot render supplementary-plane emoji (🎵/💃) or U+23ED-23F8 (⏮/⏸/⏭) -> renders □ tofu!
        for bad_btn in ('("prev", "⏮"', '("playpause", "⏸"', '("next", "⏭"', '("pick", "🎵切歌"', '("dance", "💃"'):
            self.assertNotIn(bad_btn, fp_src, f"GDI+ dock must not use tofu-prone glyph: {bad_btn}")
        # Right-click & music popup menus MUST always sit strictly above the floating pet (never covered by topmost pet!)
        self.assertIn("def popup_menu_above_pet(", fp_src, "floating-pet.pyw must route popup menus through popup_menu_above_pet")
        self.assertIn("if self.menu_open:", fp_src, "reposition_for_anchor must not re-promote pet above open popup menus")


if __name__ == "__main__":
    unittest.main()
