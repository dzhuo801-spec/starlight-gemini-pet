# Starlight Gemini Pet v6.0.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade Starlight Gemini Pet from `v5.2.0` to `v6.0.0` across Antigravity (inline/sidebar MCP App + Windows Win32 GDI+ floating pet) and DeepSeek Harness (DSH native Cordis plugin) with 12 dual-style poses, 12 outfits, 12 autonomous idle micro-animations, real-time PC music beat sync + local jukebox + ambient soundscapes, local full-sensory status awareness, Lv.30 gameplay expansion, and 100% seamless `v5.x → v6.0` upgrades — deployed **strictly locally** without pushing to GitHub.

**Architecture:** Extract two zero-dependency shared Node ESM modules (`bin/pet-state.mjs` and `bin/music-service.mjs`) plus one shared zero-dependency Python 3.12 Windows media/sensor module (`bin/win_media_core.py`) used by both `bin/floating-pet.pyw` and a headless fallback daemon (`bin/win_sensor_daemon.pyw`). `bin/pet-mcp-server.mjs` and `dsh/index.mjs` consume the same state/music core; `dsh/client.js` hoists persistent `<audio>` + Web Audio `AnalyserNode` + ambient synthesis into `shell.overlay` so music survives modal close; `gemini_pet.html` builds into `app/pet-mcp-app.html` (`≤ 2.4 MB`) via `scratch/assemble_v6.py`.

**Tech Stack:** Zero-dependency Node.js ESM (`node:fs`, `node:path`, `node:os`, `node:http`, `node:crypto`, `node:child_process`, `node:test`), Stock Windows Python 3.12 (`ctypes` → `gdiplus.dll`, `user32.dll`, `gdi32.dll`, `ole32.dll`, `winmm.dll`, WinRT SMTC via PowerShell), React (`window.__ModuleLoader__` for DSH), HTML5 Canvas / Web Audio API (`AnalyserNode`).

**Spec:** `e:\gemini ai\协作\starlight-gemini-pet-plugin\docs\superpowers\specs\2026-12-29-pet-v6-upgrade-design.md`

## Global Constraints

- **Local-only release gate:** NEVER run `git push`, NEVER create remote tags/releases, and NEVER modify `awesome-dsh-plugin` PRs until user inspects locally and explicitly approves publishing.
- **Zero runtime dependencies:** `package.json` MUST keep zero `dependencies` (only existing DSH `peerDependencies`); `bin/floating-pet.pyw`, `bin/win_media_core.py`, and `bin/win_sensor_daemon.pyw` MUST run on stock Windows Python 3.12 without `pip` packages.
- **Preserve user save:** NEVER reset, delete, or overwrite `~/.gemini/config/starlight-gemini-pet-data/pet_state.json`, `api_config.json`, `chat_history.json`, or `api_usage.json`; all tests MUST run against isolated temp directories (`GEMINI_PET_DATA_DIR` override).
- **Dual-platform parity:** Every v6.0 feature (12 poses, 12 outfits, 12 idle routines, music beat sync & jukebox, local scene/AFK awareness, Lv.30/gacha/minigames/achievements) MUST work in BOTH Antigravity and DSH.
- **Privacy redline:** Raw foreground window titles read via `GetWindowTextW` MUST stay local to the classifier function and be discarded immediately — NEVER stored in `live_context.json`, logs, state, or LLM prompts.
- **Embedded HTML size & asset clarity:** Disk sprites/outfits stay `768×768` crisp zero-white-halo PNGs (`original` + 6× nearest-upscaled `pixel`); `app/pet-mcp-app.html` embedded WebPs use `384×384` q=86 (`original`) + `128×128` lossless (`pixel`) keeping total HTML `≤ 2.4 MB`.
- **Clean plugin IDs & process safety:** Keep `starlight-gemini-pet` (`plugin.json`) and `dsh-starlight-gemini-pet` (`package.json`), bump `version` to `6.0.0`, bump DSH `ASSET_VER` to `"600"`, and stop `pythonw` floating pet (filtering `$_.Name -like 'python*'`) before overwriting plugin files.

## Review Focus

