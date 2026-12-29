import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-mcp-data-"));
const tmpMusic = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-mcp-music-"));
fs.writeFileSync(path.join(tmpMusic, "relax_star.mp3"), Buffer.from("ID3mock-mp3-data"));

const v52Save = {
  schemaVersion: 3,
  hunger: 80,
  mood: 90,
  energy: 85,
  level: 12,
  xp: 55,
  coins: 1465,
  outfit: "foxmask",
  spriteStyle: "original",
  unlockedOutfits: ["classic", "berry", "crown", "witch", "halo", "headphones", "goggles", "foxmask"],
  music: { folders: [tmpMusic] },
  stats: { pats: 40, pokes: 5, feeds: 20, maxCombo: 12, focusMins: 30, jobsDone: 10, coinsEarned: 2500 },
};
fs.writeFileSync(path.join(tmpData, "pet_state.json"), JSON.stringify(v52Save, null, 2), "utf8");
fs.writeFileSync(
  path.join(tmpData, "floating_pet_runtime.json"),
  JSON.stringify({ pid: 999999, version: "5.2.0", startedAt: Date.now() - 10000 }),
  "utf8"
);

function startServer() {
  const srv = spawn(process.execPath, [path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/bin/pet-mcp-server.mjs")], {
    env: { ...process.env, GEMINI_PET_DATA_DIR: tmpData, GEMINI_PET_NO_AUTOLAUNCH: "1" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let buf = "";
  const pending = new Map();
  srv.stdout.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    }
  });
  let seq = 1;
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`RPC timeout for ${method}`));
      }, 6000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  return { srv, call };
}

test("MCP server v6 exposes all v5 + v6 tools, migrates Lv.12 save, and handles music/gacha/checkin", async () => {
  const { srv, call } = startServer();
  try {
    const init = await call("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.ok(init.result?.serverInfo?.version?.startsWith("6."));

    const list = await call("tools/list");
    const names = new Set((list.result?.tools || []).map((t) => t.name));
    for (const req of [
      "open_pet", "open_pet_inline", "open_pet_corner", "launch_floating_pet", "get_pet_summary",
      "load_pet_state", "save_pet_state",
      "pet_get_live_context", "pet_music_list", "pet_music_folders", "pet_music_play", "pet_music_control",
      "pet_gacha_pull", "pet_claim_checkin", "pet_claim_achievement",
    ]) {
      assert.ok(names.has(req), `Missing MCP tool: ${req}`);
    }

    const loaded = await call("tools/call", { name: "load_pet_state", arguments: {} });
    const st = loaded.result?.structuredContent;
    assert.equal(st.schemaVersion, 4);
    assert.equal(st.level, 12);
    assert.equal(st.coins, 1465);
    assert.equal(st.unlockedOutfits.length, 8);

    const summary = await call("tools/call", { name: "get_pet_summary", arguments: {} });
    const sumText = summary.result?.content?.[0]?.text || "";
    assert.ok(!sumText.includes("undefined"), `Summary contained undefined: ${sumText}`);
    assert.ok(summary.result?.structuredContent?.levelTitle);

    const live = await call("tools/call", { name: "pet_get_live_context", arguments: { ensureSensor: false } });
    assert.equal(typeof live.result?.structuredContent?.musicPlaying, "boolean");
    assert.ok(live.result?.structuredContent?.sceneCategory);

    const mlist = await call("tools/call", { name: "pet_music_list", arguments: { folders: [tmpMusic] } });
    assert.equal(mlist.result?.structuredContent?.tracks?.length, 1);

    const gacha = await call("tools/call", { name: "pet_gacha_pull", arguments: {} });
    assert.equal(gacha.result?.structuredContent?.ok, true);
    assert.equal(gacha.result?.structuredContent?.freeUsed, true);

    const checkin = await call("tools/call", { name: "pet_claim_checkin", arguments: {} });
    assert.equal(checkin.result?.structuredContent?.ok, true);
    assert.equal(checkin.result?.structuredContent?.streak, 1);
  } finally {
    srv.kill();
    try { fs.rmSync(tmpData, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(tmpMusic, { recursive: true, force: true }); } catch (_) {}
  }
});

test("Plugin ships SessionStart auto-restore hook and MCP server auto-restores last floating state safely", async () => {
  const pluginRoot = path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin");
  const hooksPath = path.join(pluginRoot, "hooks.json");
  assert.ok(fs.existsSync(hooksPath), "hooks.json must exist at plugin root for SessionStart auto-restore");
  const hooksJson = JSON.parse(fs.readFileSync(hooksPath, "utf8"));
  const entries = Object.values(hooksJson);
  assert.ok(
    entries.some((h) => Array.isArray(h?.SessionStart) && h.SessionStart.length > 0),
    "hooks.json must define a SessionStart hook"
  );

  const restoreScript = path.join(pluginRoot, "bin", "auto-restore-pet.mjs");
  assert.ok(fs.existsSync(restoreScript), "bin/auto-restore-pet.mjs must exist");

  // Run auto-restore-pet.mjs with floating.enabled=false -> must output {} cleanly and exit 0
  const td = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-restore-test-"));
  try {
    fs.writeFileSync(
      path.join(td, "pet_state.json"),
      JSON.stringify({ schemaVersion: 4, floating: { enabled: false, anchor: "corner_br" } }),
      "utf8"
    );
    const out = await new Promise((resolve, reject) => {
      const p = spawn(process.execPath, [restoreScript], {
        env: { ...process.env, GEMINI_PET_DATA_DIR: td, GEMINI_PET_NO_AUTOLAUNCH: "1" },
        stdio: ["pipe", "pipe", "pipe"],
      });
      let stdout = "";
      p.stdout.on("data", (d) => (stdout += d.toString("utf8")));
      p.on("exit", (code) => resolve({ code, stdout: stdout.trim() }));
      p.on("error", reject);
      p.stdin.end("{}");
    });
    assert.equal(out.code, 0);
    assert.deepEqual(JSON.parse(out.stdout || "{}"), {});
  } finally {
    try { fs.rmSync(td, { recursive: true, force: true }); } catch (_) {}
  }

  // MCP server must call ensureFloatingPetRestored on initialize
  const srvSrc = fs.readFileSync(path.join(pluginRoot, "bin", "pet-mcp-server.mjs"), "utf8");
  assert.ok(srvSrc.includes("ensureFloatingPetRestored"), "pet-mcp-server.mjs must auto-restore floating pet on startup");
});
