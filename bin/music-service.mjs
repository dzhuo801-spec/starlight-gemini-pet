/**
 * Starlight Gemini Pet v6.0.0 — Zero-Dependency Local Music Library & Live Context Service.
 * Shared by Antigravity MCP Server (bin/pet-mcp-server.mjs) and DeepSeek Harness (dsh/index.mjs).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  GLOBAL_DATA_DIR,
  ensureDataDir,
  getDefaultMusicDirs,
  readState,
  writeState,
} from "./pet-state.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SENSOR_DAEMON_PATH = path.join(__dirname, "win_sensor_daemon.pyw");
const LIVE_CONTEXT_FILE = path.join(GLOBAL_DATA_DIR, "live_context.json");
const MUSIC_CMD_FILE = path.join(GLOBAL_DATA_DIR, "music_cmd.json");
const HEARTBEAT_FILE = path.join(GLOBAL_DATA_DIR, "sensor_heartbeat.json");
const SENSOR_PID_FILE = path.join(GLOBAL_DATA_DIR, "sensor_daemon.pid");
const FLOATING_RUNTIME_FILE = path.join(GLOBAL_DATA_DIR, "floating_pet_runtime.json");

export const AUDIO_EXT_MIME = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
};

let lastHeartbeatWrite = 0;
let lastSensorSpawnAttempt = 0;

export function getDefaultMusicFolders() {
  return getDefaultMusicDirs();
}

function trackIdForCanonicalPath(realPath) {
  return crypto.createHash("sha256").update(realPath.toLowerCase()).digest("hex").slice(0, 16);
}

function resolveAllowedRoots(folders) {
  const list = Array.isArray(folders) && folders.length ? folders : readState().music?.folders || getDefaultMusicFolders();
  const roots = [];
  for (const raw of list) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const resolved = fs.realpathSync(path.resolve(raw.trim()));
      const stat = fs.statSync(resolved);
      if (stat.isDirectory()) roots.push(resolved);
    } catch (_) {}
  }
  return Array.from(new Set(roots));
}

function walkAudioFiles(rootDir, currentDir, depth, maxDepth, out, limit) {
  if (depth > maxDepth || out.length >= limit) return;
  let entries;
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch (_) {
    return;
  }
  for (const ent of entries) {
    if (out.length >= limit) break;
    if (ent.name.startsWith(".")) continue;
    const full = path.join(currentDir, ent.name);
    if (ent.isDirectory()) {
      walkAudioFiles(rootDir, full, depth + 1, maxDepth, out, limit);
    } else if (ent.isFile()) {
      const ext = path.extname(ent.name).toLowerCase();
      if (!AUDIO_EXT_MIME[ext]) continue;
      try {
        const real = fs.realpathSync(full);
        const rel = path.relative(rootDir, real);
        if (rel.startsWith("..") || path.isAbsolute(rel)) continue;
        const st = fs.statSync(real);
        out.push({
          id: trackIdForCanonicalPath(real),
          name: path.basename(ent.name, ext),
          fileName: ent.name,
          folder: rootDir,
          relPath: rel,
          ext,
          mime: AUDIO_EXT_MIME[ext],
          size: st.size,
          mtimeMs: st.mtimeMs,
          _realPath: real,
        });
      } catch (_) {}
    }
  }
}

export function scanMusicLibrary(folders = null, maxTracks = 400) {
  const roots = resolveAllowedRoots(folders);
  const rawTracks = [];
  for (const root of roots) {
    walkAudioFiles(root, root, 0, 4, rawTracks, maxTracks);
  }
  rawTracks.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  const tracks = rawTracks.map(({ _realPath, ...pub }) => pub);
  return { folders: roots, tracks };
}

export function resolveTrackPath(trackId, folders = null) {
  const tid = String(trackId || "").trim();
  if (!tid || !/^[a-f0-9]{16}$/i.test(tid)) {
    return { ok: false, error: "Invalid track ID" };
  }
  const roots = resolveAllowedRoots(folders);
  const rawTracks = [];
  for (const root of roots) {
    walkAudioFiles(root, root, 0, 4, rawTracks, 500);
  }
  const hit = rawTracks.find((t) => t.id === tid);
  if (!hit || !hit._realPath) {
    return { ok: false, error: "Track not found in authorized music folders" };
  }
  const ext = path.extname(hit._realPath).toLowerCase();
  if (!AUDIO_EXT_MIME[ext]) {
    return { ok: false, error: "Disallowed audio extension" };
  }
  const inside = roots.some((r) => {
    const rel = path.relative(r, hit._realPath);
    return rel && !rel.startsWith("..") && !path.isAbsolute(rel);
  });
  if (!inside) {
    return { ok: false, error: "Path outside authorized music folders" };
  }
  return {
    ok: true,
    id: hit.id,
    name: hit.name,
    filePath: hit._realPath,
    mime: AUDIO_EXT_MIME[ext],
    size: hit.size,
  };
}

export function updateMusicFolders(action, folderPath = "") {
  const cur = readState();
  let folders = Array.isArray(cur.music?.folders) ? [...cur.music.folders] : getDefaultMusicFolders();
  const act = String(action || "").toLowerCase();

  if (act === "add") {
    const p = path.resolve(String(folderPath || "").trim());
    if (!folderPath || !fs.existsSync(p) || !fs.statSync(p).isDirectory()) {
      return { ok: false, folders, error: "文件夹不存在或无法访问，请检查路径。" };
    }
    if (!folders.includes(p)) folders.push(p);
  } else if (act === "remove") {
    const target = String(folderPath || "").trim().toLowerCase();
    folders = folders.filter((f) => f.toLowerCase() !== target);
  } else if (act === "reset") {
    folders = getDefaultMusicFolders();
  } else {
    return { ok: false, folders, error: "Unsupported folder action" };
  }

  const saved = writeState({
    ...cur,
    music: { ...(cur.music || {}), folders },
    fieldTimestamps: { ...(cur.fieldTimestamps || {}), music: Date.now() },
  });
  return { ok: true, folders: saved.music.folders };
}

function isPidAlive(pid) {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (_) {
    return false;
  }
}

export function isFloatingPetRunning() {
  try {
    if (fs.existsSync(FLOATING_RUNTIME_FILE)) {
      const rt = JSON.parse(fs.readFileSync(FLOATING_RUNTIME_FILE, "utf8"));
      const pid = Number(rt.pid || 0);
      if (pid && isPidAlive(pid)) {
        return { running: true, pid, version: String(rt.version || "5.2.0") };
      }
    }
  } catch (_) {}
  try {
    const legacyPidFile = path.join(GLOBAL_DATA_DIR, "floating.pid");
    if (fs.existsSync(legacyPidFile)) {
      const pid = Number(fs.readFileSync(legacyPidFile, "utf8").trim() || 0);
      if (pid && isPidAlive(pid)) {
        return { running: true, pid, version: "5.2.0" };
      }
    }
  } catch (_) {}
  return { running: false, pid: null, version: null };
}

function isSensorDaemonRunning() {
  try {
    if (fs.existsSync(SENSOR_PID_FILE)) {
      const pid = Number(fs.readFileSync(SENSOR_PID_FILE, "utf8").trim() || 0);
      if (pid && isPidAlive(pid)) return true;
    }
  } catch (_) {}
  return false;
}

function touchHeartbeat() {
  const now = Date.now();
  if (now - lastHeartbeatWrite < 12000) return;
  lastHeartbeatWrite = now;
  try {
    ensureDataDir();
    fs.writeFileSync(HEARTBEAT_FILE, JSON.stringify({ ts: now }), "utf8");
  } catch (_) {}
}

export function ensureSensorRunning() {
  if (process.platform !== "win32") return false;
  touchHeartbeat();
  if (isFloatingPetRunning().running || isSensorDaemonRunning()) return true;
  const now = Date.now();
  if (now - lastSensorSpawnAttempt < 8000) return false;
  lastSensorSpawnAttempt = now;
  if (!fs.existsSync(SENSOR_DAEMON_PATH)) return false;
  try {
    const child = spawn("pythonw", [SENSOR_DAEMON_PATH], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: { ...process.env, GEMINI_PET_DATA_DIR: GLOBAL_DATA_DIR },
    });
    child.on("error", () => {
      try {
        const fb = spawn("python", [SENSOR_DAEMON_PATH], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
          env: { ...process.env, GEMINI_PET_DATA_DIR: GLOBAL_DATA_DIR },
        });
        fb.unref();
      } catch (_) {}
    });
    child.unref();
    return true;
  } catch (_) {
    return false;
  }
}

export function readLiveContext(opts = {}) {
  const ensureSensor = opts.ensureSensor !== false;
  if (ensureSensor) ensureSensorRunning();
  const now = Date.now();
  const base = {
    audioPeak: 0,
    beatPulse: 0,
    beatBpmEst: 108,
    musicPlaying: false,
    trackTitle: "",
    trackArtist: "",
    smtcStatus: "stopped",
    sceneCategory: "other",
    afkSec: 0,
    jukeboxState: { playing: false, paused: false, trackId: "", trackName: "", volume: 0.7 },
    aiStatus: String(opts.aiStatus || "idle"),
    hourOfDay: new Date().getHours(),
    stale: true,
    updatedAt: 0,
  };
  try {
    if (fs.existsSync(LIVE_CONTEXT_FILE)) {
      const data = JSON.parse(fs.readFileSync(LIVE_CONTEXT_FILE, "utf8"));
      const age = now - Number(data.updatedAt || 0);
      const stale = age > 6500;
      return {
        ...base,
        ...data,
        musicPlaying: stale ? false : Boolean(data.musicPlaying),
        audioPeak: stale ? 0 : Number(data.audioPeak || 0),
        beatPulse: stale ? 0 : Number(data.beatPulse || 0),
        aiStatus: String(opts.aiStatus || data.aiStatus || "idle"),
        hourOfDay: new Date().getHours(),
        stale,
      };
    }
  } catch (_) {}
  return base;
}

export function sendJukeboxCommand(cmd) {
  ensureDataDir();
  ensureSensorRunning();
  const payload = { ...(cmd || {}), ts: Date.now() };
  const tmp = `${MUSIC_CMD_FILE}.${process.pid}.${payload.ts}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
  fs.renameSync(tmp, MUSIC_CMD_FILE);
  return { ok: true, queued: payload };
}

function versionLessThan(a, b) {
  const pa = String(a || "0.0.0").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0.0.0").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) < (pb[i] || 0)) return true;
    if ((pa[i] || 0) > (pb[i] || 0)) return false;
  }
  return false;
}

export function replaceOldFloatingPetIfNeeded(targetVersion = "6.0.0") {
  const rt = isFloatingPetRunning();
  if (!rt.running || !rt.pid || !versionLessThan(rt.version, targetVersion)) return false;
  try {
    process.kill(rt.pid);
  } catch (_) {}
  // Wait synchronously up to 1.5s for old PID to exit cleanly so new single-instance check never races!
  const deadline = Date.now() + 1500;
  const sab = new SharedArrayBuffer(4);
  const ia = new Int32Array(sab);
  while (Date.now() < deadline && isPidAlive(rt.pid)) {
    try { Atomics.wait(ia, 0, 0, 50); } catch (_) { break; }
  }
  return true;
}

export function buildValidatedQueue(folders = null) {
  const roots = resolveAllowedRoots(folders);
  const rawTracks = [];
  for (const root of roots) {
    walkAudioFiles(root, root, 0, 4, rawTracks, 400);
  }
  rawTracks.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  return rawTracks.map((t) => ({ id: t.id, name: t.name, filePath: t._realPath }));
}

export function sendSystemMediaControl(action) {
  const act = String(action || "playpause").toLowerCase();
  if (!["prev", "playpause", "next", "stop"].includes(act)) {
    return { ok: false, action: act, error: "Unsupported media key" };
  }
  sendJukeboxCommand({ op: "media_key", key: act });
  return { ok: true, action: act };
}