1. **v5.2 Lv.12 save seamless migration (`schemaVersion: 3 → 4`)**: Upgrading a real v5.2 save with `level: 12` must preserve every coin/outfit/item/stat, never display `Lv.12 undefined`, and block passive stale-tab saves from reverting `preferences`/`music`/`outfit`/`spriteStyle` — pinned in Task 1 (`tests/test_pet_state.mjs`).
2. **Music path traversal & disallowed file rejection**: Requesting `../`, absolute paths outside configured folders, or non-audio extensions (`.exe`, `.json`, `.mjs`) via `resolveTrackPath` or `/gemini-pet/api/music/stream` must be rejected cleanly with `null` / HTTP 403 — pinned in Task 3 (`tests/test_music_service.mjs`) and Task 8 (`tests/test_dsh_v6.mjs`).
3. **Browser window-title privacy isolation**: Classifying `chrome.exe`/`msedge.exe`/`firefox.exe` tabs (e.g., `"私密银行账单 - Chrome"`, `"哔哩哔哩 - 番剧"`) must return only the coarse category enum (`reading`/`video`/`music`/`coding`) and NEVER leak any title substring into `live_context.json` — pinned in Task 2 (`tests/test_win_media_core.py`).
4. **Empty music folder / missing SMTC / muted PC resilience**: Scanning nonexistent or empty folders, polling SMTC with no active media player, or reading CoreAudio when audio is silent (`0.0`) must never throw unhandled exceptions — pinned in Task 2 (`tests/test_win_media_core.py`) and Task 3 (`tests/test_music_service.mjs`).
5. **Seamless upgrade process handoff & DSH persistent audio**: Launching v6.0 when an older `< 6.0.0` `floating-pet.pyw` is recorded in `floating_pet_runtime.json` must detect the version mismatch and replace it; closing the DSH modal must keep `shell.overlay` jukebox/ambient playback alive with `ASSET_VER = "600"` — pinned in Task 5 (`tests/test_mcp_server_v6.mjs`) and Task 8 (`tests/test_dsh_v6.mjs`).

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `bin/pet-state.mjs` | Create | Shared v4 schema, 30-level `LEVEL_TITLES`, 12 outfits, 16 keepsakes, 18 achievements, v3→v4 migration, anti-regression merge, gacha/check-in/achievement helpers |
| `bin/win_media_core.py` | Create | Zero-dep CoreAudio 25Hz peak/beat detector, WinRT SMTC reader, Win32 media keys, privacy-safe foreground scene classifier, AFK timer, Windows native audio player, atomic `live_context.json` writer |
| `bin/win_sensor_daemon.pyw` | Create | Headless Windows sensor/playback daemon auto-spawned only when `floating-pet.pyw` is not running; auto-exits after 180s idle |
| `bin/music-service.mjs` | Create | Safe local music folder scanner, canonical track path resolver, `live_context.json` reader + daemon heartbeat manager, media & native jukebox command dispatcher |
| `assets/sprites/*_hi.png`, `assets/sprites_pixel/*_hi.png`, `assets/outfits/*_hi.png`, `assets/outfits_pixel/*_hi.png` | Create (add 6×2 poses + 4×2 outfits) | 768×768 zero-white-halo HD + 6× pixel-voxel art assets |
| `bin/pet-mcp-server.mjs` | Modify | Use `pet-state.mjs` & `music-service.mjs`, add v6 MCP tools, auto-replace `< 6.0.0` floating pet, track own `aiStatus` |
| `C:\Users\25028\.gemini\antigravity\brain\8f563b25-aea7-4d0d-a996-131a23cfaee0\gemini_pet.html` | Modify | Full v6.0 interactive UI (12 poses/outfits, 12 idles, Action pad, Starlight Jukebox + 3 ambient presets + 24-bar FFT, Rhythm & Memory mini-games, Gacha/Album/18 Achievements/7-day check-in, Settings toggles, DSH `postMessage` & Antigravity 1.5s live-context sync) |
| `C:\Users\25028\.gemini\antigravity\brain\8f563b25-aea7-4d0d-a996-131a23cfaee0\scratch\assemble_v6.py` | Create | Extract & extend MCP bridge from existing `app/pet-mcp-app.html`, verify 0 missing IDs, verify size ≤ 2.4 MB, syntax-check all JS/Python files |
| `app/pet-mcp-app.html` | Rebuild | Assembled dual-platform interactive card HTML |
| `bin/floating-pet.pyw` | Modify | Integrate `win_media_core.py`, write `floating_pet_runtime.json` (`6.0.0`), load 12 poses & 12 outfits, 12 autonomous idles, real-time beat dance + notes + SMTC ticker, scene/AFK reactions, quick action & music menu |
| `dsh/index.mjs` | Modify | Reuse `pet-state.mjs` & `music-service.mjs`, add HTTP Range audio stream + music/live-context/gacha/checkin/achievement/action endpoints |
| `dsh/client.js` | Modify | `ASSET_VER = "600"`, persistent `shell.overlay` `<audio>` + Web Audio `AnalyserNode` + ambient synth with iframe `postMessage` bridge, 12 poses/outfits, 12 idles, beat dance, DSH AI state poses, upgraded hover dock & clamped popovers |
| `package.json`, `plugin.json`, `skills/starlight-gemini-pet/SKILL.md`, `CHANGELOG.md` | Modify | Version bump to `6.0.0` & updated v6 feature docs |
| `tests/test_pet_state.mjs`, `tests/test_win_media_core.py`, `tests/test_music_service.mjs`, `tests/test_mcp_server_v6.mjs`, `tests/test_dsh_v6.mjs` | Create | Isolated automated test suite (never touches real user save dir) |

---

### Task 1: Shared State Schema v4 & Seamless Upgrade Core (`bin/pet-state.mjs`)

**Files:**
- Create: `e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\pet-state.mjs`
- Test: `e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_pet_state.mjs`

**Interfaces:**
- Consumes: Node built-ins (`node:fs`, `node:os`, `node:path`) + optional `process.env.GEMINI_PET_DATA_DIR` override for test isolation.
- Produces (exported from `bin/pet-state.mjs`):
  - Constants: `GLOBAL_DATA_DIR`, `STATE_FILE`, `SCHEMA_VERSION = 4`, `MAX_LEVEL = 30`, `LEVEL_TITLES` (length 30), `POSES` (12 IDs: `idle`, `pat`, `poke`, `eat`, `cheer`, `sleep`, `music`, `code`, `shy`, `curious`, `yawn`, `sulk`), `OUTFIT_IDS` (12 IDs adding `maid_ribbon`, `beret`, `flower_crown`, `angel_wings`), `KEEPSAKE_CATALOG` (16 items with `{ id, name, rarity, icon, desc }`), `ACHIEVEMENT_CATALOG` (18 items with `{ id, name, icon, reward, desc, check(state) }`).
  - Functions: `getLevelTitle(level: number): string`, `xpNeeded(level: number): number`, `defaultFloating(): object`, `defaultState(): object`, `normalizeState(raw: object): object`, `readState(): object`, `writeState(incoming: object, forceReset?: boolean, allowDisableFloating?: boolean): object`, `pullGacha(state?: object): { ok, item, duplicate, refundCoins, xpGain, freeUsed, state, error? }`, `claimDailyCheckIn(state?: object): { ok, streak, rewardCoins, xpGain, state, error? }`, `claimAchievement(id: string, state?: object): { ok, achievement, rewardCoins, state, error? }`.

- [ ] **Step 1: Write failing tests in `tests/test_pet_state.mjs`**

