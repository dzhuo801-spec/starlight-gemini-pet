/**
 * Starlight Gemini Pet v6.0.0 — Shared Global State, Schema v4 Migration & Gameplay Catalogs
 * Zero third-party dependencies. Imported by both Antigravity MCP Server and DeepSeek Harness host.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const SCHEMA_VERSION = 4;
export const MAX_LEVEL = 30;

export const GLOBAL_DATA_DIR =
  process.env.GEMINI_PET_DATA_DIR ||
  path.join(os.homedir(), ".gemini", "config", "starlight-gemini-pet-data");
export const STATE_FILE = path.join(GLOBAL_DATA_DIR, "pet_state.json");

export const POSES = [
  "idle",
  "pat",
  "poke",
  "eat",
  "cheer",
  "sleep",
  "music",
  "music_sing",
  "music_glow",
  "music_chill",
  "code",
  "shy",
  "curious",
  "yawn",
  "sulk",
];

export const MUSIC_DANCE_ROUTINES = [
  { id: "head_nod", name: "🎧 踩点轻点头", pose: "music", tier: "groove", fx: ["♪", "♫"] },
  { id: "sway_groove", name: "🎶 微醺左右摇摆", pose: "music_chill", tier: "calm", fx: ["♫", "✨"] },
  { id: "side_step", name: "💃 节拍左右滑步", pose: "music", tier: "groove", fx: ["♪", "✦", "★"] },
  { id: "hop_bounce", name: "⚡ 蹦迪欢快双连跳", pose: "music_glow", tier: "hype", fx: ["★", "♪", "✨"] },
  { id: "glow_cheer", name: "🪄 双色荧光棒打 Call", pose: "music_glow", tier: "hype", fx: ["✦", "♡", "♫"] },
  { id: "idol_spin", name: "🌟 偶像星光转圈", pose: "music_sing", tier: "hype", fx: ["✨", "⭐", "♪"] },
  { id: "chorus_sing", name: "🎤 副歌陶醉开麦", pose: "music_sing", tier: "groove", fx: ["♪", "♫", "♡"] },
  { id: "chill_float", name: "☁️ 治愈漂浮轻晃", pose: "music_chill", tier: "calm", fx: ["♬", "✨", "✧"] },
];

export function pickNextMusicDance(currentId = "", energy = 0.3, isAmbient = false) {
  const calmIds = new Set(["chill_float", "sway_groove", "head_nod", "chorus_sing"]);
  const hypeIds = new Set(["glow_cheer", "hop_bounce", "idol_spin", "chorus_sing", "side_step"]);
  let pool = MUSIC_DANCE_ROUTINES;
  if (isAmbient || Number(energy) < 0.16) {
    pool = MUSIC_DANCE_ROUTINES.filter((r) => calmIds.has(r.id));
  } else if (Number(energy) >= 0.45) {
    pool = MUSIC_DANCE_ROUTINES.filter((r) => hypeIds.has(r.id));
  }
  const filtered = pool.filter((r) => r.id !== currentId);
  const src = filtered.length > 0 ? filtered : MUSIC_DANCE_ROUTINES.filter((r) => r.id !== currentId);
  return src[Math.floor(Math.random() * src.length)] || MUSIC_DANCE_ROUTINES[0];
}

export const OUTFIT_IDS = [
  "classic",
  "berry",
  "crown",
  "witch",
  "halo",
  "headphones",
  "goggles",
  "foxmask",
  "maid_ribbon",
  "beret",
  "flower_crown",
  "angel_wings",
];

export const LEVEL_TITLES = [
  "初遇星光",       // Lv.1
  "柔绒小伴",       // Lv.2
  "甜梦绒球",       // Lv.3
  "星芒密友",       // Lv.4
  "异瞳心语",       // Lv.5
  "月下狐影",       // Lv.6
  "银河搭档",       // Lv.7
  "星尘恋歌",       // Lv.8
  "永恒星约",       // Lv.9
  "星海同频",       // Lv.10
  "双子守望",       // Lv.11
  "星海永恒守望",   // Lv.12 (fixes v5.2 Lv.12 undefined!)
  "流光音律师",     // Lv.13
  "极光漫游者",     // Lv.14
  "微光织梦狐",     // Lv.15
  "夜空旋律使",     // Lv.16
  "星轨领航员",     // Lv.17
  "琉璃幻境伴",     // Lv.18
  "紫金星语者",     // Lv.19
  "星穹协奏大师",   // Lv.20
  "银河流星骑手",   // Lv.21
  "云端八音狐仙",   // Lv.22
  "苍穹辉光誓约",   // Lv.23
  "晨曦星芒旅人",   // Lv.24
  "永夜温柔星火",   // Lv.25
  "异瞳银河诗人",   // Lv.26
  "星尘永恒舞者",   // Lv.27
  "无垠星海挚友",   // Lv.28
  "双星交响圣约",   // Lv.29
  "星穹双子唯一契约", // Lv.30
];

export const KEEPSAKE_CATALOG = [
  { id: "star_jar", name: "异瞳星尘瓶", rarity: "R", icon: "🫙", desc: "装满紫粉与琥珀微光的小玻璃瓶，摇一摇会亮起来。" },
  { id: "fox_bell", name: "小狐狸风铃", rarity: "R", icon: "🎐", desc: "挂在窗边，风吹过会发出清脆的星芒叮咚声。" },
  { id: "yarn_charm", name: "毛线球挂饰", rarity: "R", icon: "🧶", desc: "Gemini 娘扑了一下午终于缠好的迷你毛线球。" },
  { id: "candy_tin", name: "星芒糖铁盒", rarity: "R", icon: "🍬", desc: "藏着她偷偷留给主人的最后三颗草莓星芒糖。" },
  { id: "night_mug", name: "深夜热可可杯", rarity: "R", icon: "☕", desc: "陪你通宵写代码时，永远保持 52℃ 的暖手杯。" },
  { id: "sticky_note", name: "鼓励小便利贴", rarity: "R", icon: "📝", desc: "歪歪扭扭写着“今天也超棒哦 ♡”的紫丁香便签。" },
  { id: "pick_star", name: "星光吉他拨片", rarity: "R", icon: "🎸", desc: "听歌踩点时她用来打节拍的小拨片。" },
  { id: "plush_comb", name: "蓬松尾毛梳", rarity: "R", icon: "🪮", desc: "把大狐狸尾巴梳得软绵绵如云朵的秘密武器。" },
  { id: "mini_vinyl", name: "迷你星光黑胶", rarity: "SR", icon: "💿", desc: "刻录着你们一起听过的每一首放松旋律。" },
  { id: "detective_glass", name: "星芒放大镜", rarity: "SR", icon: "🔍", desc: "据说用它看屏幕，隐藏最深的 Bug 也会现形。" },
  { id: "sakura_bookmark", name: "樱雪书签", rarity: "SR", icon: "🌸", desc: "夹在笔记里，翻开就能闻到淡淡花香。" },
  { id: "aurora_prism", name: "极光棱镜", rarity: "SR", icon: "💎", desc: "折射出左眼玫红、右眼琥珀的奇幻光晕。" },
  { id: "music_box", name: "云端八音盒", rarity: "SR", icon: "🎶", desc: "上紧发条便会响起轻柔助眠的星夜摇篮曲。" },
  { id: "twin_watch", name: "双子星怀表", rarity: "SSR", icon: "🕰️", desc: "无论切换哪个工作区，指针永远为你停在重逢时刻。" },
  { id: "starlight_crown", name: "星穹冠冕微缩", rarity: "SSR", icon: "👑", desc: "星海王国赠予最高契约者的闪耀徽记。" },
  { id: "eternal_feather", name: "永恒星羽", rarity: "SSR", icon: "🪽", desc: "散发温润星辉的稀有羽翼，象征永不分离的陪伴。" },
];

export const ACHIEVEMENT_CATALOG = [
  { id: "first_pat", name: "初次摸头", icon: "🖐️", reward: 30, desc: "摸头互动达到 1 次", check: (s) => (s.stats?.pats || 0) >= 1 },
  { id: "pat_50", name: "摸头狂魔", icon: "🦊", reward: 80, desc: "累计摸头 50 次", check: (s) => (s.stats?.pats || 0) >= 50 },
  { id: "feed_10", name: "五星投喂官", icon: "🍓", reward: 60, desc: "累计投喂 10 次", check: (s) => (s.stats?.feeds || 0) >= 10 },
  { id: "feed_50", name: "星光美食家", icon: "🍰", reward: 120, desc: "累计投喂 50 次", check: (s) => (s.stats?.feeds || 0) >= 50 },
  { id: "job_5", name: "勤劳小能手", icon: "💼", reward: 70, desc: "完成 5 次打工", check: (s) => (s.stats?.jobsDone || 0) >= 5 },
  { id: "job_25", name: "星币大亨", icon: "🪙", reward: 150, desc: "累计赚取 2000 星币", check: (s) => (s.stats?.coinsEarned || 0) >= 2000 },
  { id: "combo_10", name: "游乐达人", icon: "🎯", reward: 60, desc: "互动连击达到 10", check: (s) => (s.stats?.maxCombo || 0) >= 10 },
  { id: "focus_30", name: "专注搭档", icon: "🍅", reward: 80, desc: "累计陪写专注 30 分钟", check: (s) => (s.stats?.focusMins || 0) >= 30 },
  { id: "outfit_6", name: "时尚收藏家", icon: "🎀", reward: 90, desc: "解锁 6 套换装", check: (s) => (s.unlockedOutfits?.length || 0) >= 6 },
  { id: "outfit_12", name: "星芒满衣橱", icon: "👑", reward: 200, desc: "集齐全部 12 套换装", check: (s) => (s.unlockedOutfits?.length || 0) >= 12 },
  { id: "music_1", name: "星夜共听", icon: "🎵", reward: 50, desc: "和 Gemini 娘一起听歌或播放音乐", check: (s) => (s.stats?.songsListened || 0) >= 1 },
  { id: "music_20", name: "灵魂乐迷", icon: "🎧", reward: 120, desc: "累计共听 20 首曲目", check: (s) => (s.stats?.songsListened || 0) >= 20 },
  { id: "rhythm_10", name: "节拍小天才", icon: "🎹", reward: 90, desc: "星光节拍拍得分达到 10", check: (s) => (s.stats?.rhythmBest || 0) >= 10 },
  { id: "memory_3", name: "星图记忆王", icon: "✨", reward: 90, desc: "记忆星图通关 3 次", check: (s) => (s.stats?.memoryWins || 0) >= 3 },
  { id: "gacha_5", name: "扭蛋收藏家", icon: "🎰", reward: 80, desc: "收集 5 件不同的星光纪念物", check: (s) => (s.collection?.keepsakes?.length || 0) >= 5 },
  { id: "gacha_16", name: "全图鉴制霸", icon: "📖", reward: 260, desc: "集齐全部 16 件星光纪念物", check: (s) => (s.collection?.keepsakes?.length || 0) >= 16 },
  { id: "lv_10", name: "星海契约", icon: "🌟", reward: 100, desc: "亲密等级达到 Lv.10", check: (s) => (s.level || 1) >= 10 },
  { id: "lv_20", name: "星穹协奏", icon: "💫", reward: 220, desc: "亲密等级达到 Lv.20", check: (s) => (s.level || 1) >= 20 },
];

export const DAILY_CHECKIN_REWARDS = [30, 40, 50, 65, 80, 100, 120];

export function getLevelTitle(level) {
  const idx = Math.min(LEVEL_TITLES.length - 1, Math.max(0, Math.floor(Number(level) || 1) - 1));
  return LEVEL_TITLES[idx];
}

export function xpNeeded(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  return 80 + (lv - 1) * 35;
}

export function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getDefaultMusicDirs() {
  const dir = path.join(os.homedir(), "Music");
  try {
    if (fs.existsSync(dir)) return [dir];
  } catch (_) {}
  return [];
}

export function defaultFloating() {
  return {
    enabled: true,
    anchor: "corner_br",
    size: 175,
    alpha: 1.0,
    followAntigravity: true,
    brOffsetX: 8,
    brOffsetY: 8,
    composerOffsetX: 96,
    composerOffsetY: 124,
    freeX: null,
    freeY: null,
  };
}

export function defaultPreferences() {
  return {
    sceneAwareness: true,
    musicSync: true,
    beatSensitivity: "normal", // "soft" | "normal" | "party"
    autoIdleActions: true,
  };
}

export function defaultMusicState() {
  return {
    folders: getDefaultMusicDirs(),
    volume: 0.7,
    playMode: "list", // "list" | "loop" | "shuffle"
    favorites: [],
    ambientPreset: "off", // "off" | "starlight_box" | "soft_rain" | "lofi_warm"
  };
}

export function defaultCollectionState() {
  return {
    keepsakes: [],
    gachaPulls: 0,
    lastFreeGacha: "",
    claimedAchievements: [],
    checkInStreak: 0,
    lastCheckInDate: "",
  };
}

export function defaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    hunger: 82,
    mood: 86,
    energy: 92,
    sulking: false,
    lastInteractAt: Date.now(),
    level: 1,
    xp: 10,
    coins: 120,
    muted: false,
    pomoMins: 25,
    spriteStyle: "original",
    outfit: "classic",
    unlockedOutfits: ["classic"],
    unlockedToys: ["yarn", "wand"],
    inventory: {
      candy: 2,
      fish: 1,
      daifuku: 0,
      boba: 0,
      cake: 0,
      sushi: 0,
      sundae: 0,
      coffee: 0,
    },
    lastDailyClaim: "",
    displayMode: "full",
    layout: {
      scale: 100,
      posX: 50,
      posY: 0,
      corner: "center",
      opacity: 100,
    },
    floating: defaultFloating(),
    preferences: defaultPreferences(),
    music: defaultMusicState(),
    collection: defaultCollectionState(),
    fieldTimestamps: {
      spriteStyle: 0,
      outfit: 0,
      floating: 0,
      preferences: 0,
      music: 0,
    },
    stats: {
      pats: 0,
      pokes: 0,
      feeds: 0,
      maxCombo: 0,
      focusMins: 0,
      jobsDone: 0,
      coinsEarned: 120,
      songsListened: 0,
      rhythmBest: 0,
      memoryWins: 0,
      gachaTotal: 0,
      actionsPlayed: 0,
    },
    updatedAt: Date.now(),
  };
}

export function ensureDataDir() {
  try {
    fs.mkdirSync(GLOBAL_DATA_DIR, { recursive: true });
  } catch (_) {}
}

export function normalizeState(raw) {
  const def = defaultState();
  if (!raw || typeof raw !== "object") return def;
  const lay = { ...def.layout, ...(raw.layout || {}) };
  if (lay.posX === 84) {
    lay.posX = 50;
    lay.posY = 0;
    lay.corner = "center";
  }

  const rawPrefs = raw.preferences && typeof raw.preferences === "object" ? raw.preferences : {};
  const beatSens = ["soft", "normal", "party"].includes(rawPrefs.beatSensitivity)
    ? rawPrefs.beatSensitivity
    : "normal";
  const preferences = {
    sceneAwareness: rawPrefs.sceneAwareness !== false,
    musicSync: rawPrefs.musicSync !== false,
    beatSensitivity: beatSens,
    autoIdleActions: rawPrefs.autoIdleActions !== false,
  };

  const rawMusic = raw.music && typeof raw.music === "object" ? raw.music : {};
  const folders = Array.isArray(rawMusic.folders)
    ? Array.from(new Set(rawMusic.folders.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim())))
    : def.music.folders;
  const playMode = ["list", "loop", "shuffle"].includes(rawMusic.playMode) ? rawMusic.playMode : "list";
  const ambientPreset = ["off", "starlight_box", "soft_rain", "lofi_warm"].includes(rawMusic.ambientPreset)
    ? rawMusic.ambientPreset
    : "off";
  const music = {
    folders,
    volume: Math.max(0, Math.min(1, Number.isFinite(Number(rawMusic.volume)) ? Number(rawMusic.volume) : 0.7)),
    playMode,
    favorites: Array.isArray(rawMusic.favorites) ? Array.from(new Set(rawMusic.favorites.map(String))) : [],
    ambientPreset,
  };

  const rawCol = raw.collection && typeof raw.collection === "object" ? raw.collection : {};
  const collection = {
    keepsakes: Array.isArray(rawCol.keepsakes) ? Array.from(new Set(rawCol.keepsakes.map(String))) : [],
    gachaPulls: Math.max(0, Number(rawCol.gachaPulls || 0)),
    lastFreeGacha: String(rawCol.lastFreeGacha || ""),
    claimedAchievements: Array.isArray(rawCol.claimedAchievements)
      ? Array.from(new Set(rawCol.claimedAchievements.map(String)))
      : [],
    checkInStreak: Math.max(0, Number(rawCol.checkInStreak || 0)),
    lastCheckInDate: String(rawCol.lastCheckInDate || raw.lastDailyClaim || ""),
  };

  const unlockedOutfits = Array.from(
    new Set([
      "classic",
      ...(Array.isArray(raw.unlockedOutfits)
        ? raw.unlockedOutfits
        : Array.isArray(raw.triedOutfits)
          ? raw.triedOutfits
          : []),
    ])
  );
  const outfit = OUTFIT_IDS.includes(raw.outfit) ? raw.outfit : "classic";

  return {
    ...def,
    ...raw,
    displayMode: "full",
    schemaVersion: SCHEMA_VERSION,
    level: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.level || 1)))),
    xp: Math.max(0, Number(raw.xp || 0)),
    coins: Math.max(0, Math.floor(Number(raw.coins ?? def.coins))),
    spriteStyle: raw.spriteStyle === "pixel" ? "pixel" : "original",
    outfit,
    unlockedOutfits,
    unlockedToys: Array.from(new Set(["yarn", "wand", ...(Array.isArray(raw.unlockedToys) ? raw.unlockedToys : [])])),
    inventory: { ...def.inventory, ...(raw.inventory || {}) },
    layout: lay,
    floating: { ...def.floating, ...(raw.floating || {}) },
    preferences,
    music,
    collection,
    fieldTimestamps: {
      spriteStyle: Number(raw.fieldTimestamps?.spriteStyle || 0),
      outfit: Number(raw.fieldTimestamps?.outfit || 0),
      floating: Number(raw.fieldTimestamps?.floating || 0),
      preferences: Number(raw.fieldTimestamps?.preferences || 0),
      music: Number(raw.fieldTimestamps?.music || 0),
    },
    stats: { ...def.stats, ...(raw.stats || {}) },
  };
}

export function readState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      return normalizeState(parsed);
    }
  } catch (_) {}
  return defaultState();
}

export function totalProgressScore(s) {
  const st = s.stats || {};
  return (
    (s.level || 1) * 1000 +
    (s.xp || 0) +
    (st.pats || 0) +
    (st.pokes || 0) +
    (st.feeds || 0) +
    (st.jobsDone || 0) +
    (st.gachaTotal || 0)
  );
}

function mergeTimestampedField(prev, next, key, isPassive, now, forceTakeNext = false) {
  const prevTs = Number(prev.fieldTimestamps?.[key] || 0);
  const incTs = Number(next.fieldTimestamps?.[key] || 0);
  if (!forceTakeNext && (isPassive || incTs < prevTs)) {
    next[key] = typeof prev[key] === "object" && prev[key] !== null ? structuredClone(prev[key]) : prev[key];
    next.fieldTimestamps[key] = prevTs;
  } else if (JSON.stringify(next[key]) !== JSON.stringify(prev[key])) {
    next.fieldTimestamps[key] = Math.max(now, incTs);
  } else {
    next.fieldTimestamps[key] = Math.max(prevTs, incTs);
  }
}

export function writeState(incoming, forceReset = false, allowDisableFloating = false) {
  ensureDataDir();
  const prev = readState();
  const isPassive = Boolean(incoming && incoming._passive);
  const cleanedIncoming = incoming && typeof incoming === "object" ? { ...incoming } : incoming;
  if (cleanedIncoming && typeof cleanedIncoming === "object") delete cleanedIncoming._passive;
  const next = normalizeState(cleanedIncoming);
  const now = Date.now();

  if (!forceReset) {
    const prevScore = totalProgressScore(prev);
    const nextScore = totalProgressScore(next);
    const looksLikeFreshDefault =
      next.level === 1 &&
      next.stats.pats + next.stats.pokes + next.stats.feeds + next.stats.jobsDone === 0;
    if (prevScore > 1050 && looksLikeFreshDefault && nextScore < prevScore) {
      return prev;
    }

    mergeTimestampedField(prev, next, "spriteStyle", isPassive, now);
    mergeTimestampedField(prev, next, "outfit", isPassive, now);
    mergeTimestampedField(prev, next, "floating", isPassive, now, allowDisableFloating);
    mergeTimestampedField(prev, next, "preferences", isPassive, now);
    mergeTimestampedField(prev, next, "music", isPassive, now);

    if (!allowDisableFloating && prev.floating?.enabled === true && next.floating?.enabled === false) {
      next.floating.enabled = true;
    }

    next.unlockedOutfits = Array.from(new Set([...prev.unlockedOutfits, ...next.unlockedOutfits]));
    next.unlockedToys = Array.from(new Set([...prev.unlockedToys, ...next.unlockedToys]));
    next.collection.keepsakes = Array.from(
      new Set([...(prev.collection?.keepsakes || []), ...(next.collection?.keepsakes || [])])
    );
    next.collection.claimedAchievements = Array.from(
      new Set([
        ...(prev.collection?.claimedAchievements || []),
        ...(next.collection?.claimedAchievements || []),
      ])
    );
    next.collection.gachaPulls = Math.max(prev.collection?.gachaPulls || 0, next.collection?.gachaPulls || 0);

    if (next.level < prev.level) {
      next.level = prev.level;
      next.xp = Math.max(next.xp, prev.xp);
    }

    for (const k of [
      "pats",
      "pokes",
      "feeds",
      "maxCombo",
      "focusMins",
      "jobsDone",
      "coinsEarned",
      "songsListened",
      "rhythmBest",
      "memoryWins",
      "gachaTotal",
      "actionsPlayed",
    ]) {
      next.stats[k] = Math.max(Number(prev.stats?.[k] || 0), Number(next.stats?.[k] || 0));
    }
  }

  next.updatedAt = now;
  const tmpFile = `${STATE_FILE}.${process.pid}.${now}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmpFile, STATE_FILE);
  return next;
}

export function applyXpGain(st, amount) {
  let lv = st.level || 1;
  let xp = (st.xp || 0) + Math.max(0, Math.floor(amount || 0));
  let leveled = false;
  while (lv < MAX_LEVEL && xp >= xpNeeded(lv)) {
    xp -= xpNeeded(lv);
    lv += 1;
    st.coins = (st.coins || 0) + 50;
    st.stats.coinsEarned = (st.stats.coinsEarned || 0) + 50;
    leveled = true;
  }
  st.level = lv;
  st.xp = xp;
  return leveled;
}

export function pullGacha(inputState = null) {
  const cur = inputState ? normalizeState(inputState) : readState();
  const today = getTodayStr();
  const freeUsed = cur.collection.lastFreeGacha !== today;
  const cost = freeUsed ? 0 : 60;
  if (!freeUsed && cur.coins < cost) {
    return { ok: false, error: `星币不足（需要 ${cost}🪙，当前 ${cur.coins}🪙）`, state: cur };
  }
  cur.coins -= cost;
  if (freeUsed) cur.collection.lastFreeGacha = today;

  // Weighted rarity roll: R 65%, SR 27%, SSR 8%
  const r = Math.random();
  const tier = r < 0.08 ? "SSR" : r < 0.35 ? "SR" : "R";
  const pool = KEEPSAKE_CATALOG.filter((k) => k.rarity === tier);
  const item = pool[Math.floor(Math.random() * pool.length)] || KEEPSAKE_CATALOG[0];

  const duplicate = cur.collection.keepsakes.includes(item.id);
  let refundCoins = 0;
  let xpGain = 20;
  if (duplicate) {
    refundCoins = 35;
    xpGain = 15;
    cur.coins += refundCoins;
    cur.stats.coinsEarned = (cur.stats.coinsEarned || 0) + refundCoins;
  } else {
    cur.collection.keepsakes = [...cur.collection.keepsakes, item.id];
  }
  cur.collection.gachaPulls = (cur.collection.gachaPulls || 0) + 1;
  cur.stats.gachaTotal = (cur.stats.gachaTotal || 0) + 1;
  applyXpGain(cur, xpGain);
  const saved = writeState(cur, false);
  return { ok: true, item, duplicate, refundCoins, xpGain, freeUsed, state: saved };
}

export function claimDailyCheckIn(inputState = null) {
  const cur = inputState ? normalizeState(inputState) : readState();
  const today = getTodayStr();
  if (cur.collection.lastCheckInDate === today || cur.lastDailyClaim === today) {
    return { ok: false, error: "今天已经签到过啦，明天再来找我领星币哦 ♡", state: cur };
  }
  // Check if yesterday to maintain streak
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  const prevDate = cur.collection.lastCheckInDate || cur.lastDailyClaim || "";
  const nextStreak = prevDate === yesterday ? ((cur.collection.checkInStreak || 0) % 7) + 1 : 1;
  const rewardCoins = DAILY_CHECKIN_REWARDS[Math.min(DAILY_CHECKIN_REWARDS.length - 1, nextStreak - 1)];
  const xpGain = 20 + nextStreak * 5;

  cur.collection.checkInStreak = nextStreak;
  cur.collection.lastCheckInDate = today;
  cur.lastDailyClaim = today;
  cur.coins = (cur.coins || 0) + rewardCoins;
  cur.stats.coinsEarned = (cur.stats.coinsEarned || 0) + rewardCoins;
  applyXpGain(cur, xpGain);
  const saved = writeState(cur, false);
  return { ok: true, streak: nextStreak, rewardCoins, xpGain, state: saved };
}

export function claimAchievement(id, inputState = null) {
  const cur = inputState ? normalizeState(inputState) : readState();
  const ach = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
  if (!ach) return { ok: false, error: "未找到该成就", state: cur };
  if (cur.collection.claimedAchievements.includes(id)) {
    return { ok: false, error: "该成就奖励已经领取过了", state: cur };
  }
  if (!ach.check(cur)) {
    return { ok: false, error: "尚未达成该成就条件", state: cur };
  }
  cur.collection.claimedAchievements = [...cur.collection.claimedAchievements, id];
  cur.coins = (cur.coins || 0) + ach.reward;
  cur.stats.coinsEarned = (cur.stats.coinsEarned || 0) + ach.reward;
  applyXpGain(cur, 25);
  const saved = writeState(cur, false);
  return { ok: true, achievement: { id: ach.id, name: ach.name, icon: ach.icon, reward: ach.reward }, rewardCoins: ach.reward, state: saved };
}
