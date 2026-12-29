/**
 * Starlight Gemini Pet v5.1 — Native DeepSeek Harness (DSH) Cordis Plugin Host
 *
 * Mounts directly into DSH Desktop / Web profiles:
 * - Serves the full interactive Starlight Gemini Pet UI at /gemini-pet/app
 *   with a live HTTP bridge backed by the shared global save (~/.gemini/config/starlight-gemini-pet-data/)
 * - Streams live DSH session events (thinking / tool calls / approvals / turn done / error)
 *   to the in-app floating Gemini-chan overlay
 * - Registers /gemini-pet slash command, gemini_pet_say & gemini_pet_open tools, and DSH skill
 */
import fs from "node:fs";
import path from "node:path";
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
} from "../bin/llm-chat.mjs";
import {
  GLOBAL_DATA_DIR,
  STATE_FILE,
  POSES,
  ensureDataDir,
  getLevelTitle,
  applyXpGain,
  readState,
  writeState,
  pullGacha,
  claimDailyCheckIn,
  claimAchievement,
} from "../bin/pet-state.mjs";
import {
  scanMusicLibrary,
  resolveTrackPath,
  buildValidatedQueue,
  updateMusicFolders,
  readLiveContext,
  sendSystemMediaControl,
  sendJukeboxCommand,
  replaceOldFloatingPetIfNeeded,
} from "../bin/music-service.mjs";

export const name = "dsh-starlight-gemini-pet";
export const inject = ["webServer", "agents", "commands", "skills", "tools"];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const APP_HTML_PATH = path.join(PLUGIN_ROOT, "app", "pet-mcp-app.html");
const ASSETS_DIR = path.join(PLUGIN_ROOT, "assets");
const PANEL_SIGNAL_FILE = path.join(GLOBAL_DATA_DIR, "dsh_panel_signal.json");

const MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
};

function controlFloatingDesktopPet(opts = {}) {
  const cur = readState();
  const nextFl = { ...cur.floating };
  if (typeof opts.enabled === "boolean") nextFl.enabled = opts.enabled;
  else nextFl.enabled = true;
  if (opts.anchor && ["corner_br", "composer_top", "free"].includes(opts.anchor)) {
    nextFl.anchor = opts.anchor;
  }
  if (typeof opts.size === "number") nextFl.size = opts.size;
  if (typeof opts.alpha === "number") nextFl.alpha = opts.alpha;
  if (typeof opts.followAntigravity === "boolean") {
    nextFl.followAntigravity = opts.followAntigravity;
  }

  const saved = writeState({
    ...cur,
    floating: nextFl,
    fieldTimestamps: { ...(cur.fieldTimestamps || {}), floating: Date.now() },
  }, false, true);
  if (nextFl.enabled === false) {
    return { ok: true, enabled: false, anchor: nextFl.anchor, state: saved, message: "已隐藏桌面透明悬浮挂件。" };
  }

  const scriptPath = path.join(PLUGIN_ROOT, "bin", "floating-pet.pyw");
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, message: `Missing floating pet script at ${scriptPath}` };
  }
  replaceOldFloatingPetIfNeeded("6.0.0");
  try {
    const cmd = process.platform === "win32" ? "pythonw" : "python3";
    const child = spawn(cmd, [scriptPath, `--anchor=${nextFl.anchor}`], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
      env: { ...process.env, GEMINI_PET_DATA_DIR: GLOBAL_DATA_DIR },
    });
    child.unref();
    return { ok: true, enabled: true, anchor: nextFl.anchor, state: saved, message: "已启动桌面透明悬浮挂件！" };
  } catch (err) {
    return { ok: false, message: String(err?.message || err) };
  }
}