Test cases using `node:test` and `node:assert/strict` with a temporary `GEMINI_PET_DATA_DIR`:
1. `migrates v5.2 Lv.12 save to schemaVersion 4 with zero loss and valid Lv.12 title`: writes a realistic v3 save (`level: 12`, `coins: 1465`, all 8 v5 outfits, inventory, stats) -> `readState()` returns `schemaVersion === 4`, `level === 12`, `coins === 1465`, `unlockedOutfits.length === 8`, `getLevelTitle(12)` is non-empty string without `"undefined"`, `getLevelTitle(30)` and `getLevelTitle(999)` safely clamp, and new `preferences` / `music` / `collection` defaults exist.
2. `blocks passive stale-tab saves from reverting outfit, spriteStyle, preferences, music, or floating.enabled`: verifies `fieldTimestamps` & `_passive: true` protection and monotonic union on `unlockedOutfits`, `collection.keepsakes`, `collection.claimedAchievements`, and `stats.*`.
3. `gacha first daily pull is free, paid pull costs 60 coins, duplicate refunds 35 coins + 15 xp`: verifies coin balance, `collection.keepsakes` union, `stats.gachaTotal`.
4. `7-day daily check-in increments streak once per calendar day and rejects duplicate same-day claim`.
5. `achievement claim grants reward once and rejects double-claim`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_pet_state.mjs"`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `bin/pet-state.mjs`).

- [ ] **Step 3: Implement `bin/pet-state.mjs`**

Implement all exported constants and functions cleanly:
- Read `DATA_DIR = process.env.GEMINI_PET_DATA_DIR || path.join(os.homedir(), ".gemini", "config", "starlight-gemini-pet-data")`.
- Include all 30 crafted `LEVEL_TITLES` (`getLevelTitle(lv)` clamps `Math.min(LEVEL_TITLES.length - 1, Math.max(0, (Number(lv) || 1) - 1))`).
- Include 16 `KEEPSAKE_CATALOG` entries (8 R, 5 SR, 3 SSR) and 18 `ACHIEVEMENT_CATALOG` entries.
- Preserve exact anti-regression logic from v5.2 (`totalProgressScore`, fresh-default guard, `allowDisableFloating` guard, monotonic stats/unlocks) and extend `fieldTimestamps` to cover `spriteStyle`, `outfit`, `floating`, `preferences`, `music`.
- Atomic write via `${STATE_FILE}.${process.pid}.${now}.tmp` + `fs.renameSync`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_pet_state.mjs"`
Expected: All 5 tests PASS, exit code 0.

---

### Task 2: Windows Media, CoreAudio Beat & Local Scene Core (`bin/win_media_core.py` + `bin/win_sensor_daemon.pyw`)

**Files:**
- Create: `e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\win_media_core.py`
- Create: `e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\win_sensor_daemon.pyw`
- Test: `e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_win_media_core.py`

**Interfaces:**
- Consumes: Stock Python 3.12 stdlib + Win32 DLLs (`ole32`, `user32`, `kernel32`, `winmm`), optional `GEMINI_PET_DATA_DIR` env override.
- Produces:
  - `bin/win_media_core.py`:
    - `CoreAudioBeatDetector`: `sample() -> dict(peak, avgPeak, beatPulse, beatBpmEst, audioActive)`
    - `classify_scene_from_process_and_title(proc_name: str, raw_title: str = "") -> str` (pure function returning ONLY `"coding"|"music"|"video"|"gaming"|"reading"|"other"`)
    - `get_foreground_scene(enabled: bool = True) -> str` (reads Win32 foreground exe + in-memory `GetWindowTextW` only for browser processes, immediately discards raw title)
    - `get_afk_seconds() -> int` (`GetLastInputInfo`)
    - `query_smtc(timeout_sec: float = 2.0) -> dict(title, artist, status, sourceApp)` (non-blocking / timeout-guarded WinRT PowerShell query; returns empty stopped dict on error)
    - `send_media_key(action: str) -> bool` (`prev`|`playpause`|`next`)
    - `NativeAudioPlayer`: `handle_command(cmd: dict) -> dict` supporting `play`, `pause`, `resume`, `stop`, `volume`, `next`, `prev` + status snapshot `{ playing, paused, trackId, trackName, volume, queueLen, engine }`
    - `MediaSensorService(data_dir: str, read_prefs_cb=None)`: background thread running CoreAudio at 25Hz, SMTC & scene at 0.4Hz, consuming `music_cmd.json`, writing atomic `live_context.json` (never containing raw window title), with `start()`, `stop()`, `get_snapshot()`.
  - `bin/win_sensor_daemon.pyw`: single-instance headless runner writing `sensor_daemon.pid`, running `MediaSensorService`, auto-exiting if `floating-pet.pyw` is alive (active `floating_pet_runtime.json` heartbeat) or if `sensor_heartbeat.json` is older than 180s.

- [ ] **Step 1: Write failing tests in `tests/test_win_media_core.py`**

