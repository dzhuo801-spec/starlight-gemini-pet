import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-state-test-"));
process.env.GEMINI_PET_DATA_DIR = tmpDir;

const mod = await import("../bin/pet-state.mjs");

test("migrates v5.2 Lv.12 save to schemaVersion 4 with zero loss and valid Lv.12 title", () => {
  const v52Save = {
    schemaVersion: 3,
    hunger: 74,
    mood: 95,
    energy: 88,
    sulking: false,
    lastInteractAt: 1798010000000,
    level: 12,
    xp: 210,
    coins: 1465,
    muted: false,
    pomoMins: 25,
    spriteStyle: "pixel",
    outfit: "foxmask",
    unlockedOutfits: ["classic", "berry", "crown", "witch", "halo", "headphones", "goggles", "foxmask"],
    unlockedToys: ["yarn", "wand", "bubbles"],
    inventory: { candy: 5, fish: 3, daifuku: 2, boba: 1, cake: 0, sushi: 1, sundae: 0, coffee: 4 },
    lastDailyClaim: "2026-12-23",
    displayMode: "full",
    layout: { scale: 110, posX: 50, posY: 0, corner: "center", opacity: 100 },
    floating: { enabled: true, anchor: "corner_br", size: 175, alpha: 1.0, followAntigravity: true },
    fieldTimestamps: { spriteStyle: 1798010000000, outfit: 1798010000000, floating: 1798010000000 },
    stats: { pats: 88, pokes: 12, feeds: 34, maxCombo: 21, focusMins: 75, jobsDone: 18, coinsEarned: 3200 },
    updatedAt: 1798010000000,
  };
  fs.writeFileSync(mod.STATE_FILE, JSON.stringify(v52Save, null, 2), "utf8");

  const st = mod.readState();
  assert.equal(st.schemaVersion, 4);
  assert.equal(st.level, 12);
  assert.equal(st.xp, 210);
  assert.equal(st.coins, 1465);
  assert.equal(st.spriteStyle, "pixel");
  assert.equal(st.outfit, "foxmask");
  assert.equal(st.unlockedOutfits.length, 8);
  assert.equal(st.inventory.coffee, 4);
  assert.equal(st.stats.pats, 88);
  assert.equal(mod.LEVEL_TITLES.length, 30);
  assert.equal(mod.POSES.length, 15);
  assert.equal(mod.OUTFIT_IDS.length, 12);
  assert.equal(mod.KEEPSAKE_CATALOG.length, 16);
  assert.equal(mod.ACHIEVEMENT_CATALOG.length, 18);

  const t12 = mod.getLevelTitle(12);
  assert.ok(t12 && !t12.includes("undefined"), `Lv.12 title invalid: ${t12}`);
  assert.equal(mod.getLevelTitle(30), mod.LEVEL_TITLES[29]);
  assert.equal(mod.getLevelTitle(999), mod.LEVEL_TITLES[29]);
  assert.equal(mod.getLevelTitle(0), mod.LEVEL_TITLES[0]);

  assert.equal(st.preferences.sceneAwareness, true);
  assert.equal(st.preferences.musicSync, true);
  assert.equal(st.preferences.beatSensitivity, "normal");
  assert.equal(st.preferences.autoIdleActions, true);
  assert.ok(Array.isArray(st.music.folders));
  assert.ok(Array.isArray(st.collection.keepsakes));
  assert.ok(Array.isArray(st.collection.claimedAchievements));
});

test("blocks passive stale-tab saves from reverting outfit, spriteStyle, preferences, music, or floating.enabled", () => {
  const cur = mod.readState();
  const now = Date.now() + 5000;
  const updated = mod.writeState({
    ...cur,
    outfit: "beret",
    spriteStyle: "original",
    unlockedOutfits: [...cur.unlockedOutfits, "beret"],
    preferences: { ...cur.preferences, sceneAwareness: false, beatSensitivity: "party" },
    music: { ...cur.music, volume: 0.45, playMode: "shuffle" },
    collection: { ...cur.collection, keepsakes: ["star_jar"] },
    fieldTimestamps: {
      spriteStyle: now,
      outfit: now,
      floating: now,
      preferences: now,
      music: now,
    },
  });
  assert.equal(updated.outfit, "beret");
  assert.equal(updated.preferences.sceneAwareness, false);
  assert.equal(updated.music.volume, 0.45);

  const afterPassive = mod.writeState({
    ...updated,
    _passive: true,
    outfit: "classic",
    spriteStyle: "pixel",
    floating: { ...updated.floating, enabled: false },
    preferences: { ...updated.preferences, sceneAwareness: true, beatSensitivity: "soft" },
    music: { ...updated.music, volume: 0.99 },
    unlockedOutfits: ["classic"],
    collection: { ...updated.collection, keepsakes: [] },
    level: 1,
    stats: { pats: 0, pokes: 0, feeds: 0, maxCombo: 0, focusMins: 0, jobsDone: 0, coinsEarned: 0 },
  });
  assert.equal(afterPassive.outfit, "beret");
  assert.equal(afterPassive.spriteStyle, "original");
  assert.equal(afterPassive.floating.enabled, true);
  assert.equal(afterPassive.preferences.sceneAwareness, false);
  assert.equal(afterPassive.preferences.beatSensitivity, "party");
  assert.equal(afterPassive.music.volume, 0.45);
  assert.ok(afterPassive.unlockedOutfits.includes("beret"));
  assert.ok(afterPassive.collection.keepsakes.includes("star_jar"));
  assert.equal(afterPassive.level, 12);
});