const DSH_HTTP_BRIDGE_SCRIPT = `<script>
/* Starlight Gemini Pet — DSH HTTP Bridge */
(function () {
  async function req(url, method, body) {
    const opts = { method: method || "GET", headers: {} };
    if (body !== undefined) {
      opts.headers["content-type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const r = await fetch(url, opts);
    return await r.json();
  }
  window.__AGY_MCP_BRIDGE__ = {
    async init(callbacks) {
      try {
        const isDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        if (callbacks && callbacks.onHostContext) {
          callbacks.onHostContext({
            theme: isDark ? "dark" : "light",
            containerDimensions: { maxHeight: 10000 },
          });
        }
        return {
          isDshHost: true,
          canMessage: true,
          canServerTools: true,
          async saveState(stateObj, forceReset) {
            return await req("/gemini-pet/api/state", "POST", { state: stateObj, forceReset: !!forceReset });
          },
          async loadState() {
            return await req("/gemini-pet/api/state", "GET");
          },
          async launchFloatingPet(opts) {
            return await req("/gemini-pet/api/floating", "POST", opts || {});
          },
          async loadChatBundle() {
            return await req("/gemini-pet/api/chat-bundle", "GET");
          },
          async saveChatConfig(config) {
            return await req("/gemini-pet/api/chat-config", "POST", { config });
          },
          async chatWithPet(message) {
            return await req("/gemini-pet/api/chat", "POST", { message });
          },
          async testApiConnection(config) {
            return await req("/gemini-pet/api/test-api", "POST", { config });
          },
          async fetchModels(config) {
            return await req("/gemini-pet/api/fetch-models", "POST", { config });
          },
          async getTelemetry() {
            return await req("/gemini-pet/api/telemetry", "GET");
          },
          async resetApiUsage() {
            return await req("/gemini-pet/api/reset-usage", "POST", {});
          },
          async manageChatSessions(opts) {
            return await req("/gemini-pet/api/sessions", "POST", opts || { action: "list" });
          },
          async getLiveContext() {
            return await req("/gemini-pet/api/live-context", "GET");
          },
          async musicList() {
            return await req("/gemini-pet/api/music/list", "GET");
          },
          async musicFolders(action, folderPath) {
            return await req("/gemini-pet/api/music/folders", "POST", { action, folderPath: folderPath || "" });
          },
          async musicPlay(opts) {
            return await req("/gemini-pet/api/music/control", "POST", opts || {});
          },
          async musicControl(action) {
            return await req("/gemini-pet/api/music/control", "POST", { action: action || "playpause" });
          },
          async pullGacha() {
            return await req("/gemini-pet/api/gacha", "POST", {});
          },
          async claimCheckIn() {
            return await req("/gemini-pet/api/checkin", "POST", {});
          },
          async claimAchievement(id) {
            return await req("/gemini-pet/api/achievement", "POST", { id });
          },
          async sendChat(text) {
            await req("/gemini-pet/api/say", "POST", { text: String(text || ""), pose: "cheer" });
            return true;
          },
        };
      } catch (_) {
        return null;
      }
    },
  };
})();
</script>`;

function buildDshAppHtml() {
  let html = fs.readFileSync(APP_HTML_PATH, "utf8");
  // Inject our DSH HTTP bridge right after the first bundled <script>...</script>
  const firstEnd = html.indexOf("</script>");
  if (firstEnd !== -1) {
    const pos = firstEnd + "</script>".length;
    html = html.slice(0, pos) + "\n" + DSH_HTTP_BRIDGE_SCRIPT + "\n" + html.slice(pos);
  } else {
    html = html.replace("</body>", DSH_HTTP_BRIDGE_SCRIPT + "\n</body>");
  }
  return html;
}

const TOOL_LABELS = {
  bash: "敲命令",
  sh: "敲命令",
  pwsh: "跑脚本",
  terminal: "开终端",
  read: "读文件",
  write: "写文件",
  edit: "改代码",
  str_replace_editor: "改代码",
  glob: "找文件",
  grep: "搜代码",
  search: "搜代码",
  web_search: "查资料",
  fetch: "看网页",
  subagent: "派帮手",
  todo_write: "列清单",
};