`unittest` test cases:
1. `test_beat_detector_triggers_pulse_on_spike`: feeds synthetic baseline `[0.04]*20` then spike `0.38` into `CoreAudioBeatDetector.process_peak(val, now)` -> verifies `beatPulse > 0.5`, cooldown respects `>= 0.22s`, and `peak == 0.0` produces `audioActive is False`.
2. `test_scene_classifier_privacy_and_categories`: checks `Code.exe` -> `"coding"`, `cloudmusic.exe` -> `"music"`, `javaw.exe` -> `"gaming"`, `chrome.exe` + `"哔哩哔哩 - 番剧"` -> `"video"`, `msedge.exe` + `"网易云音乐 - 网页版"` -> `"music"`, `chrome.exe` + `"私密银行账单 - Chrome"` -> `"reading"` — and asserts returned value is strictly in the 6-value enum and never contains any raw title substring.
3. `test_live_context_atomic_write_has_no_raw_title`: runs `MediaSensorService.write_live_context(...)` into a temp dir, parses written `live_context.json`, verifies required keys (`audioPeak`, `beatPulse`, `beatBpmEst`, `musicPlaying`, `trackTitle`, `trackArtist`, `sceneCategory`, `afkSec`, `jukeboxState`, `updatedAt`) and asserts no `windowTitle` / `rawTitle` key exists.
4. `test_coreaudio_and_smtc_smoke_no_crash`: verifies `CoreAudioBeatDetector().sample()` and `query_smtc(timeout_sec=2.0)` execute cleanly on this Windows machine without raising exceptions.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Python312\python.exe -m unittest "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_win_media_core.py" -v`
Expected: FAIL (`ModuleNotFoundError: No module named 'win_media_core'`).

- [ ] **Step 3: Implement `bin/win_media_core.py` and `bin/win_sensor_daemon.pyw`**

Key implementation rules:
- Use the verified CLSID `{BCDE0395-E52F-467C-8E3D-C4579291692E}` for `MMDeviceEnumerator`, `{A95664D2-9614-4F35-A746-DE8DB63617E6}` for `IMMDeviceEnumerator`, and `{C02216F6-8C67-4B5B-9D00-D008E73E0064}` for `IAudioMeterInformation`. Call `CoInitializeEx(None, 2)` on the sampling thread.
- In `query_smtc()`, launch `powershell -NoProfile -WindowStyle Hidden` with `CREATE_NO_WINDOW = 0x08000000` so zero console window ever flashes on Windows! Cache result for 2.5s.
- In `NativeAudioPlayer`, use a clean background `winmm.dll` MCI path for `.mp3`/`.wav` and a hidden persistent PowerShell WPF `System.Windows.Media.MediaPlayer` worker for `.m4a`/`.flac`/`.wma` so volume, pause/resume, stop, and playlist auto-advance all work smoothly with zero console flash.
- `win_sensor_daemon.pyw` exits cleanly when `floating_pet_runtime.json` reports a live PID or after 180s without `sensor_heartbeat.json` updates.

- [ ] **Step 4: Run test & compile check**

Run: `C:\Python312\python.exe -m py_compile "e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\win_media_core.py" "e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\win_sensor_daemon.pyw"; C:\Python312\python.exe -m unittest "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_win_media_core.py" -v`
Expected: All 4 unit tests PASS, exit code 0.

---

### Task 3: Shared Local Music Library & Live Context Service (`bin/music-service.mjs`)

**Files:**
- Create: `e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\music-service.mjs`
- Test: `e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_music_service.mjs`

**Interfaces:**
- Consumes: `bin/pet-state.mjs` (`GLOBAL_DATA_DIR`, `readState`, `writeState`), `bin/win_sensor_daemon.pyw` (spawned on demand on `win32`).
- Produces (exported from `bin/music-service.mjs`):
  - `AUDIO_EXT_MIME` (`.mp3`, `.wav`, `.flac`, `.m4a`, `.ogg`, `.aac`, `.opus`)
  - `getDefaultMusicFolders(): string[]`
  - `scanMusicLibrary(folders?: string[], maxTracks?: number): { folders: string[], tracks: Array<{ id, name, folder, ext, size, mtimeMs }> }`
  - `resolveTrackPath(trackId: string, folders?: string[]): { ok: boolean, filePath?: string, mime?: string, name?: string, size?: number, error?: string }`
  - `updateMusicFolders(action: "add"|"remove"|"reset", folderPath?: string): { ok: boolean, folders: string[], error?: string }`
  - `readLiveContext(opts?: { ensureSensor?: boolean, aiStatus?: string }): object`
  - `sendSystemMediaControl(action: "prev"|"playpause"|"next"): { ok: boolean, action: string }`
  - `sendJukeboxCommand(cmd: object): { ok: boolean, queued: object }`
  - `isFloatingPetRunning(): { running: boolean, pid: number|null, version: string|null }`

- [ ] **Step 1: Write failing tests in `tests/test_music_service.mjs`**

Test cases using `node:test` + isolated temp music folder & `GEMINI_PET_DATA_DIR`:
1. `scans audio files and ignores non-audio files and nonexistent folders`: creates temp dir with `song1.mp3`, `sub/song2.flac`, `readme.txt`, `evil.exe` -> returns exactly 2 tracks with stable IDs; nonexistent extra folder does not throw.
2. `rejects path traversal and disallowed extensions in resolveTrackPath`: passes `../../Windows/win.ini`, base64-encoded outside path, and `.txt` file -> returns `{ ok: false }`.
3. `resolves valid scanned track ID back to canonical path and MIME type`.
4. `readLiveContext handles missing or stale live_context.json gracefully without spawning in test mode (ensureSensor: false)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_music_service.mjs"`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `bin/music-service.mjs`**

Key implementation rules:
- Track IDs are URL-safe base64url encodings of `{ fIdx, rel }` OR deterministic SHA-256 hash lookup from current scanned library — **use deterministic SHA-256 lookup against canonical scanned paths** so arbitrary user strings can NEVER construct a path outside the scanned whitelist!
- `resolveTrackPath` verifies `path.resolve` containment (`realFile.startsWith(realRoot + path.sep)`) AND `AUDIO_EXT_MIME[ext]` whitelist.
- `readLiveContext({ ensureSensor })` updates `sensor_heartbeat.json` (throttled to every 15s), checks `isFloatingPetRunning()` and `sensor_daemon.pid`, and on `win32` spawns `pythonw bin/win_sensor_daemon.pyw` detached (`windowsHide: true`) only if neither is running.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_music_service.mjs"`
Expected: All 4 tests PASS, exit code 0.

---

### Task 4: 6 New Dual-Style Poses & 4 New Outfits Art Assets

**Files:**
- Create: 12 pose PNGs (`assets/sprites/{music,code,shy,curious,yawn,sulk}_hi.png` + `assets/sprites_pixel/{music,code,shy,curious,yawn,sulk}_hi.png`)
- Create: 8 outfit PNGs (`assets/outfits/{maid_ribbon,beret,flower_crown,angel_wings}_hi.png` + `assets/outfits_pixel/{maid_ribbon,beret,flower_crown,angel_wings}_hi.png`)
- Create (scratch build artifact): `C:\Users\25028\.gemini\antigravity\brain\8f563b25-aea7-4d0d-a996-131a23cfaee0\scratch\sprite_sets_v6.json` (24 embedded WebP data URIs: `original` at 384×384 q=86, `pixel` at 128×128 lossless)

**Interfaces:**
- Consumes: Character reference image `C:/Users/25028/.gemini/antigravity/brain/8f563b25-aea7-4d0d-a996-131a23cfaee0/.user_uploaded/media_1797928335783_3cb03102.jpg`, existing `assets/sprites/idle_hi.png` & `assets/sprites_pixel/idle_hi.png`.
- Produces: Complete 12-pose dual-style `768×768` RGBA PNG set, complete 11-overlay dual-style `768×768` RGBA outfit set, and `scratch/sprite_sets_v6.json` ready for injection into `gemini_pet.html`.

