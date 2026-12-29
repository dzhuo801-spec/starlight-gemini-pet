import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-music-data-"));
const tmpMusic = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-music-lib-"));
const tmpOutside = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-music-out-"));
process.env.GEMINI_PET_DATA_DIR = tmpData;

fs.writeFileSync(path.join(tmpMusic, "song1.mp3"), Buffer.from("ID3dummy-mp3-content-1234567890"));
fs.mkdirSync(path.join(tmpMusic, "sub"), { recursive: true });
fs.writeFileSync(path.join(tmpMusic, "sub", "song2.flac"), Buffer.from("fLaCdummy-flac-content"));
fs.writeFileSync(path.join(tmpMusic, "readme.txt"), "not audio");
fs.writeFileSync(path.join(tmpMusic, "evil.exe"), "MZ");
fs.writeFileSync(path.join(tmpOutside, "secret.mp3"), Buffer.from("ID3outside"));

const svc = await import("../bin/music-service.mjs");

test("scans audio files and ignores non-audio files and nonexistent folders", () => {
  const res = svc.scanMusicLibrary([tmpMusic, path.join(tmpMusic, "does-not-exist-xyz")]);
  assert.equal(res.tracks.length, 2);
  const names = res.tracks.map((t) => t.name).sort();
  assert.deepEqual(names, ["song1", "song2"]);
  assert.ok(res.tracks.every((t) => typeof t.id === "string" && t.id.length >= 12));
});

test("rejects path traversal and disallowed extensions in resolveTrackPath", () => {
  const bad1 = svc.resolveTrackPath("../../Windows/win.ini", [tmpMusic]);
  assert.equal(bad1.ok, false);
  const bad2 = svc.resolveTrackPath(path.join(tmpOutside, "secret.mp3"), [tmpMusic]);
  assert.equal(bad2.ok, false);
  const bad3 = svc.resolveTrackPath("readme.txt", [tmpMusic]);
  assert.equal(bad3.ok, false);
  const bad4 = svc.resolveTrackPath("", [tmpMusic]);
  assert.equal(bad4.ok, false);
});

test("resolves valid scanned track ID back to canonical path and MIME type", () => {
  const lib = svc.scanMusicLibrary([tmpMusic]);
  const mp3 = lib.tracks.find((t) => t.ext === ".mp3");
  assert.ok(mp3);
  const resolved = svc.resolveTrackPath(mp3.id, [tmpMusic]);
  assert.equal(resolved.ok, true);
  assert.equal(resolved.mime, "audio/mpeg");
  assert.ok(resolved.filePath.endsWith("song1.mp3"));
});

test("readLiveContext handles missing or stale live_context.json gracefully without spawning", () => {
  const ctx = svc.readLiveContext({ ensureSensor: false, aiStatus: "idle" });
  assert.equal(ctx.musicPlaying, false);
  assert.equal(ctx.audioPeak, 0);
  assert.equal(ctx.sceneCategory, "other");
  assert.equal(ctx.aiStatus, "idle");
  assert.equal(ctx.stale, true);
});

test.after(() => {
  for (const d of [tmpData, tmpMusic, tmpOutside]) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) {}
  }
});