export function apply(ctx, config = {}) {
  if (config.enabled === false) return;

  const live = {
    activity: "idle", // idle | thinking | tool | approval | done | error
    pose: "idle",
    bubble: "",
    bubbleUntil: 0,
    toolName: "",
    turnTools: 0,
    turnStartedAt: 0,
    currentTurn: null,
    panelTurns: new Set(),
    contextWindow: 0,
    lastTokens: 0,
    openPanelSeq: 0,
    openPanelAt: 0,
    openChatSeq: 0,
    updatedAt: Date.now(),
  };

  function emitPanelSignal(turnId = null) {
    live.openPanelSeq += 1;
    live.openPanelAt = Date.now();
    const tKey = turnId !== null && turnId !== undefined ? String(turnId) : (live.currentTurn !== null && live.currentTurn !== undefined ? String(live.currentTurn) : null);
    if (tKey) {
      live.panelTurns.add(tKey);
      if (live.panelTurns.size > 30) {
        const first = live.panelTurns.values().next().value;
        live.panelTurns.delete(first);
      }
    }
    try {
      ensureDataDir();
      fs.writeFileSync(
        PANEL_SIGNAL_FILE,
        JSON.stringify({
          seq: live.openPanelSeq,
          ts: live.openPanelAt,
          panelTurns: Array.from(live.panelTurns),
        }),
        "utf8"
      );
    } catch (_) {}
  }

  function readMergedPanelSignal() {
    let seq = live.openPanelSeq;
    let ts = live.openPanelAt;
    const turns = new Set(live.panelTurns);
    try {
      if (fs.existsSync(PANEL_SIGNAL_FILE)) {
        const disk = JSON.parse(fs.readFileSync(PANEL_SIGNAL_FILE, "utf8"));
        if (disk && typeof disk.ts === "number" && disk.ts > ts) {
          ts = disk.ts;
          seq = Math.max(seq, Number(disk.seq || 0));
        }
        if (Array.isArray(disk?.panelTurns)) {
          for (const t of disk.panelTurns) turns.add(String(t));
        }
      }
    } catch (_) {}
    return { seq, ts, panelTurns: Array.from(turns) };
  }

  function setBubble(text, pose = null, ms = 5500) {
    live.bubble = String(text || "").slice(0, 140);
    live.bubbleUntil = Date.now() + ms;
    if (pose && POSES.includes(pose)) {
      live.pose = pose;
    }
    live.updatedAt = Date.now();
  }

  // Subscribe to DSH durable session events so Gemini-chan reacts in real time!
  ctx.on("session/event", (_session, event) => {
    const data = event?.data ?? {};
    live.updatedAt = Date.now();
    switch (event?.type) {
      case "turn/start":
        live.activity = "thinking";
        live.pose = "curious";
        live.turnStartedAt = Date.now();
        if (data.turn !== undefined && data.turn !== null) {
          live.currentTurn = data.turn;
        }
        live.turnTools = 0;
        live.toolName = "";
        setBubble("举起星芒放大镜认真思考中… ✨", "curious", 4000);
        break;
      case "tool/call": {
        live.activity = "tool";
        live.turnTools += 1;
        if (data.turn !== undefined && data.turn !== null) {
          live.currentTurn = data.turn;
        }
        const rawName = String(data.name || "工具");
        const shortName = rawName.split("/").pop().split(":").pop();
        live.toolName = TOOL_LABELS[shortName] || shortName;
        if (shortName === "gemini_pet_open") {
          live.panelTurns.add(String(data.turn ?? live.currentTurn ?? ""));
        }
        setBubble(`正在「${live.toolName}」陪主人敲代码… 💻`, "code", 4500);
        break;
      }
      case "approval/asked":
        live.activity = "approval";
        setBubble("! 主人快来点批准一下嘛~", "curious", 18000);
        break;
      case "approval/decided":
        live.activity = "thinking";
        setBubble("收到批准，继续冲鸭！⚡", "cheer", 3000);
        break;
      case "request/context":
        if (typeof data.contextWindow === "number" && data.contextWindow > 0) {
          live.contextWindow = data.contextWindow;
        }
        break;
      case "assistant/message":
        if (data.usage && typeof data.usage.total_tokens === "number") {
          live.lastTokens = data.usage.total_tokens;
        }
        break;
      case "turn/end": {
        const failed = data.reason === "error" || data.reason === "cancelled";
        const secs = live.turnStartedAt
          ? Math.max(1, Math.round((Date.now() - live.turnStartedAt) / 1000))
          : 0;
        live.turnStartedAt = 0;
        live.activity = failed ? "error" : "done";
        if (failed) {
          setBubble("呜哇遇到一点小状况，我拿放大镜陪你一起排查！", "sulk", 6500);
        } else {
          const summary = live.turnTools
            ? `搞定啦！用了 ${secs}s 跑了 ${live.turnTools} 个工具，快摸头奖励我 ✨`
            : `回答完成啦！摸摸我的狐耳嘛 ♡`;
          setBubble(summary, "cheer", 6500);
        }
        setTimeout(() => {
          if (live.activity === "done" || live.activity === "error") {
            live.activity = "idle";
            live.pose = "idle";
            live.updatedAt = Date.now();
          }
        }, 7000);
        break;
      }
      default:
        break;
    }
  });

  // Register DSH slash command: /gemini-pet [inline|panel|chat|pixel|original|float|status]
  ctx.effect(() =>
    ctx.commands.register({
      name: "gemini-pet",
      description: "在当前 DSH 对话内直接嵌入星芒 Gemini 娘互动卡片（/gemini-pet [inline|panel|pixel|original|float|status]）",
      handler: async (_ctx, rawArgs) => {
        const sub = String(rawArgs || "").trim().toLowerCase();
        const st = readState();
        if (sub === "status") {
          return {
            kind: "success",
            text: `✨ Gemini 娘 Lv.${st.level} · ${st.coins} 星币 | 画风：${st.spriteStyle === "pixel" ? "像素体素" : "2K高清原版"} | 饱食 ${Math.round(st.hunger)}% · 精力 ${Math.round(st.energy)}% · 心情 ${Math.round(st.mood)}%${st.sulking ? " · 💢生小气中" : ""}`,
          };
        }
        if (sub === "pixel" || sub === "voxel" || sub === "original" || sub === "hd") {
          const nextStyle = sub === "pixel" || sub === "voxel" ? "pixel" : "original";
          const saved = writeState({
            ...st,
            spriteStyle: nextStyle,
            fieldTimestamps: { ...(st.fieldTimestamps || {}), spriteStyle: Date.now() },
          }, false);
          setBubble(nextStyle === "pixel" ? "切换为高清像素体素风啦 👾✨" : "切换为 2K 高清原版立绘啦 ✨", "cheer", 4200);
          return {
            kind: "success",
            text: `已切换画风为【${nextStyle === "pixel" ? "👾 高清像素体素风" : "✨ 2K 高清原版"}】（Lv.${saved.level} · ${saved.coins} 星币）✨`,
          };
        }
        if (sub === "float") {
          const r = controlFloatingDesktopPet({ enabled: true, anchor: "corner_br" });
          return { kind: r.ok ? "success" : "error", text: r.message };
        }
        if (sub === "panel" || sub === "modal") {
          emitPanelSignal();
          setBubble("完整互动面板已展开，快跟我玩吧 ✨", "cheer", 4000);
          return { kind: "success", text: `已为你展开 Gemini 娘弹窗互动面板（Lv.${st.level} · ${st.coins} 星币）✨` };
        }
        // Default (/gemini-pet or /gemini-pet inline or /gemini-pet chat):
        // Renders directly INLINE inside the DSH conversation via conversation.chat.commandview!
        setBubble("已经直接内嵌到对话里啦！来摸摸头或聊天吧 ✨", "cheer", 4200);
        return {
          kind: "success",
          text: `INLINE_PET|Lv.${st.level}|${st.coins}|${st.spriteStyle}|已直接内嵌 Gemini 娘完整互动卡片到当前对话 ✨`,
        };
      },
    })
  );

  // Register DSH agent tool: gemini_pet_say
  ctx.effect(() =>
    ctx.tools.register({
      name: "gemini_pet_say",
      description:
        "Make the Starlight Gemini-chan pet in DeepSeek Harness say a short friendly message and perform a pose (idle/pat/poke/eat/sleep/cheer).",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "Short friendly message for Gemini-chan's speech bubble" },
          pose: {
            type: "string",
            enum: ["idle", "pat", "poke", "eat", "sleep", "cheer"],
            description: "Optional pose to show",
          },
        },
        required: ["text"],
      },
      output: {
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            said: { type: "string" },
            pose: { type: "string" },
          },
          required: ["said"],
        },
        render: (_args, value) => [{ type: "text", text: `✨ Gemini 娘说：${value?.said ?? ""}` }],
      },
      async execute(args) {
        const text = String(args?.text || "").slice(0, 140);
        const pose = args?.pose || "cheer";
        setBubble(text, pose, 7000);
        return { said: text, pose };
      },
    })
  );

  // Register DSH agent tool: gemini_pet_open
  ctx.effect(() =>
    ctx.tools.register({
      name: "gemini_pet_open",
      description:
        "Open the interactive Starlight Gemini-chan Pet panel inside DeepSeek Harness, or launch/hide the Windows transparent floating pet.",
      parameters: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["panel", "floating", "hide_floating"],
            description: "panel = open full interactive card in DSH; floating = launch Windows transparent pet; hide_floating = hide floating pet",
          },
        },
      },
      output: {
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            ok: { type: "boolean" },
            message: { type: "string" },
          },
          required: ["ok", "message"],
        },
        render: (_args, value) => [{ type: "text", text: String(value?.message ?? "") }],
      },
      async execute(args) {
        const mode = args?.mode || "panel";
        const st = readState();
        if (mode === "floating") {
          const r = controlFloatingDesktopPet({ enabled: true, anchor: "corner_br" });
          return { ok: !!r.ok, message: r.message };
        }
        if (mode === "hide_floating") {
          const r = controlFloatingDesktopPet({ enabled: false });
          return { ok: !!r.ok, message: r.message };
        }
        emitPanelSignal();
        setBubble("完整互动面板已直接展开在对话中啦，快跟我玩吧 ✨", "cheer", 4500);
        return {
          ok: true,
          message: `已在 DeepSeek Harness 对话中直接嵌入并展开 Gemini 娘完整互动面板（Lv.${st.level} · ${st.coins} 星币）✨\n提示：随时可点对话右上角「🦊 Gemini娘」按钮或发送 \`/gemini-pet\` 再次唤出！`,
        };
      },
    })
  );

  // Register DSH skill
  ctx.effect(() =>
    ctx.skills.register({
      name: "starlight-gemini-pet",
      description:
        "打开并互动星芒异瞳狐耳 Gemini 娘小宠物（支持 DSH 界面内嵌悬浮与完整养成/换装/商店/多 API 聊天/观测台，与 Antigravity 共享全局存档）。",
      whenToUse: "当用户提到打开小宠物、召唤 Gemini 娘、让小宠物说话、查看小宠物等级或启动悬浮桌宠时使用。",
      content: [
        "# Starlight Gemini Pet (DSH Native)",
        "- 打开完整互动面板：调用 `gemini_pet_open`（`mode: \"panel\"`）或让用户输入 `/gemini-pet`。",
        "- 让 Gemini 娘冒气泡播报/撒娇：调用 `gemini_pet_say`（`text`, `pose`）。",
        "- 启动或隐藏 Windows 独立透明悬浮桌宠：调用 `gemini_pet_open`（`mode: \"floating\"` 或 `\"hide_floating\"`）。",
        "- 存档路径：`~/.gemini/config/starlight-gemini-pet-data/pet_state.json`（与 Antigravity 全局互通）。",
      ].join("\n"),
    })
  );

  const sendJson = (res, code, body) => {
    res.writeHead(code, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(body));
  };

  const BODY_LIMIT = 512 * 1024;
  const readBody = (req, res) =>
    new Promise((resolve) => {
      if (Number(req.headers["content-length"] ?? 0) > BODY_LIMIT) {
        sendJson(res, 413, { error: "body too large" });
        resolve(null);
        return;
      }
      let raw = "";
      let overflow = false;
      req.on("data", (chunk) => {
        raw += chunk;
        if (raw.length > BODY_LIMIT) {
          overflow = true;
          raw = "";
        }
      });
      req.on("end", () => {
        if (overflow) {
          sendJson(res, 413, { error: "body too large" });
          resolve(null);
          return;
        }
        try {
          resolve(JSON.parse(raw || "{}"));
        } catch {
          resolve({});
        }
      });
    });

  const serveAsset = (req, res) => {
    const prefix = "/gemini-pet/assets/";
    if (!req.url || !req.url.startsWith(prefix)) {
      return sendJson(res, 400, { error: "bad path" });
    }
    let rel;
    try {
      rel = decodeURIComponent(req.url.slice(prefix.length).split("?")[0]);
    } catch {
      return sendJson(res, 400, { error: "bad encoding" });
    }
    const base = ASSETS_DIR.endsWith(path.sep) ? ASSETS_DIR : ASSETS_DIR + path.sep;
    const resolved = path.normalize(path.join(ASSETS_DIR, rel));
    if (!resolved.startsWith(base)) return sendJson(res, 403, { error: "forbidden" });
    fs.stat(resolved, (err, stat) => {
      if (err || !stat.isFile()) return sendJson(res, 404, { error: "not found" });
      res.writeHead(200, {
        "content-type": MIME[path.extname(resolved).toLowerCase()] || "application/octet-stream",
        "content-length": stat.size,
        "cache-control": "no-cache",
      });
      fs.createReadStream(resolved).pipe(res);
    });
  };

  // Mount HTTP endpoints on DSH webServer
  ctx.effect(() => {
    const disposers = [
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/app",
        handler: (_req, res) => {
          try {
            const html = buildDshAppHtml();
            res.writeHead(200, {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "no-store",
            });
            res.end(html);
          } catch (err) {
            sendJson(res, 500, { error: String(err?.message || err) });
          }
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/state",
        handler: async (req, res) => {
          if (req.method === "POST") {
            const body = await readBody(req, res);
            if (body === null) return;
            const saved = writeState(body.state || body, !!body.forceReset);
            return sendJson(res, 200, saved);
          }
          return sendJson(res, 200, readState());
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/pat",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const cur = readState();
          const wasSulking = !!cur.sulking;
          cur.sulking = false;
          cur.lastInteractAt = Date.now();
          cur.mood = Math.min(100, (cur.mood || 0) + (cur.hunger < 10 || cur.energy < 10 ? 2 : 6));
          cur.coins = (cur.coins || 0) + 3;
          cur.stats = cur.stats || {};
          cur.stats.pats = (cur.stats.pats || 0) + 1;
          cur.stats.coinsEarned = (cur.stats.coinsEarned || 0) + 3;
          applyXpGain(cur, 9);
          const saved = writeState(cur, false);
          const line = wasSulking
            ? "哼…看在摸头这么温柔的份上，原谅你啦 ♡ (+3🪙)"
            : cur.hunger < 15
              ? "唔…摸头很舒服，但肚子快饿扁啦，双击打开面板喂我吧 🍚"
              : cur.energy < 15
                ? "唔喵…有点困啦，双击面板哄我补觉好不好 💤"
                : "呼噜呼噜~ 主人摸头最舒服啦 ♡ (+3🪙)";
          setBubble(line, "pat", 3600);
          return sendJson(res, 200, { ok: true, state: saved, line });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/style",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const cur = readState();
          const nextStyle = body.spriteStyle === "pixel" ? "pixel" : "original";
          const saved = writeState({
            ...cur,
            spriteStyle: nextStyle,
            fieldTimestamps: { ...(cur.fieldTimestamps || {}), spriteStyle: Date.now() },
          }, false);
          const line = nextStyle === "pixel" ? "已切换为【👾 HD 像素体素风】超清无锯齿点阵 ✨" : "已切换为【✨ 2K 高清原版】超清零白边立绘 ✨";
          setBubble(line, "cheer", 3400);
          return sendJson(res, 200, { ok: true, state: saved, line });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/rps",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const opts = ["rock", "scissors", "paper"];
          const labels = { rock: "✊石头", scissors: "✌️剪刀", paper: "🖐️布" };
          const u = opts.includes(body.choice) ? body.choice : opts[Math.floor(Math.random() * 3)];
          const p = opts[Math.floor(Math.random() * 3)];
          let outcome = "draw";
          let coins = 6;
          let pose = "pat";
          let line = `你出 ${labels[u]} vs 我出 ${labels[p]} → 默契平局 +6🪙 ✨`;
          if ((u === "rock" && p === "scissors") || (u === "scissors" && p === "paper") || (u === "paper" && p === "rock")) {
            outcome = "win";
            coins = 18;
            pose = "poke";
            line = `你出 ${labels[u]} vs 我出 ${labels[p]} → 主人赢啦！奖励 +18🪙 🎉`;
          } else if (u !== p) {
            outcome = "lose";
            coins = 4;
            pose = "cheer";
            line = `你出 ${labels[u]} vs 我出 ${labels[p]} → Gemini 娘获胜！安慰奖 +4🪙 ✌`;
          }
          const cur = readState();
          cur.sulking = false;
          cur.coins = (cur.coins || 0) + coins;
          cur.mood = Math.min(100, (cur.mood || 80) + 8);
          cur.stats = cur.stats || {};
          cur.stats.coinsEarned = (cur.stats.coinsEarned || 0) + coins;
          applyXpGain(cur, 12);
          const saved = writeState(cur, false);
          setBubble(line, pose, 3800);
          return sendJson(res, 200, { ok: true, outcome, userChoice: u, petChoice: p, coins, line, state: saved });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/magic",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const cur = readState();
          if ((cur.energy || 0) < 6) {
            const line = "魔力（精力）不足啦，打开面板哄我补觉再变魔术吧 💤";
            setBubble(line, "sleep", 3200);
            return sendJson(res, 200, { ok: false, line, state: cur });
          }
          cur.sulking = false;
          cur.energy = Math.max(0, (cur.energy || 80) - 6);
          const roll = Math.random();
          let line = "";
          let pose = "cheer";
          if (roll < 0.5) {
            const bonus = 15 + Math.floor(Math.random() * 26);
            cur.coins = (cur.coins || 0) + bonus;
            cur.mood = Math.min(100, (cur.mood || 80) + 12);
            cur.stats = cur.stats || {};
            cur.stats.coinsEarned = (cur.stats.coinsEarned || 0) + bonus;
            applyXpGain(cur, 14);
            line = `🪄 星光变魔术！变出 +${bonus}🪙 闪亮星币雨 ✨`;
          } else {
            const snacks = [["candy", "⭐星芒糖"], ["fish", "🐟小鱼干"], ["daifuku", "🍓草莓大福"], ["boba", "🧋星云奶茶"]];
            const [sid, sname] = snacks[Math.floor(Math.random() * snacks.length)];
            cur.inventory = cur.inventory || {};
            cur.inventory[sid] = (cur.inventory[sid] || 0) + 1;
            cur.coins = (cur.coins || 0) + 6;
            cur.mood = Math.min(100, (cur.mood || 80) + 14);
            applyXpGain(cur, 14);
            pose = "eat";
            line = `🪄 叮咚！从星光帽里变出「${sname}」+6🪙 ✨`;
          }
          const saved = writeState(cur, false);
          setBubble(line, pose, 4000);
          return sendJson(res, 200, { ok: true, line, state: saved });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/sing",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const cur = readState();
          if ((cur.energy || 0) < 8) {
            const line = "嗓子累啦（精力不足 8%），打开面板哄我补觉再唱歌吧 💤";
            setBubble(line, "sleep", 3200);
            return sendJson(res, 200, { ok: false, line, state: cur });
          }
          cur.sulking = false;
          cur.energy = Math.max(0, (cur.energy || 80) - 8);
          cur.mood = Math.min(100, (cur.mood || 80) + 16);
          cur.coins = (cur.coins || 0) + 12;
          cur.stats = cur.stats || {};
          cur.stats.coinsEarned = (cur.stats.coinsEarned || 0) + 12;
          applyXpGain(cur, 16);
          const saved = writeState(cur, false);
          const line = "🎤 ♪ 啦啦啦~ 星芒异瞳为你打 call！心情 +16% · +12🪙 ♫✨";
          setBubble(line, "cheer", 4200);
          return sendJson(res, 200, { ok: true, line, state: saved });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/say",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          setBubble(body.text || "✨", body.pose || "cheer", Number(body.ms) || 5000);
          return sendJson(res, 200, { ok: true });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/dsh-live",
        handler: (_req, res) => {
          const st = readState();
          const now = Date.now();
          const sig = readMergedPanelSignal();
          const bubble = live.bubbleUntil > now ? live.bubble : "";
          const pose = live.bubbleUntil > now ? live.pose : st.sulking ? "sulk" : "idle";
          const contextPct =
            live.contextWindow > 0 && live.lastTokens > 0
              ? Math.min(100, Math.round((100 * live.lastTokens) / live.contextWindow))
              : null;
          sendJson(res, 200, {
            state: { ...st, levelTitle: getLevelTitle(st.level) },
            live: {
              activity: live.activity,
              pose,
              bubble,
              toolName: live.toolName,
              contextPct,
              openPanelSeq: sig.seq,
              openPanelAt: sig.ts,
              panelTurns: sig.panelTurns,
              currentTurn: live.currentTurn,
              openChatSeq: live.openChatSeq,
            },
            t: now,
          });
        },
      }),
      // ---- v6.0 Music, Live Context, Actions, Gacha, Check-In & Achievements ----
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/live-context",
        handler: (req, res) => {
          const u = new URL(req.url || "/gemini-pet/api/live-context", "http://127.0.0.1");
          const noSensor = u.searchParams.get("nosensor") === "1";
          const lctx = readLiveContext({ ensureSensor: !noSensor, aiStatus: live.activity || "idle" });
          sendJson(res, 200, lctx);
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/music/list",
        handler: (_req, res) => {
          sendJson(res, 200, scanMusicLibrary());
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/music/folders",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const r = updateMusicFolders(body.action, body.folderPath);
          const lib = scanMusicLibrary(r.folders);
          sendJson(res, 200, { ...r, tracks: lib.tracks });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/music/stream",
        handler: (req, res) => {
          const u = new URL(req.url || "/gemini-pet/api/music/stream", "http://127.0.0.1");
          const trackId = u.searchParams.get("id") || "";
          const resolved = resolveTrackPath(trackId);
          if (!resolved.ok || !resolved.filePath) {
            return sendJson(res, 403, { error: resolved.error || "Forbidden track" });
          }
          const total = resolved.size;
          const rangeHdr = String(req.headers?.range || "");
          if (rangeHdr.startsWith("bytes=")) {
            const parts = rangeHdr.replace(/bytes=/, "").split("-");
            const start = Math.max(0, parseInt(parts[0], 10) || 0);
            const end = Math.min(total - 1, parts[1] ? parseInt(parts[1], 10) : total - 1);
            if (start > end || start >= total) {
              res.writeHead(416, { "content-range": `bytes */${total}` });
              return res.end();
            }
            const chunkSize = end - start + 1;
            res.writeHead(206, {
              "content-type": resolved.mime,
              "content-length": chunkSize,
              "content-range": `bytes ${start}-${end}/${total}`,
              "accept-ranges": "bytes",
              "cache-control": "no-store",
            });
            const stream = fs.createReadStream(resolved.filePath, { start, end });
            stream.on("data", (ch) => res.write(ch));
            stream.on("end", () => res.end());
            stream.on("error", () => res.end());
            return;
          }
          res.writeHead(200, {
            "content-type": resolved.mime,
            "content-length": total,
            "accept-ranges": "bytes",
            "cache-control": "no-store",
          });
          const stream = fs.createReadStream(resolved.filePath);
          stream.on("data", (ch) => res.write(ch));
          stream.on("end", () => res.end());
          stream.on("error", () => res.end());
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/music/control",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          if (body.action && ["prev", "playpause", "next", "stop"].includes(body.action)) {
            return sendJson(res, 200, sendSystemMediaControl(body.action));
          }
          const op = String(body.op || "").toLowerCase();
          if (op === "play") {
            const resolved = resolveTrackPath(body.trackId);
            if (!resolved.ok || !resolved.filePath) {
              return sendJson(res, 403, { ok: false, error: resolved.error || "Forbidden track" });
            }
            const queue = buildValidatedQueue();
            const st = readState();
            return sendJson(
              res,
              200,
              sendJukeboxCommand({
                op: "play",
                trackId: resolved.id,
                trackName: resolved.name,
                filePath: resolved.filePath,
                volume: typeof body.volume === "number" ? body.volume : st.music?.volume ?? 0.7,
                playMode: ["list", "loop", "shuffle"].includes(body.playMode) ? body.playMode : st.music?.playMode || "list",
                queue,
              })
            );
          }
          if (["toggle", "pause", "resume", "stop", "next", "prev", "volume"].includes(op)) {
            return sendJson(res, 200, sendJukeboxCommand({ op, volume: typeof body.volume === "number" ? body.volume : undefined }));
          }
          return sendJson(res, 400, { ok: false, error: "Unsupported music control command" });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/action",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const pose = POSES.includes(body.pose) ? body.pose : "cheer";
          const cur = readState();
          cur.stats.actionsPlayed = (cur.stats.actionsPlayed || 0) + 1;
          const saved = writeState(cur, false);
          if (body.line) setBubble(body.line, pose, 3600);
          return sendJson(res, 200, { ok: true, pose, state: { ...saved, levelTitle: getLevelTitle(saved.level) } });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/gacha",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          return sendJson(res, 200, pullGacha());
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/checkin",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          return sendJson(res, 200, claimDailyCheckIn());
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/achievement",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          return sendJson(res, 200, claimAchievement(body.id));
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/floating",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          return sendJson(res, 200, controlFloatingDesktopPet(body || {}));
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/chat-bundle",
        handler: (_req, res) => {
          const rawConfig = readApiConfig();
          const { config: clientCfg, envApis } = buildClientConfig(rawConfig);
          const sessionState = manageChatSessions({ action: "list" });
          sendJson(res, 200, {
            config: clientCfg,
            envApis,
            presets: PROVIDER_PRESETS,
            sessionState,
          });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/chat-config",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const saved = saveApiConfig(body.config || {});
          const { config: clientCfg, envApis } = buildClientConfig(saved);
          const sessionState = manageChatSessions({ action: "list" });
          sendJson(res, 200, { ok: true, config: clientCfg, envApis, sessionState });
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/chat",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const petState = readState();
          const result = await chatWithPet({ message: body.message, petState });
          sendJson(res, 200, result);
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/test-api",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const result = await testApiConnection(body.config || null);
          sendJson(res, 200, result);
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/fetch-models",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const result = await fetchProviderModels(body.config || null);
          sendJson(res, 200, result);
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/sessions",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          const body = await readBody(req, res);
          if (body === null) return;
          const result = manageChatSessions({
            action: body.action || "list",
            sessionId: body.sessionId,
            title: body.title,
          });
          sendJson(res, 200, result);
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/telemetry",
        handler: async (_req, res) => {
          const snap = await getTelemetry();
          sendJson(res, 200, snap);
        },
      }),
      ctx.webServer.register({
        kind: "exact",
        path: "/gemini-pet/api/reset-usage",
        handler: async (req, res) => {
          if (req.method !== "POST") return sendJson(res, 405, { error: "POST only" });
          resetApiUsage();
          const snap = await getTelemetry();
          sendJson(res, 200, snap);
        },
      }),
      ctx.webServer.register({
        kind: "prefix",
        path: "/gemini-pet/assets",
        handler: serveAsset,
      }),
    ];
    return () => disposers.forEach((d) => d && d());
  });
}