- [ ] **Step 1: Generate new sprite sheets via `image-generator` subagent (in parallel)**

Invoke `image-generator` for:
1. **New 3×2 HD Chibi Pose Sheet** (strictly matching `idle_hi.png` character design: periwinkle-purple hair with lilac inner highlights, twin buns, fox ears with ahoge, magenta left eye / amber-gold right eye, dark navy-violet starlight dress, fluffy purple-pink fox tail, pure solid chroma-key green/white studio background with zero grid lines and zero text):
   - Top row: `music` (wearing sleek starlight headphones, eyes happily closed, swaying with tiny floating notes), `code` (holding a cute mini glowing star laptop/typing intently), `shy` (blushing cheeks, covering lower face with both hands, peeking with heterochromia eyes).
   - Bottom row: `curious` (holding a cute star-handle magnifying glass, leaning slightly forward investigating), `yawn` (rubbing one eye while yawning sleepily, droopy eyelids), `sulk` (puffed cheeks, arms crossed pouting adorably).
2. **New 3×2 Pixel-Voxel Pose Sheet** (matching `sprites_pixel/idle_hi.png` crisp 16-bit/voxel chibi style, exact same 6 poses in identical 3×2 layout, clean flat background, zero grid lines, zero text).
3. **4 New Outfit Overlay Accessories** (clean transparent/solid-key background, proportioned to sit cleanly on the 768×768 chibi head/back anchor matching existing `assets/outfits/crown_hi.png` & `witch_hi.png`): `maid_ribbon` (星夜蕾丝女仆发带), `beret` (星空画家贝雷帽), `flower_crown` (樱雪星花环), `angel_wings` (星羽小翼 — paired starlight wings positioned behind shoulders).

- [ ] **Step 2: Slice, zero-halo alpha matte, 6× nearest-upscale pixel art, and export `sprite_sets_v6.json`**

Use a temporary Python script in `scratch/` (if Pillow/numpy needed, install into `scratch\.venv_art` and remove `.venv_art` at the end of Step 3):
- Flood-fill background removal from borders + morphological edge decontamination + white-halo color-unmixing so there are ZERO white blocks or jagged halos on dark backgrounds (like DSH dark mansion theme!).
- Center & bottom-align each pose on `768×768` RGBA matching existing `idle_hi.png` foot baseline and bounding box scale (`~84%` height).
- For `sprites_pixel/*_hi.png` and `outfits_pixel/*_hi.png`: downsample clean cell to `128×128` crisp pixel art, then upscale 6× with `NEAREST` to `768×768`.
- Export `scratch/sprite_sets_v6.json` encoding all 12 `original` poses as `384×384` WebP (`quality=86`) and all 12 `pixel` poses as `128×128` lossless WebP.

- [ ] **Step 3: Visually inspect generated contact sheet & run automated asset verification**

Verify via `read_file` on a dark-background composite contact sheet (so any white fringe is immediately visible!) + script assertion:
- All 24 pose files + 22 outfit overlay files exist, are `768×768` RGBA, have alpha=0 on all 4 corners, and `scratch/sprite_sets_v6.json` total size `<= 950_000` bytes.
- Clean up temporary `scratch\.venv_art` once verified.

---

### Task 5: Upgrade Antigravity MCP Server (`bin/pet-mcp-server.mjs`)

**Files:**
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\pet-mcp-server.mjs`
- Test: `e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_mcp_server_v6.mjs`

**Interfaces:**
- Consumes: `bin/pet-state.mjs`, `bin/music-service.mjs`, `bin/llm-chat.mjs`.
- Produces: JSON-RPC 2.0 MCP tools:
  - Preserved public tools: `open_pet`, `open_pet_inline`, `open_pet_corner`, `launch_floating_pet`, `get_pet_summary`
  - Preserved internal UI tools: `load_pet_state`, `save_pet_state`, `load_chat_bundle`, `save_chat_config`, `chat_with_pet`, `test_api_connection`, `fetch_provider_models`, `get_telemetry`, `reset_api_usage`, `manage_chat_sessions`
  - New v6 tools: `pet_get_live_context`, `pet_music_list`, `pet_music_folders`, `pet_music_play`, `pet_music_control`, `pet_gacha_pull`, `pet_claim_checkin`, `pet_claim_achievement`
  - Exported/internal helper: `shouldReplaceFloatingPet(runtimeInfo, targetVersion = "6.0.0"): boolean`

- [ ] **Step 1: Write failing integration test in `tests/test_mcp_server_v6.mjs`**

Spawns `node bin/pet-mcp-server.mjs` with an isolated temp `GEMINI_PET_DATA_DIR` seeded with a v5.2 Lv.12 save (`schemaVersion: 3`) + a fake older `floating_pet_runtime.json` (`version: "5.2.0"`):
1. Sends `initialize` + `tools/list` -> asserts all v5 tools AND all 8 new v6 tools are registered.
2. Calls `load_pet_state` -> asserts `schemaVersion === 4`, `level === 12`, `coins === 1465`, intact outfits.
3. Calls `pet_get_live_context`, `pet_music_list`, `pet_gacha_pull`, `pet_claim_checkin` -> asserts `ok: true` structured responses and persisted updates.
4. Calls `get_pet_summary` -> asserts `levelTitle` does not contain `"undefined"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_mcp_server_v6.mjs"`
Expected: FAIL (new tools unknown).

- [ ] **Step 3: Refactor & upgrade `bin/pet-mcp-server.mjs`**

- Replace duplicated state helpers with imports from `./pet-state.mjs` and `./music-service.mjs`.
- Track local `mcpAiState = { status: "idle", updatedAt: 0 }` during `chat_with_pet` / tool execution and surface it in `pet_get_live_context`.
- In `controlFloatingDesktopPet`, check `isFloatingPetRunning()`: if running with `!version || version < "6.0.0"`, terminate that old PID cleanly before spawning v6.0.0 `floating-pet.pyw` so upgrading users seamlessly hot-swap to v6.0.

- [ ] **Step 4: Run test & syntax check**

