#!/usr/bin/env node
/**
 * Starlight Gemini Pet v6.0.0 — Zero-Dependency Antigravity MCP App Server (SEP-1865)
 * Key upgrades in v6.0:
 * - Shared schema v4 global persistence (bin/pet-state.mjs) with 100% lossless v5.x -> v6.0 migration & Lv.30 titles
 * - Shared local PC music library + Windows SMTC + CoreAudio live beat & local scene context (bin/music-service.mjs)
 * - Automatic seamless hot-replace of older (< 6.0.0) floating-pet.pyw processes on upgrade
 * - Gacha keepsakes (16), Achievements (18), 7-day check-in streak, and full dual-platform parity with DSH
 */
import fs from "node:fs";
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
  resetApiUsage,
} from "./llm-chat.mjs";
import {
  GLOBAL_DATA_DIR,
  STATE_FILE,
  getLevelTitle,
  readState,
  writeState,
  pullGacha,
  claimDailyCheckIn,
  claimAchievement,
} from "./pet-state.mjs";
import {
  scanMusicLibrary,
  resolveTrackPath,
  buildValidatedQueue,
  updateMusicFolders,
  readLiveContext,
  sendSystemMediaControl,
  sendJukeboxCommand,
  replaceOldFloatingPetIfNeeded,
} from "./music-service.mjs";
import { ensureFloatingPetRestored } from "./auto-restore-pet.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const APP_URI = "ui://gemini-pet/app.html";
const APP_HTML_PATH = process.env.GEMINI_PET_APP_HTML || path.join(PLUGIN_ROOT, "app", "pet-mcp-app.html");
const TARGET_VERSION = "6.0.0";

const mcpAiState = { status: "idle", updatedAt: 0 };

function setAiStatus(status) {
  mcpAiState.status = status;
  mcpAiState.updatedAt = Date.now();
}

function getEffectiveAiStatus() {
  if (mcpAiState.status !== "idle" && Date.now() - mcpAiState.updatedAt > 12000) {
    mcpAiState.status = "idle";
  }
  return mcpAiState.status;
}

function controlFloatingDesktopPet(opts = {}) {
  const cur = readState();
  const nextFl = { ...cur.floating };
  if (typeof opts.enabled === "boolean") nextFl.enabled = opts.enabled;
  else nextFl.enabled = true;
  if (opts.anchor && ["corner_br", "composer_top", "free"].includes(opts.anchor)) {
    nextFl.anchor = opts.anchor;
    if (opts.anchor === "corner_br" && (opts.resetOffsets || typeof nextFl.brOffsetY !== "number" || nextFl.brOffsetY > 220 || nextFl.brOffsetY < -20 || typeof nextFl.brOffsetX !== "number" || nextFl.brOffsetX > 220 || nextFl.brOffsetX < -40)) {
      nextFl.brOffsetX = 12;
      nextFl.brOffsetY = 10;
    }
    if (opts.anchor === "composer_top" && (opts.resetOffsets || typeof nextFl.composerOffsetX !== "number" || Math.abs(nextFl.composerOffsetX) > 280 || typeof nextFl.composerOffsetY !== "number" || nextFl.composerOffsetY < 60 || nextFl.composerOffsetY > 260)) {
      nextFl.composerOffsetX = 60;
      nextFl.composerOffsetY = 128;
    }
  }
  if (typeof opts.size === "number") nextFl.size = opts.size;
  if (typeof opts.alpha === "number") nextFl.alpha = opts.alpha;
  if (typeof opts.followAntigravity === "boolean") nextFl.followAntigravity = opts.followAntigravity;
  if (typeof opts.brOffsetX === "number") nextFl.brOffsetX = opts.brOffsetX;
  if (typeof opts.brOffsetY === "number") nextFl.brOffsetY = opts.brOffsetY;
  if (typeof opts.composerOffsetX === "number") nextFl.composerOffsetX = opts.composerOffsetX;
  if (typeof opts.composerOffsetY === "number") nextFl.composerOffsetY = opts.composerOffsetY;

  const saved = writeState(
    {
      ...cur,
      floating: nextFl,
      fieldTimestamps: { ...(cur.fieldTimestamps || {}), floating: Date.now() },
    },
    false,
    true
  );

  if (nextFl.enabled === false) {
    return {
      ok: true,
      enabled: false,
      anchor: nextFl.anchor,
      state: saved,
      message: "已隐藏透明悬浮挂件（对话内嵌与侧边栏面板仍随时可用）。",
    };
  }

  const scriptPath = path.join(PLUGIN_ROOT, "bin", "floating-pet.pyw");
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, message: `Missing floating pet script at ${scriptPath}` };
  }

  replaceOldFloatingPetIfNeeded(TARGET_VERSION);

  try {
    const cmd = process.platform === "win32" ? "pythonw" : "python3";
    const child = spawn(cmd, [scriptPath, `--anchor=${nextFl.anchor}`], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
      env: { ...process.env, GEMINI_PET_DATA_DIR: GLOBAL_DATA_DIR },
    });
    child.unref();
    const labelMap = {
      corner_br: "窗口右下角",
      composer_top: "聊天输入框正上方",
      free: "自由桌面位置",
    };
    return {
      ok: true,
      enabled: true,
      anchor: nextFl.anchor,
      state: saved,
      message: `已启动/切换透明悬浮挂件到【${labelMap[nextFl.anchor] || nextFl.anchor}】！`,
    };
  } catch (err) {
    return { ok: false, message: String(err?.message || err) };
  }
}

