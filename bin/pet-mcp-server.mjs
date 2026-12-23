#!/usr/bin/env node
/**
 * Starlight Gemini Pet v5.0 — Zero-dependency Antigravity MCP App Server (SEP-1865)
 * Key features:
 * 1. Global workspace-independent persistence at ~/.gemini/config/starlight-gemini-pet-data/pet_state.json
 *    with atomic writes and anti-regression merge protection (never loses level across workspaces!)
 * 2. Multiple placement modes (all selectable & combinable simultaneously):
 *    - 窗口右下角 (anchor="corner_br"):    Native transparent overlay locked to Antigravity's bottom-right corner
 *    - 输入框上方 (anchor="composer_top"): Native transparent overlay perched directly above the chat input box
 *    - 对话内嵌 (open_pet_inline) & 侧边栏 (open_pet): Full interactive card with centered stage
 * 3. Full economy (Star Coins), Market Shop, 8 Outfits (synced live to floating pet!), 8 Foods, Jobs & Toys.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  PROVIDER_PRESETS,
  readApiConfig,
  saveApiConfig,
  buildClientConfig,
  manageChatSessions,
  chatWithPet,
  testApiConnection,
  fetchProviderModels,
  getTelemetry,
  resetApiUsage
} from "./llm-chat.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const APP_URI = "ui://gemini-pet/app.html";

// Always use ONE global user-level save directory so switching workspaces NEVER resets progress!
const GLOBAL_DATA_DIR = path.join(os.homedir(), ".gemini", "config", "starlight-gemini-pet-data");
const STATE_FILE = path.join(GLOBAL_DATA_DIR, "pet_state.json");
const APP_HTML_PATH = process.env.GEMINI_PET_APP_HTML || path.join(PLUGIN_ROOT, "app", "pet-mcp-app.html");

function defaultFloating() {
  return {
    enabled: true,
    anchor: "corner_br",      // "corner_br" (窗口右下角) | "composer_top" (输入框上方) | "free" (自由拖拽)
    size: 175,
    alpha: 1.0,
    followAntigravity: true,
    brOffsetX: 8,
    brOffsetY: 8,
    composerOffsetX: 96,
    composerOffsetY: 124,
    freeX: null,
    freeY: null
  };
}

function defaultState() {
  return {
    schemaVersion: 3,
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
      coffee: 0
    },
    lastDailyClaim: "",
    displayMode: "full",
    layout: {
      scale: 100,
      posX: 50,
      posY: 0,
      corner: "center",
      opacity: 100
    },
    floating: defaultFloating(),
    fieldTimestamps: {
      spriteStyle: 0,
      outfit: 0,
      floating: 0
    },
    stats: {
      pats: 0,
      pokes: 0,
      feeds: 0,
      maxCombo: 0,
      focusMins: 0,
      jobsDone: 0,
      coinsEarned: 120
    },
    updatedAt: Date.now()
  };
}

function ensureDataDir() {
  try { fs.mkdirSync(GLOBAL_DATA_DIR, { recursive: true }); } catch (_) {}
}

function normalizeState(raw) {
  const def = defaultState();
  if (!raw || typeof raw !== "object") return def;
  const lay = { ...def.layout, ...(raw.layout || {}) };
  // Auto-fix v3.0 misplaced stage default (posX=84 squeezed sprite to corner of card)
  if (lay.posX === 84) {
    lay.posX = 50;
    lay.posY = 0;
    lay.corner = "center";
  }
  return {
    ...def,
    ...raw,
    displayMode: "full",
    schemaVersion: 3,
    spriteStyle: raw.spriteStyle === "pixel" ? "pixel" : "original",
    unlockedOutfits: Array.from(new Set(["classic", ...(Array.isArray(raw.unlockedOutfits) ? raw.unlockedOutfits : (Array.isArray(raw.triedOutfits) ? raw.triedOutfits : []))])),
    unlockedToys: Array.from(new Set(["yarn", "wand", ...(Array.isArray(raw.unlockedToys) ? raw.unlockedToys : [])])),
    inventory: { ...def.inventory, ...(raw.inventory || {}) },
    layout: lay,
    floating: { ...def.floating, ...(raw.floating || {}) },
    fieldTimestamps: {
      spriteStyle: Number(raw.fieldTimestamps?.spriteStyle || 0),
      outfit: Number(raw.fieldTimestamps?.outfit || 0),
      floating: Number(raw.fieldTimestamps?.floating || 0)
    },
    stats: { ...def.stats, ...(raw.stats || {}) }
  };
}

function readState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      return normalizeState(parsed);
    }
  } catch (_) {}
  return defaultState();
}

function totalProgressScore(s) {
  const st = s.stats || {};
  return (s.level || 1) * 1000 + (s.xp || 0) + (st.pats || 0) + (st.pokes || 0) + (st.feeds || 0) + (st.jobsDone || 0);
}

function writeState(incoming, forceReset = false, allowDisableFloating = false) {
  ensureDataDir();
  const prev = readState();
  const isPassive = Boolean(incoming && incoming._passive);
  const cleanedIncoming = incoming && typeof incoming === "object" ? { ...incoming } : incoming;
  if (cleanedIncoming && typeof cleanedIncoming === "object") delete cleanedIncoming._passive;
  const next = normalizeState(cleanedIncoming);
  const now = Date.now();

  // Anti-regression guard: never let an unhydrated fresh default (Lv.1, 0 interactions) overwrite real progress!
  if (!forceReset) {
    const prevScore = totalProgressScore(prev);
    const nextScore = totalProgressScore(next);
    const looksLikeFreshDefault = next.level === 1 && (next.stats.pats + next.stats.pokes + next.stats.feeds + next.stats.jobsDone) === 0;
    if (prevScore > 1050 && looksLikeFreshDefault && nextScore < prevScore) {
      return prev;
    }

    // Per-field timestamp merge: passive background ticks or stale tabs NEVER revert spriteStyle, outfit, or floating drag position!
    const prevTs = prev.fieldTimestamps || { spriteStyle: 0, outfit: 0, floating: 0 };
    const incTs = next.fieldTimestamps || { spriteStyle: 0, outfit: 0, floating: 0 };

    if (isPassive || incTs.spriteStyle < prevTs.spriteStyle) {
      next.spriteStyle = prev.spriteStyle;
      next.fieldTimestamps.spriteStyle = prevTs.spriteStyle;
    } else if (next.spriteStyle !== prev.spriteStyle) {
      next.fieldTimestamps.spriteStyle = Math.max(now, incTs.spriteStyle);
    } else {
      next.fieldTimestamps.spriteStyle = Math.max(prevTs.spriteStyle, incTs.spriteStyle);
    }

    if (isPassive || incTs.outfit < prevTs.outfit) {
      next.outfit = prev.outfit;
      next.fieldTimestamps.outfit = prevTs.outfit;
    } else if (next.outfit !== prev.outfit) {
      next.fieldTimestamps.outfit = Math.max(now, incTs.outfit);
    } else {
      next.fieldTimestamps.outfit = Math.max(prevTs.outfit, incTs.outfit);
    }

    if (isPassive || (!allowDisableFloating && incTs.floating < prevTs.floating)) {
      next.floating = { ...prev.floating };
      next.fieldTimestamps.floating = prevTs.floating;
    } else {
      next.fieldTimestamps.floating = Math.max(prevTs.floating, incTs.floating, allowDisableFloating ? now : 0);
    }

    // CRITICAL anti-disappearance guard: switching conversations can mount/flush an older inline card
    // with stale floating.enabled=false. Never allow routine saveState() to kill an active floating pet!
    if (!allowDisableFloating && prev.floating?.enabled === true && next.floating?.enabled === false) {
      next.floating.enabled = true;
    }
    // Always preserve monotonic unlocks & max stats
    next.unlockedOutfits = Array.from(new Set([...prev.unlockedOutfits, ...next.unlockedOutfits]));
    next.unlockedToys = Array.from(new Set([...prev.unlockedToys, ...next.unlockedToys]));
    if (next.level < prev.level) {
      next.level = prev.level;
      next.xp = Math.max(next.xp, prev.xp);
    }
    next.stats.pats = Math.max(prev.stats.pats, next.stats.pats);
    next.stats.pokes = Math.max(prev.stats.pokes, next.stats.pokes);
    next.stats.feeds = Math.max(prev.stats.feeds, next.stats.feeds);
    next.stats.maxCombo = Math.max(prev.stats.maxCombo, next.stats.maxCombo);
    next.stats.focusMins = Math.max(prev.stats.focusMins, next.stats.focusMins);
    next.stats.jobsDone = Math.max(prev.stats.jobsDone, next.stats.jobsDone);
    next.stats.coinsEarned = Math.max(prev.stats.coinsEarned, next.stats.coinsEarned);
  }

  next.updatedAt = now;
  const tmpFile = `${STATE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmpFile, STATE_FILE);
  return next;
}

function controlFloatingDesktopPet(opts = {}) {
  const cur = readState();
  const nextFl = { ...cur.floating };
  if (typeof opts.enabled === "boolean") nextFl.enabled = opts.enabled;
  else nextFl.enabled = true;
  if (opts.anchor && ["corner_br", "composer_top", "free"].includes(opts.anchor)) nextFl.anchor = opts.anchor;
  if (typeof opts.size === "number") nextFl.size = opts.size;
  if (typeof opts.alpha === "number") nextFl.alpha = opts.alpha;
  if (typeof opts.followAntigravity === "boolean") nextFl.followAntigravity = opts.followAntigravity;
  if (typeof opts.brOffsetX === "number") nextFl.brOffsetX = opts.brOffsetX;
  if (typeof opts.brOffsetY === "number") nextFl.brOffsetY = opts.brOffsetY;
  if (typeof opts.composerOffsetX === "number") nextFl.composerOffsetX = opts.composerOffsetX;
  if (typeof opts.composerOffsetY === "number") nextFl.composerOffsetY = opts.composerOffsetY;

  const saved = writeState({
    ...cur,
    floating: nextFl,
    fieldTimestamps: { ...(cur.fieldTimestamps || {}), floating: Date.now() }
  }, false, true);

  if (nextFl.enabled === false) {
    return { ok: true, enabled: false, anchor: nextFl.anchor, state: saved, message: "已隐藏透明悬浮挂件（对话内嵌与侧边栏面板仍随时可用）。" };
  }

  const scriptPath = path.join(PLUGIN_ROOT, "bin", "floating-pet.pyw");
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, message: `Missing floating pet script at ${scriptPath}` };
  }
  try {
    const cmd = process.platform === "win32" ? "pythonw" : "python3";
    const child = spawn(cmd, [scriptPath, `--anchor=${nextFl.anchor}`], {
      detached: true,
      stdio: "ignore",
      windowsHide: false
    });
    child.unref();
    const labelMap = {
      corner_br: "窗口右下角",
      composer_top: "聊天输入框正上方",
      free: "自由桌面位置"
    };
    return {
      ok: true,
      enabled: true,
      anchor: nextFl.anchor,
      state: saved,
      message: `已启动/切换透明悬浮挂件到【${labelMap[nextFl.anchor] || nextFl.anchor}】！`
    };
  } catch (err) {
    return { ok: false, message: String(err?.message || err) };
  }
}

const TOOLS = [
  {
    name: "open_pet_inline",
    title: "Gemini 娘小宠物（默认：直接内嵌到对话/工作区）",
    description: "DEFAULT tool whenever the user asks to open, show, or embed Starlight Gemini-chan Pet in any chat/workspace. Embeds the full interactive 2-column pet card directly INLINE inside the current conversation (shares global persistent save across all workspaces & windows).",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["full", "corner"], description: "Optional initial display mode." }
      },
      additionalProperties: false
    },
    _meta: {
      ui: { resourceUri: APP_URI }
    }
  },
  {
    name: "open_pet",
    title: "Gemini 娘小宠物（侧边栏 / 全局面板入口）",
    description: "Sidebar / Aux-pane entrypoint for Starlight Gemini-chan Pet. Use this ONLY when the user explicitly asks to open the pet in the side pane / sidebar; for normal chat requests always prefer open_pet_inline so it embeds directly in the conversation.",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["full", "corner"], description: "Optional initial layout mode." }
      },
      additionalProperties: false
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "Gemini 娘小宠物", hideFloatingComposer: true },
          { type: "global", title: "Gemini 娘小宠物" }
        ]
      }
    }
  },
  {
    name: "open_pet_corner",
    title: "Gemini 娘小宠物（窗口右下角 / 输入框上方）",
    description: "Move/launch the transparent Antigravity-tracked floating Gemini-chan pet to either Antigravity's bottom-right corner (corner_br) or directly above the chat input box (composer_top).",
    inputSchema: {
      type: "object",
      properties: {
        anchor: { type: "string", enum: ["corner_br", "composer_top", "free"], description: "Target Antigravity anchor: corner_br (窗口右下角), composer_top (输入框上方), or free." }
      },
      additionalProperties: false
    },
    _meta: {
      ui: { resourceUri: APP_URI }
    }
  },
  {
    name: "launch_floating_pet",
    title: "控制透明悬浮挂件（窗口右下角 / 输入框上方 / 隐藏）",
    description: "Launch, reposition, resize, or hide the native Windows transparent Antigravity-tracked floating pet (supports corner_br=窗口右下角, composer_top=输入框正上方, free=自由位置, or enabled=false to hide).",
    inputSchema: {
      type: "object",
      properties: {
        enabled: { type: "boolean", description: "true to show/launch, false to hide floating overlay." },
        anchor: { type: "string", enum: ["corner_br", "composer_top", "free"], description: "Anchor position: corner_br (窗口右下角), composer_top (输入框上方), free (自由拖拽)." },
        size: { type: "number", description: "Sprite size in pixels (100 ~ 300)." },
        alpha: { type: "number", description: "Opacity from 0.45 to 1.0." },
        followAntigravity: { type: "boolean", description: "Only stay topmost when Antigravity is active." },
        brOffsetX: { type: "number" },
        brOffsetY: { type: "number" },
        composerOffsetX: { type: "number" },
        composerOffsetY: { type: "number" }
      },
      additionalProperties: false
    },
    _meta: { ui: { visibility: ["model", "app"] } }
  },
  {
    name: "get_pet_summary",
    title: "Get Gemini Pet Summary",
    description: "Read Gemini-chan's global persistent state (level, Star Coins, outfit, unlocked items, inventory, floating anchor, and stats).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "load_pet_state",
    title: "Load Pet State",
    description: "Internal app-only tool to load global persistent pet state.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "save_pet_state",
    title: "Save Pet State",
    description: "Internal app-only tool to persist global pet state safely.",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "object" },
        forceReset: { type: "boolean" }
      },
      required: ["state"]
    },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "load_chat_bundle",
    title: "Load Chat Config & History",
    description: "Internal app-only tool to load saved API configuration, provider presets, and multi-session chat context.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "save_chat_config",
    title: "Save Chat API Config",
    description: "Internal app-only tool to save user LLM API configuration (DeepSeek, Gemini, OpenAI-compatible, persona, context turns).",
    inputSchema: {
      type: "object",
      properties: {
        config: { type: "object" }
      },
      required: ["config"]
    },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "chat_with_pet",
    title: "Chat With Gemini Pet via Configured API",
    description: "Internal app-only tool to send a message with full sliding context to the user-configured LLM API (DeepSeek, Gemini, OpenAI-compatible).",
    inputSchema: {
      type: "object",
      properties: {
        message: { type: "string" }
      },
      required: ["message"]
    },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "test_api_connection",
    title: "Test Configured API Connection",
    description: "Internal app-only tool to verify API key, Base URL, and model connectivity.",
    inputSchema: {
      type: "object",
      properties: {
        config: { type: "object" }
      }
    },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "fetch_provider_models",
    title: "Fetch All Models From Provider API",
    description: "Internal app-only tool to dynamically fetch ALL available models from the active LLM API (/v1/models, Gemini /v1beta/models, or Ollama /api/tags).",
    inputSchema: {
      type: "object",
      properties: {
        config: { type: "object" }
      }
    },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "get_telemetry",
    title: "Get Antigravity Quota & API Token/Cost Telemetry",
    description: "Internal app-only tool to read Antigravity remaining quota/credits plus current session and cumulative API token usage & cost.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "reset_api_usage",
    title: "Reset Cumulative API Token & Cost Ledger",
    description: "Internal app-only tool to reset the cumulative API token & cost ledger.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } }
  },
  {
    name: "manage_chat_sessions",
    title: "Manage Pet Chat Sessions & Context",
    description: "Internal app-only tool to create, switch, clear, or delete multi-turn chat sessions.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "new", "switch", "clear", "delete", "pop_last"] },
        sessionId: { type: "string" },
        title: { type: "string" }
      },
      required: ["action"]
    },
    _meta: { ui: { visibility: ["app"] } }
  }
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handleRequest(req) {
  const { id, method, params } = req;
  try {
    if (method === "initialize") {
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false }
          },
          serverInfo: { name: "starlight-gemini-pet", version: "5.0.0" }
        }
      });
    }

    if (method === "notifications/initialized" || method === "notifications/cancelled") return;
    if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
    if (method === "tools/list") return send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });

    if (method === "resources/list") {
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          resources: [{
            uri: APP_URI,
            name: "Starlight Gemini Pet v5.0 UI",
            description: "Interactive Chibi Gemini-chan AI Pet with Multi-Env API Chat, Live Model Fetcher, Antigravity Quota & Token Cost Cockpit, 3-Placement Switcher, Shop, 8 Outfits & 8 Foods",
            mimeType: "text/html;profile=mcp-app",
            _meta: {
              ui: { prefersBorder: false },
              "com.google.antigravity/ui": { scrollable: false }
            }
          }]
        }
      });
    }

    if (method === "resources/read") {
      if (params?.uri !== APP_URI) {
        return send({ jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown resource: ${params?.uri}` } });
      }
      const html = fs.readFileSync(APP_HTML_PATH, "utf8");
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          contents: [{
            uri: APP_URI,
            mimeType: "text/html;profile=mcp-app",
            text: html,
            _meta: {
              ui: { prefersBorder: false },
              "com.google.antigravity/ui": { scrollable: false }
            }
          }]
        }
      });
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const args = params?.arguments || {};

      if (toolName === "open_pet" || toolName === "open_pet_inline") {
        const st = readState();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{
              type: "text",
              text: `Opened Starlight Gemini Pet (${toolName}, Lv.${st.level}, ${st.coins} 星币, outfit=${st.outfit}, global save: ${STATE_FILE}).`
            }],
            structuredContent: {
              ...st,
              _launchMode: "full",
              _savePath: STATE_FILE
            }
          }
        });
      }

      if (toolName === "open_pet_corner") {
        const targetAnchor = args.anchor || "corner_br";
        const flRes = controlFloatingDesktopPet({ enabled: true, anchor: targetAnchor });
        const st = readState();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{
              type: "text",
              text: `${flRes.message}（Lv.${st.level}, ${st.coins} 星币, 存档: ${STATE_FILE}）`
            }],
            structuredContent: {
              ...st,
              _launchMode: "full",
              _savePath: STATE_FILE
            }
          }
        });
      }

      if (toolName === "launch_floating_pet") {
        const res = controlFloatingDesktopPet(args);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.message }],
            structuredContent: res
          }
        });
      }

      if (toolName === "get_pet_summary") {
        const st = readState();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify({ ...st, _savePath: STATE_FILE }, null, 2) }],
            structuredContent: st
          }
        });
      }

      if (toolName === "load_pet_state") {
        const st = readState();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Loaded global pet state." }],
            structuredContent: st
          }
        });
      }

      if (toolName === "save_pet_state") {
        const st = writeState(args.state, !!args.forceReset);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Saved global pet state." }],
            structuredContent: st
          }
        });
      }

      if (toolName === "load_chat_bundle") {
        const rawConfig = readApiConfig();
        const { config, envApis } = buildClientConfig(rawConfig);
        const sessionState = manageChatSessions({ action: "list" });
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Loaded chat bundle." }],
            structuredContent: { config, envApis, presets: PROVIDER_PRESETS, sessionState }
          }
        });
      }

      if (toolName === "save_chat_config") {
        const saved = saveApiConfig(args.config || {});
        const { config, envApis } = buildClientConfig(saved);
        const sessionState = manageChatSessions({ action: "list" });
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Saved API config." }],
            structuredContent: { ok: true, config, envApis, sessionState }
          }
        });
      }

      if (toolName === "chat_with_pet") {
        const petState = readState();
        const res = await chatWithPet({ message: args.message, petState });
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? "Chat reply ready." : (res.error || "Chat error.") }],
            structuredContent: res
          }
        });
      }

      if (toolName === "test_api_connection") {
        const res = await testApiConnection(args.config || null);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? "API connection OK." : (res.error || "API connection failed.") }],
            structuredContent: res
          }
        });
      }

      if (toolName === "fetch_provider_models") {
        const res = await fetchProviderModels(args.config || null);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? `Fetched ${res.total} models.` : (res.error || "Fetch models failed.") }],
            structuredContent: res
          }
        });
      }

      if (toolName === "get_telemetry") {
        const snap = await getTelemetry();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Telemetry loaded." }],
            structuredContent: snap
          }
        });
      }

      if (toolName === "reset_api_usage") {
        resetApiUsage();
        const snap = await getTelemetry();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "API usage reset." }],
            structuredContent: snap
          }
        });
      }

      if (toolName === "manage_chat_sessions") {
        const sessionState = manageChatSessions({
          action: args.action,
          sessionId: args.sessionId,
          title: args.title
        });
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Updated chat sessions." }],
            structuredContent: sessionState
          }
        });
      }

      return send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } });
    }

    if (id !== undefined) {
      return send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({ jsonrpc: "2.0", id, error: { code: -32603, message: String(err?.message || err) } });
    }
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let reqQueue = Promise.resolve();
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed);
    reqQueue = reqQueue.then(() => handleRequest(req)).catch(() => {});
  } catch (_) {}
});