Run: `node --check "e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\pet-mcp-server.mjs"; node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_mcp_server_v6.mjs"`
Expected: PASS, exit code 0.

---

### Task 6: Upgrade Interactive Pet Card & Build Pipeline (`gemini_pet.html` + `scratch/assemble_v6.py`)

**Files:**
- Modify: `C:\Users\25028\.gemini\antigravity\brain\8f563b25-aea7-4d0d-a996-131a23cfaee0\gemini_pet.html`
- Create: `C:\Users\25028\.gemini\antigravity\brain\8f563b25-aea7-4d0d-a996-131a23cfaee0\scratch\assemble_v6.py`
- Rebuild: `e:\gemini ai\协作\starlight-gemini-pet-plugin\app\pet-mcp-app.html`

**Interfaces:**
- Consumes: `scratch/sprite_sets_v6.json` (Task 4), MCP tools (Task 5), DSH HTTP routes & `postMessage` persistent player contract (Task 8).
- Produces: Built `app/pet-mcp-app.html` (`≤ 2.4 MB`, 0 missing DOM IDs, valid JS syntax).
- `postMessage` contract between iframe `pet-mcp-app.html` and DSH parent `dsh/client.js`:
  - Child → Parent: `{ type: "sgp:music-cmd", cmd: "playTrack"|"toggle"|"next"|"prev"|"stop"|"volume"|"ambient"|"playMode"|"sync", payload }`
  - Parent → Child: `{ type: "sgp:music-state", state: { playing, paused, mode, trackId, trackName, volume, ambientPreset, currentTime, duration, bars: number[24], beatPulse } }`

- [ ] **Step 1: Create `scratch/assemble_v6.py` with bridge extraction, size gate, and DOM/syntax assertions**

`assemble_v6.py` must:
1. Extract the verified MCP Apps Bridge `<script>` block from the existing `app/pet-mcp-app.html` (saving a backup copy at `scratch/bridge_v5_base.js` if not already saved) and append a clean thin v6 extension adding `callTool(name, args)`, `getLiveContext()`, `musicList()`, `musicFolders(action, folderPath)`, `musicPlay(cmd)`, `musicControl(action)`, `pullGacha()`, `claimCheckIn()`, `claimAchievement(id)`.
2. Inject `scratch/sprite_sets_v6.json` into `SPRITE_SETS` inside `gemini_pet.html`.
3. Assert 0 missing DOM IDs (`getElementById` vs `id="..."`), assert output `app/pet-mcp-app.html` size `<= 2_516_582` bytes (2.4 MiB), and run `node --check` on the extracted UI script.

- [ ] **Step 2: Upgrade `gemini_pet.html` with all v6.0 features**

Implement cleanly inside `gemini_pet.html`:
1. **30-Level `LEVEL_TITLES` & 12 Outfits**: Fix `Lv.12 undefined` with safe clamped lookup; add crisp SVG overlays for `maid_ribbon`, `beret`, `flower_crown`, `angel_wings` in `OUTFITS`; show unlocked counts `x/12`.
2. **12 Poses + 12 Autonomous Idle Routines + Manual `🎭 动作` Popover**: Extend `setPose()` for all 12 poses (`music`, `code`, `shy`, `curious`, `yawn`, `sulk` + existing 6); add weighted non-repeating idle micro-animation scheduler (`breath_soft`, `ear_twitch`, `look_around`, `stretch`, `happy_hop`, `spin_twirl`, `tail_wag`, `hum_tune`, `butterfly_chase`, `daydream_nod`, `yawn_drowsy`, `sulk_stomp`) layered smoothly with patrol; add `🎭 动作` HUD button & compact action pad.
3. **`🎵 音乐` Starlight Jukebox Modal**:
   - HUD `🎵` button + subtle stage now-playing pill when music is active.
   - Tab 1 **电脑音乐库**: Folder list + add/remove folder + track search + track list + **本地选曲/选文件夹** (`<input type="file" accept="audio/*" multiple>`) + Prev/Play-Pause/Next + Loop/Shuffle + Volume + 24-bar FFT spectrum canvas. In DSH iframe mode, delegates playback to persistent parent via `postMessage` so closing modal never stops music! In Antigravity mode, file-picker tracks play via local Blob + Web Audio `AnalyserNode` and scanned PC folder tracks trigger `mcpHost.musicPlay(...)`.
   - Tab 2 **系统正在播放**: Shows live Windows SMTC track title/artist/status + live beat meter bar + `上一首 / 播放暂停 / 下一首` media keys + beat sensitivity selector (`soft`/`normal`/`party`) + `跟随系统音乐律动` toggle.
   - Tab 3 **放松氛围音**: 3 pure Web Audio procedural presets (`starlight_box` 星光八音盒, `soft_rain` 窗边微雨, `lofi_warm` 深夜 Lo-Fi 暖弦) with live `AnalyserNode` 24-bar spectrum (delegated to DSH parent when in DSH iframe so it persists after modal close!).
4. **Playground `🎮` Expansion (4 Mini-Games)**: Keep Catch Star Candy & RPS; add **🎵 星光节拍拍** (4-lane `D/F/J/K` & click rhythm game with combo/score/coins/mood) and **✨ 记忆星图** (4×3 memory flip game with pose reactions & coin/XP rewards).
5. **🎰 扭蛋机 & 📖 图鉴与成就 & 🎁 7日签到 & 随机奇遇**:
   - Add Gacha tab/view (free daily pull + 60🪙 pull + animated reveal + 16-keepsake album).
   - Upgrade Achievements view to 18 badges with one-click claim buttons.
   - Upgrade Daily Check-in to 7-day streak card + Stage Random Encounter clickable floating orb (流星许愿 / 神秘零食盒 / 音符精灵).
6. **Settings `⚙️` Toggles**: Add toggles for `本地前台场景感知`, `跟随电脑音乐律动`, `律动强度`, `自主待机微动作` (persisted via `stampField("preferences")`).
7. **Live Context Sync**: Gentle 1.5s poll (`mcpHost.getLiveContext()` in Antigravity, `/gemini-pet/api/live-context` in DSH) reacting smoothly to external PC music, foreground scene category, AFK, late-night, and AI status.