const TOOLS = [
  {
    name: "open_pet_inline",
    title: "Gemini 娘小宠物（默认：直接内嵌到对话/工作区）",
    description:
      "DEFAULT tool whenever the user asks to open, show, or embed Starlight Gemini-chan Pet in any chat/workspace. Embeds the full interactive 2-column pet card directly INLINE inside the current conversation (shares global persistent save across all workspaces & windows).",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["full", "corner"], description: "Optional initial display mode." },
      },
      additionalProperties: false,
    },
    _meta: { ui: { resourceUri: APP_URI } },
  },
  {
    name: "open_pet",
    title: "Gemini 娘小宠物（侧边栏 / 全局面板入口）",
    description:
      "Sidebar / Aux-pane entrypoint for Starlight Gemini-chan Pet. Use this ONLY when the user explicitly asks to open the pet in the side pane / sidebar; for normal chat requests always prefer open_pet_inline so it embeds directly in the conversation.",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["full", "corner"], description: "Optional initial layout mode." },
      },
      additionalProperties: false,
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "Gemini 娘小宠物", hideFloatingComposer: true },
          { type: "global", title: "Gemini 娘小宠物" },
        ],
      },
    },
  },
  {
    name: "open_pet_corner",
    title: "Gemini 娘小宠物（窗口右下角 / 输入框上方）",
    description:
      "Move/launch the transparent Antigravity-tracked floating Gemini-chan pet to either Antigravity's bottom-right corner (corner_br) or directly above the chat input box (composer_top).",
    inputSchema: {
      type: "object",
      properties: {
        anchor: {
          type: "string",
          enum: ["corner_br", "composer_top", "free"],
          description: "Target Antigravity anchor: corner_br (窗口右下角), composer_top (输入框上方), or free.",
        },
      },
      additionalProperties: false,
    },
    _meta: { ui: { resourceUri: APP_URI } },
  },
  {
    name: "launch_floating_pet",
    title: "控制透明悬浮挂件（窗口右下角 / 输入框上方 / 隐藏）",
    description:
      "Launch, reposition, resize, or hide the native Windows transparent Antigravity-tracked floating pet (supports corner_br=窗口右下角, composer_top=输入框正上方, free=自由位置, or enabled=false to hide).",
    inputSchema: {
      type: "object",
      properties: {
        enabled: { type: "boolean", description: "true to show/launch, false to hide floating overlay." },
        anchor: { type: "string", enum: ["corner_br", "composer_top", "free"] },
        size: { type: "number" },
        alpha: { type: "number" },
        followAntigravity: { type: "boolean" },
        brOffsetX: { type: "number" },
        brOffsetY: { type: "number" },
        composerOffsetX: { type: "number" },
        composerOffsetY: { type: "number" },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ["model", "app"] } },
  },
  {
    name: "get_pet_summary",
    title: "Get Gemini Pet Summary",
    description:
      "Read Gemini-chan's global persistent state (level, title, Star Coins, outfit, unlocked items, inventory, floating anchor, collection, and stats).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "load_pet_state",
    title: "Load Pet State",
    description: "Internal app-only tool to load global persistent pet state.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "save_pet_state",
    title: "Save Pet State",
    description: "Internal app-only tool to persist global pet state safely.",
    inputSchema: {
      type: "object",
      properties: { state: { type: "object" }, forceReset: { type: "boolean" } },
      required: ["state"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "load_chat_bundle",
    title: "Load Chat Config & History",
    description: "Internal app-only tool to load saved API configuration, provider presets, and multi-session chat context.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "save_chat_config",
    title: "Save Chat API Config",
    description: "Internal app-only tool to save user LLM API configuration.",
    inputSchema: { type: "object", properties: { config: { type: "object" } }, required: ["config"] },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "chat_with_pet",
    title: "Chat With Gemini Pet via Configured API",
    description: "Internal app-only tool to send a message with full sliding context to the configured LLM API.",
    inputSchema: { type: "object", properties: { message: { type: "string" } }, required: ["message"] },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "test_api_connection",
    title: "Test Configured API Connection",
    description: "Internal app-only tool to verify API connectivity.",
    inputSchema: { type: "object", properties: { config: { type: "object" } } },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "fetch_provider_models",
    title: "Fetch All Models From Provider API",
    description: "Internal app-only tool to fetch all available models from the active LLM API.",
    inputSchema: { type: "object", properties: { config: { type: "object" } } },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "get_telemetry",
    title: "Get Antigravity Quota & API Token/Cost Telemetry",
    description: "Internal app-only tool to read Antigravity remaining quota plus API token usage & cost.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "reset_api_usage",
    title: "Reset Cumulative API Token & Cost Ledger",
    description: "Internal app-only tool to reset the cumulative API token & cost ledger.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "manage_chat_sessions",
    title: "Manage Pet Chat Sessions & Context",
    description: "Internal app-only tool to manage multi-turn chat sessions.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "new", "switch", "clear", "delete", "pop_last"] },
        sessionId: { type: "string" },
        title: { type: "string" },
      },
      required: ["action"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  // ---- v6.0 Additive Tools ----
  {
    name: "pet_get_live_context",
    title: "Get Live Music, Beat & Local Scene Context",
    description: "Internal app-only tool to read live CoreAudio beat pulse, SMTC track info, coarse local scene category, AFK seconds, and jukebox state.",
    inputSchema: {
      type: "object",
      properties: { ensureSensor: { type: "boolean" } },
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "pet_music_list",
    title: "Scan Local PC Music Folders",
    description: "Internal app-only tool to list local audio tracks from configured PC music folders.",
    inputSchema: {
      type: "object",
      properties: { folders: { type: "array", items: { type: "string" } } },
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "pet_music_folders",
    title: "Manage Local Music Folders",
    description: "Internal app-only tool to add, remove, or reset local PC music folders.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["add", "remove", "reset"] },
        folderPath: { type: "string" },
      },
      required: ["action"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "pet_music_play",
    title: "Play Local PC Music Track on Windows Native Player",
    description: "Internal app-only tool to control native Windows playback for scanned local PC music tracks (play/toggle/pause/resume/stop/next/prev/volume).",
    inputSchema: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["play", "toggle", "pause", "resume", "stop", "next", "prev", "volume"] },
        trackId: { type: "string" },
        volume: { type: "number" },
        playMode: { type: "string", enum: ["list", "loop", "shuffle"] },
      },
      required: ["op"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "pet_music_control",
    title: "Control PC System Media Playback (SMTC Media Keys)",
    description: "Internal app-only tool to send Windows media keys (prev / playpause / next) to external music players like NetEase Cloud Music, QQ Music, or Spotify.",
    inputSchema: {
      type: "object",
      properties: { action: { type: "string", enum: ["prev", "playpause", "next", "stop"] } },
      required: ["action"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "pet_gacha_pull",
    title: "Pull Starlight Gacha Keepsake",
    description: "Internal app-only tool to pull a Starlight keepsake from the Gacha machine (1 free daily pull, then 60 Star Coins).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "pet_claim_checkin",
    title: "Claim 7-Day Daily Check-In Streak",
    description: "Internal app-only tool to claim today's daily check-in Star Coins & XP.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "pet_claim_achievement",
    title: "Claim Unlocked Achievement Reward",
    description: "Internal app-only tool to claim Star Coins for an unlocked achievement badge.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handleRequest(req) {
  const { id, method, params } = req;
  try {
    if (method === "initialize") {
      // Automatically restore Gemini-chan in her exact last state whenever Antigravity opens!
      try {
        ensureFloatingPetRestored({ targetVersion: TARGET_VERSION });
      } catch (_) {}
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: { name: "starlight-gemini-pet", version: TARGET_VERSION },
        },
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
          resources: [
            {
              uri: APP_URI,
              name: "Starlight Gemini Pet v6.0 UI",
              description:
                "Interactive Chibi Gemini-chan AI Pet v6.0 with 12 Dual-Style Poses, 12 Outfits, PC Music Beat Sync & Local Jukebox, Local Scene Awareness, Lv.30 Progression, Mini-Games, Gacha Album & Multi-Env LLM Chat",
              mimeType: "text/html;profile=mcp-app",
              _meta: {
                ui: { prefersBorder: false },
                "com.google.antigravity/ui": { scrollable: false },
              },
            },
          ],
        },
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
          contents: [
            {
              uri: APP_URI,
              mimeType: "text/html;profile=mcp-app",
              text: html,
              _meta: {
                ui: { prefersBorder: false },
                "com.google.antigravity/ui": { scrollable: false },
              },
            },
          ],
        },
      });
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const args = params?.arguments || {};

      if (toolName === "open_pet" || toolName === "open_pet_inline") {
        // Restore or hot-swap floating pet automatically if user had it enabled
        const st = readState();
        if (st.floating?.enabled !== false) {
          ensureFloatingPetRestored({ targetVersion: TARGET_VERSION });
        }
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: `Opened Starlight Gemini Pet v6.0 (${toolName}, Lv.${st.level} ${getLevelTitle(st.level)}, ${st.coins} 星币, outfit=${st.outfit}, global save: ${STATE_FILE}).`,
              },
            ],
            structuredContent: {
              ...st,
              levelTitle: getLevelTitle(st.level),
              _launchMode: "full",
              _savePath: STATE_FILE,
            },
          },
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
            content: [
              {
                type: "text",
                text: `${flRes.message}（Lv.${st.level} ${getLevelTitle(st.level)}, ${st.coins} 星币, 存档: ${STATE_FILE}）`,
              },
            ],
            structuredContent: {
              ...st,
              levelTitle: getLevelTitle(st.level),
              _launchMode: "full",
              _savePath: STATE_FILE,
            },
          },
        });
      }

      if (toolName === "launch_floating_pet") {
        const res = controlFloatingDesktopPet(args);
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: res.message }], structuredContent: res },
        });
      }

      if (toolName === "get_pet_summary") {
        const st = readState();
        const levelTitle = getLevelTitle(st.level);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({ ...st, levelTitle, _savePath: STATE_FILE }, null, 2),
              },
            ],
            structuredContent: { ...st, levelTitle },
          },
        });
      }

      if (toolName === "load_pet_state") {
        const st = readState();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Loaded global pet state." }],
            structuredContent: { ...st, levelTitle: getLevelTitle(st.level) },
          },
        });
      }

      if (toolName === "save_pet_state") {
        const st = writeState(args.state, !!args.forceReset);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "Saved global pet state." }],
            structuredContent: { ...st, levelTitle: getLevelTitle(st.level) },
          },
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
            structuredContent: { config, envApis, presets: PROVIDER_PRESETS, sessionState },
          },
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
            structuredContent: { ok: true, config, envApis, sessionState },
          },
        });
      }

      if (toolName === "chat_with_pet") {
        setAiStatus("thinking");
        const petState = readState();
        const res = await chatWithPet({ message: args.message, petState });
        setAiStatus(res.ok ? "done" : "error");
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? "Chat reply ready." : res.error || "Chat error." }],
            structuredContent: res,
          },
        });
      }

      if (toolName === "test_api_connection") {
        const res = await testApiConnection(args.config || null);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? "API connection OK." : res.error || "API connection failed." }],
            structuredContent: res,
          },
        });
      }

      if (toolName === "fetch_provider_models") {
        const res = await fetchProviderModels(args.config || null);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? `Fetched ${res.total} models.` : res.error || "Fetch models failed." }],
            structuredContent: res,
          },
        });
      }

      if (toolName === "get_telemetry") {
        const snap = await getTelemetry();
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: "Telemetry loaded." }], structuredContent: snap },
        });
      }

      if (toolName === "reset_api_usage") {
        resetApiUsage();
        const snap = await getTelemetry();
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: "API usage reset." }], structuredContent: snap },
        });
      }

      if (toolName === "manage_chat_sessions") {
        const sessionState = manageChatSessions({
          action: args.action,
          sessionId: args.sessionId,
          title: args.title,
        });
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: "Updated chat sessions." }], structuredContent: sessionState },
        });
      }

      // ---- v6.0 Tool Handlers ----
      if (toolName === "pet_get_live_context") {
        const ctx = readLiveContext({
          ensureSensor: args.ensureSensor !== false,
          aiStatus: getEffectiveAiStatus(),
        });
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: "Live context ready." }], structuredContent: ctx },
        });
      }

      if (toolName === "pet_music_list") {
        const lib = scanMusicLibrary(args.folders || null);
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `Found ${lib.tracks.length} tracks.` }], structuredContent: lib },
        });
      }

      if (toolName === "pet_music_folders") {
        const res = updateMusicFolders(args.action, args.folderPath);
        const lib = scanMusicLibrary(res.folders);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? "Updated music folders." : res.error || "Failed." }],
            structuredContent: { ...res, tracks: lib.tracks },
          },
        });
      }

      if (toolName === "pet_music_play") {
        const op = String(args.op || "toggle");
        if (op === "play") {
          const resolved = resolveTrackPath(args.trackId);
          if (!resolved.ok) {
            return send({
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: resolved.error || "Track not found." }],
                structuredContent: { ok: false, error: resolved.error },
              },
            });
          }
          const queue = buildValidatedQueue();
          const st = readState();
          st.stats.songsListened = (st.stats.songsListened || 0) + 1;
          writeState(st, false);
          const qRes = sendJukeboxCommand({
            op: "play",
            trackId: resolved.id,
            trackName: resolved.name,
            filePath: resolved.filePath,
            volume: typeof args.volume === "number" ? args.volume : st.music?.volume ?? 0.7,
            playMode: args.playMode || st.music?.playMode || "list",
            queue,
          });
          return send({
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: `Playing ${resolved.name}` }],
              structuredContent: { ok: true, track: { id: resolved.id, name: resolved.name }, queued: qRes.queued },
            },
          });
        }
        const qRes = sendJukeboxCommand({ op, volume: args.volume, playMode: args.playMode });
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `Music command: ${op}` }], structuredContent: qRes },
        });
      }

      if (toolName === "pet_music_control") {
        const res = sendSystemMediaControl(args.action || "playpause");
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `System media key: ${res.action}` }], structuredContent: res },
        });
      }

      if (toolName === "pet_gacha_pull") {
        const res = pullGacha();
        return send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: res.ok ? `Pulled ${res.item.name}` : res.error }], structuredContent: res },
        });
      }

      if (toolName === "pet_claim_checkin") {
        const res = claimDailyCheckIn();
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? `Check-in day ${res.streak}` : res.error }],
            structuredContent: res,
          },
        });
      }

      if (toolName === "pet_claim_achievement") {
        const res = claimAchievement(args.id);
        return send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: res.ok ? `Claimed ${res.achievement.name}` : res.error }],
            structuredContent: res,
          },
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