test("gacha first daily pull is free, paid pull costs 60 coins, duplicate refunds 35 coins + 15 xp", () => {
  const before = mod.readState();
  const r1 = mod.pullGacha();
  assert.equal(r1.ok, true);
  assert.equal(r1.freeUsed, true);
  assert.ok(r1.item && r1.item.id);
  assert.equal(r1.state.coins, before.coins + (r1.duplicate ? 35 : 0));

  // Force all keepsakes unlocked so next paid pull MUST be a duplicate
  const allIds = mod.KEEPSAKE_CATALOG.map((k) => k.id);
  const preDup = mod.writeState({
    ...r1.state,
    coins: 200,
    collection: { ...r1.state.collection, keepsakes: allIds },
  });
  const r2 = mod.pullGacha();
  assert.equal(r2.ok, true);
  assert.equal(r2.freeUsed, false);
  assert.equal(r2.duplicate, true);
  assert.equal(r2.refundCoins, 35);
  assert.equal(r2.xpGain, 15);
  assert.equal(r2.state.coins, preDup.coins - 60 + 35);
});

test("7-day daily check-in increments streak once per calendar day and rejects duplicate same-day claim", () => {
  const r1 = mod.claimDailyCheckIn();
  assert.equal(r1.ok, true);
  assert.equal(r1.streak, 1);
  assert.ok(r1.rewardCoins >= 30);

  const r2 = mod.claimDailyCheckIn();
  assert.equal(r2.ok, false);
  assert.ok(r2.error);
});

test("achievement claim grants reward once and rejects double-claim", () => {
  // User already has pats=88 & level=12 so 'first_pat' (or 'lv10') is unlocked
  const unlockedAch = mod.ACHIEVEMENT_CATALOG.find((a) => a.check(mod.readState()));
  assert.ok(unlockedAch, "Expected at least one unlocked achievement");
  const coinsBefore = mod.readState().coins;

  const c1 = mod.claimAchievement(unlockedAch.id);
  assert.equal(c1.ok, true);
  assert.equal(c1.rewardCoins, unlockedAch.reward);
  assert.equal(c1.state.coins, coinsBefore + unlockedAch.reward);

  const c2 = mod.claimAchievement(unlockedAch.id);
  assert.equal(c2.ok, false);
});

test("music choreography exposes 4 music poses and 8 energy-aware dance routines without immediate repeats", () => {
  for (const p of ["music", "music_sing", "music_glow", "music_chill"]) {
    assert.ok(mod.POSES.includes(p), `Missing music pose: ${p}`);
  }
  assert.ok(Array.isArray(mod.MUSIC_DANCE_ROUTINES), "MUSIC_DANCE_ROUTINES missing");
  assert.equal(mod.MUSIC_DANCE_ROUTINES.length, 8);
  for (const r of mod.MUSIC_DANCE_ROUTINES) {
    assert.ok(r.id && r.name && r.pose && r.tier);
    assert.ok(mod.POSES.includes(r.pose), `Routine ${r.id} references unknown pose ${r.pose}`);
  }

  // Never immediately repeats current routine
  for (let i = 0; i < 20; i++) {
    const next = mod.pickNextMusicDance("head_nod", 0.3, false);
    assert.notEqual(next.id, "head_nod");
  }
  // Ambient / calm energy chooses calm/groove routines
  const calmSet = new Set(["chill_float", "sway_groove", "head_nod", "chorus_sing"]);
  for (let i = 0; i < 20; i++) {
    const r = mod.pickNextMusicDance("sway_groove", 0.08, true);
    assert.ok(calmSet.has(r.id), `Unexpected ambient routine: ${r.id}`);
  }
  // High-energy beat selects hype/energetic routines
  const hypeSet = new Set(["glow_cheer", "hop_bounce", "idol_spin", "chorus_sing", "side_step"]);
  for (let i = 0; i < 20; i++) {
    const r = mod.pickNextMusicDance("glow_cheer", 0.75, false);
    assert.ok(hypeSet.has(r.id), `Unexpected hype routine: ${r.id}`);
  }
});

test.after(() => {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
});