- [ ] **Step 3: Run `assemble_v6.py` and verify output**

Run: `C:\Python312\python.exe "C:\Users\25028\.gemini\antigravity\brain\8f563b25-aea7-4d0d-a996-131a23cfaee0\scratch\assemble_v6.py"`
Expected: `0 missing DOM IDs`, HTML size `<= 2.4 MB`, UI JS syntax PASS, `app/pet-mcp-app.html` written.

---

### Task 7: Upgrade Windows Transparent Floating Pet (`bin/floating-pet.pyw`)

**Files:**
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\floating-pet.pyw`

**Interfaces:**
- Consumes: `bin/win_media_core.py` (`MediaSensorService`), `assets/sprites/*_hi.png` (12), `assets/sprites_pixel/*_hi.png` (12), `assets/outfits/*_hi.png` (11), `assets/outfits_pixel/*_hi.png` (11), `pet_state.json`.
- Produces: Running v6.0.0 transparent Win32 GDI+ floating pet writing `floating_pet_runtime.json` (`{ pid, version: "6.0.0", startedAt }`) and live `live_context.json`.

- [ ] **Step 1: Upgrade `bin/floating-pet.pyw` runtime, assets, motion & music awareness**

Key changes in `bin/floating-pet.pyw`:
1. Add `FLOATING_PET_VERSION = "6.0.0"` and write `floating_pet_runtime.json` on startup (clean up on exit) so upgrades auto-replace older instances.
2. Extend sprite loader (`POSES = ["idle","pat","poke","eat","cheer","sleep","music","code","shy","curious","yawn","sulk"]`) and outfit loader (`OUTFITS` adding `maid_ribbon`, `beret`, `flower_crown`, `angel_wings`) for both `original` and `pixel` styles (with graceful fallback to `idle` if any file missing).
3. Start `MediaSensorService(GLOBAL_DIR, read_prefs_cb=...)` inside `floating-pet.pyw` so CoreAudio 25Hz beat detection, SMTC track info, privacy-safe foreground scene enum, AFK timer, and `NativeAudioPlayer` all run inside the single floating-pet process (zero duplicate daemon!).
4. Upgrade the 60fps animation engine:
   - Layer 12 autonomous idle micro-animations (weighted non-repeating every 7–16s) cleanly without fighting drag or patrol coordinates.
   - Real-time beat-synced music dance when `musicPlaying` and `preferences.musicSync` is enabled: auto-switches to `music` pose (or `cheer` on big beats), applies beat-driven vertical hop + squash-stretch + sway scaled by `beatSensitivity`, spawns floating `♪ ♫ ✨` particles, and gently displays `🎵 正在听：歌名` on track change.
   - Status reactions: foreground scene (`coding`→`code`, `music`→`music`, `gaming`→`cheer`, `video`→`eat` relaxed), AFK (`>= 5m` yawn, `>= 15m` sleep, return→cheer welcome), late-night (`23:00–04:59` sleepy `yawn` reminder), continuous coding `>= 90m` stretch reminder, sulking → `sulk` pose.
   - Right-click context menu & hover controls: add **🎭 快捷动作** submenu (听歌/敲代码/害羞/侦探/打哈欠/撒娇/跳舞/猜拳/变魔术), **🎵 音乐控制** submenu (上一首 / 播放暂停 / 下一首 / 开关音乐律动), and **🌐 场景感知开关**.

- [ ] **Step 2: Syntax check & live smoke test**

Run: `C:\Python312\python.exe -m py_compile "e:\gemini ai\协作\starlight-gemini-pet-plugin\bin\floating-pet.pyw"`
Expected: Exit code 0, zero syntax errors.

---

### Task 8: Upgrade DeepSeek Harness Plugin (`dsh/index.mjs` & `dsh/client.js`)

**Files:**
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\dsh\index.mjs`
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\dsh\client.js`
- Test: `e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_dsh_v6.mjs`

**Interfaces:**
- Consumes: `bin/pet-state.mjs`, `bin/music-service.mjs`, `app/pet-mcp-app.html`, `assets/*_hi.png` (12 poses + 11 outfits × 2 styles).
- Produces:
  - DSH HTTP API routes (preserving all v5.2 routes + adding):
    - `GET /gemini-pet/api/live-context`
    - `GET /gemini-pet/api/music/list`
    - `POST /gemini-pet/api/music/folders`
    - `GET /gemini-pet/api/music/stream` (HTTP 206 Range streaming, 403 on invalid/traversal track ID)
    - `POST /gemini-pet/api/music/control`
    - `POST /gemini-pet/api/action`
    - `POST /gemini-pet/api/gacha`
    - `POST /gemini-pet/api/checkin`
    - `POST /gemini-pet/api/achievement`
  - DSH persistent client audio host in `shell.overlay` (`dsh/client.js`) communicating with iframe via `sgp:music-cmd` / `sgp:music-state`.

- [ ] **Step 1: Write failing test in `tests/test_dsh_v6.mjs`**

Creates a minimal mock Cordis `ctx` (`webServer`, `agents`, `commands`, `skills`, `tools`), mounts `dsh/index.mjs` against an isolated temp `GEMINI_PET_DATA_DIR` and temp music dir containing a valid dummy `.mp3` file:
1. Verifies `GET /gemini-pet/api/music/list` returns the scanned `.mp3` track.
2. Verifies `GET /gemini-pet/api/music/stream?id=<valid>` with `Range: bytes=0-15` returns HTTP `206` with `Content-Range` and exact 16 bytes.
3. Verifies `GET /gemini-pet/api/music/stream?id=../../etc/passwd` returns HTTP `403`.
4. Verifies `GET /gemini-pet/api/live-context`, `POST /gemini-pet/api/gacha`, `POST /gemini-pet/api/checkin`, and `POST /gemini-pet/api/dsh-live` return valid v6 payloads with `levelTitle` never `"undefined"`.
5. Verifies `dsh/client.js` parses cleanly with `node --check` and declares `ASSET_VER = "600"` and `sgp:music-cmd` / `sgp:music-state` handlers.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_dsh_v6.mjs"`
Expected: FAIL (missing new routes & `ASSET_VER` still `"551"`).

- [ ] **Step 3: Upgrade `dsh/index.mjs` and `dsh/client.js`**

In `dsh/index.mjs`:
- Replace duplicated state helpers with imports from `../bin/pet-state.mjs` and `../bin/music-service.mjs`.
- Map DSH `agents` events to expressive v6 poses (`thinking`→`curious`, `tool`→`code`, `approval`→`curious`, `done`→`cheer`, `error`→`sulk`).
- Register all 9 new HTTP routes including full HTTP `206 Partial Content` Range streaming for `/gemini-pet/api/music/stream` using `resolveTrackPath` (strict 403 on failure).

In `dsh/client.js`:
- Bump `ASSET_VER = "600"`.
- Hoist persistent `<audio>` + Web Audio `AnalyserNode` (24-bar FFT) + 3-preset procedural ambient synthesizer into `shell.overlay` so music keeps playing smoothly after closing the panel modal or switching chats; bridge control & spectrum frames to the iframe via `window.addEventListener("message", ...)` (`sgp:music-cmd` / `sgp:music-state`).
- Support all 12 poses & 12 outfits (`maid_ribbon`, `beret`, `flower_crown`, `angel_wings`).
- Add 12 autonomous idle micro-animations + real-time beat-synced music dance (driven by either local persistent `AnalyserNode` OR Windows CoreAudio `live-context` at 250ms while music is playing / 1.5s when idle).
- Upgrade hover dock to `🎀面板 · 🎭动作 · 🎵音乐 · 🚶巡游 · 👾体素` with compact viewport-clamped popovers for instant action triggers and music play/pause/prev/next + ambient quick toggle.
- Preserve all 5 official DSH slots and v5.2 zero-snapback 60fps patrol.

- [ ] **Step 4: Run test & syntax checks**

Run: `node --check "e:\gemini ai\协作\starlight-gemini-pet-plugin\dsh\index.mjs"; node --check "e:\gemini ai\协作\starlight-gemini-pet-plugin\dsh\client.js"; node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_dsh_v6.mjs"`
Expected: All assertions PASS, exit code 0.

---

### Task 9: Metadata Bump, Full Regression Suite & Local-Only Dual-Platform Deployment

**Files:**
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\package.json`
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\plugin.json`
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\skills\starlight-gemini-pet\SKILL.md`
- Modify: `e:\gemini ai\协作\starlight-gemini-pet-plugin\CHANGELOG.md`
- Sync (local only): `C:\Users\25028\.gemini\config\plugins\starlight-gemini-pet\` and `E:\ai\dsh1-home\local-plugins\dsh-starlight-gemini-pet\`

**Interfaces:**
- Consumes: All completed files from Tasks 1–8.
- Produces: Locally verified & live-running v6.0.0 across both Antigravity and DSH, with ZERO remote GitHub push.

- [ ] **Step 1: Bump version metadata & update docs to `6.0.0`**

Update `package.json` (`version: "6.0.0"`, keep `name: "dsh-starlight-gemini-pet"` and zero `dependencies`), `plugin.json` (`version: "6.0.0"`, keep `name: "starlight-gemini-pet"`), `skills/starlight-gemini-pet/SKILL.md`, and `CHANGELOG.md` (documenting v6.0.0 local preview features & seamless upgrade from v5.2).

- [ ] **Step 2: Run entire automated test suite**

Run:
```powershell
node --test "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_pet_state.mjs" "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_music_service.mjs" "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_mcp_server_v6.mjs" "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_dsh_v6.mjs"
C:\Python312\python.exe -m unittest "e:\gemini ai\协作\starlight-gemini-pet-plugin\tests\test_win_media_core.py" -v
```
Expected: 100% PASS, 0 failures.

- [ ] **Step 3: Local-only sync to Antigravity & DSH + live floating pet verification**

1. Snapshot real user save stats before sync (`level`, `coins`, `unlockedOutfits.length`) to verify zero loss.
2. Stop any running `floating-pet.pyw` / `win_sensor_daemon.pyw` (`Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -match 'floating-pet\.pyw|win_sensor_daemon\.pyw' }`).
3. Sync workspace repo files into `C:\Users\25028\.gemini\config\plugins\starlight-gemini-pet\` (excluding `.git`, `tests`, `docs/superpowers`).
4. Sync slimmed plugin (`dsh/`, `app/`, `bin/`, `assets/*_hi.png` + `assets/logo.png`, `skills/`, `cordis.patch.yml`, `package.json`, `plugin.json`, `mcp_config.json`, `README.md`, `CHANGELOG.md`, `LICENSE`) into `E:\ai\dsh1-home\local-plugins\dsh-starlight-gemini-pet\`.
5. Launch `pythonw "C:\Users\25028\.gemini\config\plugins\starlight-gemini-pet\bin\floating-pet.pyw"`, wait 2s, verify process alive, `floating_pet_runtime.json` reports `"version": "6.0.0"`, `live_context.json` is freshly written with no raw window title, and real `pet_state.json` still preserves user's Lv.12+ / coins / outfits cleanly.
6. Confirm NO `git push` was run (`git status` strictly local).

---

## Self-Review Checklist
- **Spec coverage:** Every spec section (12 poses + 12 outfits, 12 idles + Action Pad, CoreAudio 25Hz + SMTC + local jukebox + 3 ambient presets + DSH persistent background audio, full-sensory status awareness + privacy redline, Lv.30 + Rhythm/Memory mini-games + Gacha/16 keepsakes + 18 achievements + 7-day check-in + random encounters, v3→v4 migration + floating pet hot-replace + local-only gate) maps to Tasks 1–9.
- **Type & contract consistency:** `bin/pet-state.mjs`, `bin/music-service.mjs`, `bin/win_media_core.py`, `sgp:music-cmd`/`sgp:music-state`, `floating_pet_runtime.json`, `live_context.json`, and `ASSET_VER = "600"` match identically across all referencing tasks.
- **Review Focus coverage:** All 5 failure modes are pinned to concrete automated tests in Tasks 1, 2, 3, 5, and 8.
