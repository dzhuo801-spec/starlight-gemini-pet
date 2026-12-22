/**
 * Starlight Gemini Pet v4.1 — Multi-Provider LLM Chat & Context Engine
 * Zero external dependencies (Node 18+/26 built-in fetch).
 * Supports:
 *   - Auto-detection & one-click switching across multiple system/user API environment variables
 *     (DEEPSEEK_API_KEY, GEMINI_API_KEY, GOOGLE_API_KEY, OPENAI_API_KEY, SILICONFLOW_API_KEY,
 *      MOONSHOT_API_KEY, DASHSCOPE_API_KEY, ZHIPU_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, XAI_API_KEY, etc.)
 *   - Env keys are NEVER written to disk or sent in plaintext to the UI (only masked preview + var name).
 *   - Per-profile model/BaseURL memory when switching between multiple env APIs or manual configs.
 *   - Manual key override & custom relay support.
 * Persistent global storage:
 *   - ~/.gemini/config/starlight-gemini-pet-data/api_config.json
 *   - ~/.gemini/config/starlight-gemini-pet-data/chat_history.json
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const GLOBAL_DATA_DIR = path.join(os.homedir(), ".gemini", "config", "starlight-gemini-pet-data");
export const API_CONFIG_FILE = path.join(GLOBAL_DATA_DIR, "api_config.json");
export const CHAT_HISTORY_FILE = path.join(GLOBAL_DATA_DIR, "chat_history.json");
export const API_USAGE_FILE = path.join(GLOBAL_DATA_DIR, "api_usage.json");
export const TELEMETRY_SNAPSHOT_FILE = path.join(GLOBAL_DATA_DIR, "telemetry_snapshot.json");
export const USD_TO_CNY = 7.25;

// Official reference pricing in USD per 1M tokens: { input, cachedInput, output }
const MODEL_PRICING_RULES = [
  { re: /deepseek-reasoner|deepseek-r1/i, input: 0.55, cachedInput: 0.14, output: 2.19 },
  { re: /deepseek-chat|deepseek-v3/i, input: 0.27, cachedInput: 0.07, output: 1.10 },
  { re: /gemini-3\.1-pro|gemini-3-pro/i, input: 2.00, cachedInput: 0.50, output: 12.00 },
  { re: /gemini-3.*flash/i, input: 0.30, cachedInput: 0.075, output: 2.50 },
  { re: /gemini-2\.5-pro/i, input: 1.25, cachedInput: 0.3125, output: 10.00 },
  { re: /gemini-2\.5-flash-lite/i, input: 0.10, cachedInput: 0.025, output: 0.40 },
  { re: /gemini-2\.5-flash/i, input: 0.15, cachedInput: 0.0375, output: 0.60 },
  { re: /gemini-2\.0-flash/i, input: 0.10, cachedInput: 0.025, output: 0.40 },
  { re: /gemini-/i, input: 0.25, cachedInput: 0.06, output: 1.00 },
  { re: /gpt-5-nano/i, input: 0.05, cachedInput: 0.005, output: 0.40 },
  { re: /gpt-5-mini/i, input: 0.25, cachedInput: 0.025, output: 2.00 },
  { re: /gpt-5/i, input: 1.25, cachedInput: 0.125, output: 10.00 },
  { re: /gpt-4\.1-mini/i, input: 0.40, cachedInput: 0.10, output: 1.60 },
  { re: /gpt-4\.1/i, input: 2.00, cachedInput: 0.50, output: 8.00 },
  { re: /gpt-4o-mini/i, input: 0.15, cachedInput: 0.075, output: 0.60 },
  { re: /gpt-4o/i, input: 2.50, cachedInput: 1.25, output: 10.00 },
  { re: /o4-mini|o3-mini/i, input: 1.10, cachedInput: 0.275, output: 4.40 },
  { re: /\bo3\b/i, input: 2.00, cachedInput: 0.50, output: 8.00 },
  { re: /claude.*opus/i, input: 15.00, cachedInput: 1.50, output: 75.00 },
  { re: /claude.*sonnet/i, input: 3.00, cachedInput: 0.30, output: 15.00 },
  { re: /claude.*haiku/i, input: 0.80, cachedInput: 0.08, output: 4.00 },
  { re: /kimi-k2/i, input: 0.60, cachedInput: 0.15, output: 2.50 },
  { re: /moonshot/i, input: 1.65, cachedInput: 0.80, output: 1.65 },
  { re: /qwen3-max|qwen-max/i, input: 1.60, cachedInput: 0.40, output: 6.40 },
  { re: /qwen-plus|qwq-plus/i, input: 0.40, cachedInput: 0.10, output: 1.20 },
  { re: /qwen-turbo|qwen-long/i, input: 0.06, cachedInput: 0.02, output: 0.24 },
  { re: /glm-4.*flash|glm-z1-flash/i, input: 0.0, cachedInput: 0.0, output: 0.0 },
  { re: /glm-4\.5|glm-4-plus/i, input: 0.60, cachedInput: 0.15, output: 2.20 },
  { re: /grok-4|grok-3(?!-mini)/i, input: 3.00, cachedInput: 0.75, output: 15.00 },
  { re: /grok-3-mini/i, input: 0.30, cachedInput: 0.075, output: 0.50 },
  { re: /llama-3\.3|llama-3\.1|llama-4/i, input: 0.20, cachedInput: 0.10, output: 0.60 }
];

export function getModelPricing(modelName, isLocal = false) {
  if (isLocal) return { input: 0, cachedInput: 0, output: 0, isFree: true };
  const m = String(modelName || "");
  for (const r of MODEL_PRICING_RULES) {
    if (r.re.test(m)) return { input: r.input, cachedInput: r.cachedInput, output: r.output, isFree: r.input === 0 && r.output === 0 };
  }
  return { input: 0.50, cachedInput: 0.125, output: 1.50, isFree: false };
}

export function calculateUsageCost(modelName, usage, isLocal = false) {
  const p = getModelPricing(modelName, isLocal);
  const input = Math.max(0, Number(usage?.input) || 0);
  const cached = Math.max(0, Math.min(input, Number(usage?.cached) || 0));
  const uncachedInput = Math.max(0, input - cached);
  const output = Math.max(0, Number(usage?.output) || 0);
  const costUsd = (uncachedInput * p.input + cached * p.cachedInput + output * p.output) / 1_000_000;
  return {
    costUsd: Number(costUsd.toFixed(6)),
    costCny: Number((costUsd * USD_TO_CNY).toFixed(5)),
    rates: p
  };
}

export function readApiUsage() {
  const empty = {
    totalCalls: 0,
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
    totalCostUsd: 0,
    byModel: {},
    updatedAt: Date.now()
  };
  try {
    if (fs.existsSync(API_USAGE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(API_USAGE_FILE, "utf8"));
      if (parsed && typeof parsed === "object") {
        return { ...empty, ...parsed, byModel: { ...(parsed.byModel || {}) } };
      }
    }
  } catch (_) {}
  return empty;
}

export function recordApiUsage(modelName, provider, usage) {
  const ledger = readApiUsage();
  const inp = Math.max(0, Number(usage?.input) || 0);
  const cached = Math.max(0, Number(usage?.cached) || 0);
  const out = Math.max(0, Number(usage?.output) || 0);
  const reas = Math.max(0, Number(usage?.reasoning) || 0);
  const tot = Math.max(inp + out, Number(usage?.total) || 0);
  const costUsd = Number(usage?.costUsd) || 0;

  ledger.totalCalls += 1;
  ledger.inputTokens += inp;
  ledger.cachedTokens += cached;
  ledger.outputTokens += out;
  ledger.reasoningTokens += reas;
  ledger.totalTokens += tot;
  ledger.totalCostUsd = Number((ledger.totalCostUsd + costUsd).toFixed(6));
  ledger.updatedAt = Date.now();

  const key = String(modelName || "unknown");
  const cur = ledger.byModel[key] || { model: key, provider: provider || "", calls: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0 };
  cur.calls += 1;
  cur.provider = provider || cur.provider;
  cur.inputTokens += inp;
  cur.cachedTokens += cached;
  cur.outputTokens += out;
  cur.totalTokens += tot;
  cur.costUsd = Number((cur.costUsd + costUsd).toFixed(6));
  ledger.byModel[key] = cur;

  atomicWriteJson(API_USAGE_FILE, ledger);
  return ledger;
}

export function resetApiUsage() {
  const empty = {
    totalCalls: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0, reasoningTokens: 0,
    totalTokens: 0, totalCostUsd: 0, byModel: {}, updatedAt: Date.now()
  };
  atomicWriteJson(API_USAGE_FILE, empty);
  return empty;
}

export function summarizeSessionUsage(session) {
  const msgs = Array.isArray(session?.messages) ? session.messages : [];
  let calls = 0, input = 0, cached = 0, output = 0, reasoning = 0, total = 0, costUsd = 0;
  for (const m of msgs) {
    if (m?.role !== "assistant") continue;
    calls += 1;
    if (m.usage) {
      input += Number(m.usage.input) || 0;
      cached += Number(m.usage.cached) || 0;
      output += Number(m.usage.output) || 0;
      reasoning += Number(m.usage.reasoning) || 0;
      total += Number(m.usage.total) || ((Number(m.usage.input) || 0) + (Number(m.usage.output) || 0));
      costUsd += Number(m.usage.costUsd) || 0;
    }
  }
  return {
    calls,
    inputTokens: input,
    cachedTokens: cached,
    outputTokens: output,
    reasoningTokens: reasoning,
    totalTokens: total,
    costUsd: Number(costUsd.toFixed(6)),
    costCny: Number((costUsd * USD_TO_CNY).toFixed(4))
  };
}

export const PROVIDER_PRESETS = {
  deepseek: {
    name: "DeepSeek 官方",
    shortName: "DeepSeek",
    protocol: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"]
  },
  gemini: {
    name: "Gemini 官方 API",
    shortName: "Gemini",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-2.5-flash",
    models: [
      "gemini-3.1-pro-preview",
      "gemini-3-flash-preview",
      "gemini-2.5-pro",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite"
    ]
  },
  openai: {
    name: "OpenAI / 通用中转",
    shortName: "OpenAI",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    models: [
      "gpt-5",
      "gpt-5-mini",
      "gpt-5-nano",
      "gpt-4.1",
      "gpt-4.1-mini",
      "gpt-4o",
      "gpt-4o-mini",
      "o4-mini",
      "o3",
      "o3-mini",
      "claude-opus-4-1",
      "claude-sonnet-4",
      "claude-3-7-sonnet",
      "gemini-2.5-pro",
      "deepseek-r1"
    ]
  },
  siliconflow: {
    name: "硅基流动 SiliconFlow",
    shortName: "硅基流动",
    protocol: "openai",
    baseUrl: "https://api.siliconflow.cn/v1",
    defaultModel: "deepseek-ai/DeepSeek-V3",
    models: [
      "deepseek-ai/DeepSeek-V3",
      "deepseek-ai/DeepSeek-R1",
      "Pro/deepseek-ai/DeepSeek-V3",
      "Pro/deepseek-ai/DeepSeek-R1",
      "Qwen/Qwen3-235B-A22B",
      "Qwen/Qwen3-32B",
      "Qwen/Qwen2.5-72B-Instruct",
      "Qwen/Qwen2.5-Coder-32B-Instruct",
      "THUDM/GLM-4-32B-0414"
    ]
  },
  kimi: {
    name: "Kimi / Moonshot",
    shortName: "Kimi",
    protocol: "openai",
    baseUrl: "https://api.moonshot.cn/v1",
    defaultModel: "kimi-k2-0711-preview",
    models: [
      "kimi-k2-0711-preview",
      "kimi-k2-turbo-preview",
      "kimi-thinking-preview",
      "moonshot-v1-8k",
      "moonshot-v1-32k",
      "moonshot-v1-128k"
    ]
  },
  qwen: {
    name: "通义千问 DashScope",
    shortName: "通义千问",
    protocol: "openai",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    models: [
      "qwen3-max",
      "qwen-max",
      "qwen-plus",
      "qwen-turbo",
      "qwen-long",
      "qwq-plus",
      "qwen2.5-coder-32b-instruct",
      "qwen-vl-max"
    ]
  },
  zhipu: {
    name: "智谱 GLM",
    shortName: "智谱GLM",
    protocol: "openai",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4.5-flash",
    models: [
      "glm-4.5",
      "glm-4.5-air",
      "glm-4.5-flash",
      "glm-4-plus",
      "glm-4-air",
      "glm-4-flash",
      "glm-z1-air",
      "glm-z1-flash"
    ]
  },
  openrouter: {
    name: "OpenRouter",
    shortName: "OpenRouter",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash",
    models: [
      "google/gemini-2.5-pro",
      "google/gemini-2.5-flash",
      "anthropic/claude-sonnet-4",
      "anthropic/claude-3.7-sonnet",
      "openai/gpt-5",
      "openai/gpt-4.1",
      "openai/o4-mini",
      "deepseek/deepseek-r1",
      "deepseek/deepseek-chat-v3-0324",
      "x-ai/grok-3",
      "qwen/qwen3-235b-a22b"
    ]
  },
  groq: {
    name: "Groq",
    shortName: "Groq",
    protocol: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    models: [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "qwen-qwq-32b",
      "deepseek-r1-distill-llama-70b",
      "meta-llama/llama-4-scout-17b-16e-instruct"
    ]
  },
  xai: {
    name: "xAI Grok",
    shortName: "Grok",
    protocol: "openai",
    baseUrl: "https://api.x.ai/v1",
    defaultModel: "grok-3-mini",
    models: ["grok-4", "grok-3", "grok-3-fast", "grok-3-mini", "grok-2-latest"]
  },
  ollama: {
    name: "本地 Ollama",
    shortName: "Ollama",
    protocol: "openai",
    baseUrl: "http://127.0.0.1:11434/v1",
    defaultModel: "qwen3:8b",
    models: [
      "qwen3:8b",
      "qwen2.5:7b",
      "qwen2.5-coder:7b",
      "deepseek-r1:8b",
      "deepseek-r1:14b",
      "gemma3:12b",
      "llama3.1:8b",
      "mistral:7b"
    ]
  }
};

// Ordered by practical reliability for zero-config first launch; user can one-click switch to ANY detected var!
export const ENV_API_CATALOG = [
  { envVar: "DEEPSEEK_API_KEY", provider: "deepseek", baseUrlEnvs: ["DEEPSEEK_BASE_URL", "DEEPSEEK_API_BASE"], modelEnvs: ["DEEPSEEK_MODEL"] },
  { envVar: "SILICONFLOW_API_KEY", provider: "siliconflow", baseUrlEnvs: ["SILICONFLOW_BASE_URL"], modelEnvs: ["SILICONFLOW_MODEL"] },
  { envVar: "MOONSHOT_API_KEY", provider: "kimi", baseUrlEnvs: ["MOONSHOT_BASE_URL", "KIMI_BASE_URL"], modelEnvs: ["MOONSHOT_MODEL"] },
  { envVar: "KIMI_API_KEY", provider: "kimi", baseUrlEnvs: ["KIMI_BASE_URL", "MOONSHOT_BASE_URL"], modelEnvs: ["KIMI_MODEL"] },
  { envVar: "DASHSCOPE_API_KEY", provider: "qwen", baseUrlEnvs: ["DASHSCOPE_BASE_URL"], modelEnvs: ["DASHSCOPE_MODEL"] },
  { envVar: "ZHIPU_API_KEY", provider: "zhipu", baseUrlEnvs: ["ZHIPU_BASE_URL"], modelEnvs: ["ZHIPU_MODEL"] },
  { envVar: "BIGMODEL_API_KEY", provider: "zhipu", baseUrlEnvs: ["BIGMODEL_BASE_URL", "ZHIPU_BASE_URL"], modelEnvs: ["ZHIPU_MODEL"] },
  { envVar: "GEMINI_API_KEY", provider: "gemini", baseUrlEnvs: ["GEMINI_BASE_URL", "GOOGLE_GEMINI_BASE_URL"], modelEnvs: ["GEMINI_MODEL"] },
  { envVar: "GOOGLE_API_KEY", provider: "gemini", baseUrlEnvs: ["GEMINI_BASE_URL", "GOOGLE_GEMINI_BASE_URL"], modelEnvs: ["GEMINI_MODEL"] },
  { envVar: "OPENAI_API_KEY", provider: "openai", baseUrlEnvs: ["OPENAI_BASE_URL", "OPENAI_API_BASE"], modelEnvs: ["OPENAI_MODEL"] },
  { envVar: "OPENROUTER_API_KEY", provider: "openrouter", baseUrlEnvs: ["OPENROUTER_BASE_URL"], modelEnvs: ["OPENROUTER_MODEL"] },
  { envVar: "GROQ_API_KEY", provider: "groq", baseUrlEnvs: ["GROQ_BASE_URL"], modelEnvs: ["GROQ_MODEL"] },
  { envVar: "XAI_API_KEY", provider: "xai", baseUrlEnvs: ["XAI_BASE_URL"], modelEnvs: ["XAI_MODEL"] }
];

const NON_LLM_ENV_PREFIXES = /^(AWS|GITHUB|GITLAB|NPM|FIREBASE|STRIPE|GOOGLE_MAPS|AMAP|BAIDU|WEATHER|ANTIGRAVITY|SENTRY|DATADOG|SLACK|DISCORD|TELEGRAM|TWILIO|SENDGRID|CLOUDFLARE|VERCEL|SUPABASE|LINEAR|NOTION|FIGMA|TAVILY|SERPER|EXA|BRAVE|HF|HUGGINGFACE|WANDB|PINECONE)_/i;

const LEVEL_TITLES = [
  "初遇星光", "软萌狐耳", "星糖搭档", "代码小棉袄", "傲娇粘人精",
  "灵感捕手", "深夜伴读官", "星河密友", "异瞳双星", "永恒星海契约"
];
const OUTFIT_LABELS = {
  classic: "经典星芒礼服", berry: "莓果蝴蝶结", crown: "星河小皇冠",
  witch: "星空魔女帽", headphones: "星云猫耳耳机", foxmask: "樱花狐面具",
  halo: "圣光星环", goggles: "赛博护目镜"
};

function ensureDir() {
  try { fs.mkdirSync(GLOBAL_DATA_DIR, { recursive: true }); } catch (_) {}
}

function atomicWriteJson(filePath, obj) {
  ensureDir();
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

export function maskSecret(val) {
  const s = String(val || "").trim();
  if (!s) return "";
  if (s.length <= 10) return "••••";
  const head = s.slice(0, Math.min(4, s.length - 6));
  const tail = s.slice(-4);
  return `${head}••••${tail}`;
}

/**
 * Scan process.env for known LLM API keys (plus custom *_API_KEY relays).
 * Returns ONLY safe metadata (NEVER raw secret values!).
 */
export function detectEnvApis(envObj = process.env) {
  const found = [];
  const seenVars = new Set();

  for (const spec of ENV_API_CATALOG) {
    const raw = String(envObj[spec.envVar] || "").trim();
    if (!raw) continue;
    seenVars.add(spec.envVar);
    const preset = PROVIDER_PRESETS[spec.provider] || PROVIDER_PRESETS.openai;
    let baseUrl = preset.baseUrl;
    let baseUrlEnv = "";
    for (const bEnv of spec.baseUrlEnvs || []) {
      const bv = String(envObj[bEnv] || "").trim();
      if (bv && /^https?:\/\//i.test(bv)) {
        baseUrl = bv;
        baseUrlEnv = bEnv;
        break;
      }
    }
    let defaultModel = preset.defaultModel;
    for (const mEnv of spec.modelEnvs || []) {
      const mv = String(envObj[mEnv] || "").trim();
      if (mv) {
        defaultModel = mv;
        break;
      }
    }
    found.push({
      envVar: spec.envVar,
      provider: spec.provider,
      label: preset.name,
      shortLabel: spec.envVar === "GOOGLE_API_KEY" ? "Gemini(Google)" : (preset.shortName || spec.provider),
      protocol: preset.protocol,
      baseUrl,
      baseUrlEnv,
      defaultModel,
      models: preset.models || [defaultModel],
      maskedKey: maskSecret(raw)
    });
  }

  // Also detect custom OpenAI-compatible relay env vars like ONEAPI_API_KEY / MYPROXY_API_KEY
  for (const [k, v] of Object.entries(envObj)) {
    if (seenVars.has(k) || !/^[A-Z0-9_]+_API_KEY$/.test(k) || NON_LLM_ENV_PREFIXES.test(k)) continue;
    const raw = String(v || "").trim();
    if (raw.length < 16) continue;
    const prefix = k.replace(/_API_KEY$/, "");
    const sibBase = String(envObj[`${prefix}_BASE_URL`] || envObj[`${prefix}_API_BASE`] || "").trim();
    const looksLikeLlmKey = /^(sk-|AIza|gsk_|xai-|or-|ms-|sf-)/.test(raw) || /^https?:\/\//i.test(sibBase);
    if (!looksLikeLlmKey) continue;
    seenVars.add(k);
    const isGeminiKey = raw.startsWith("AIza");
    found.push({
      envVar: k,
      provider: isGeminiKey ? "gemini" : "openai",
      label: `${prefix} (环境变量)`,
      shortLabel: prefix.slice(0, 12),
      protocol: isGeminiKey ? "gemini" : "openai",
      baseUrl: /^https?:\/\//i.test(sibBase)
        ? sibBase
        : (isGeminiKey ? PROVIDER_PRESETS.gemini.baseUrl : PROVIDER_PRESETS.openai.baseUrl),
      baseUrlEnv: /^https?:\/\//i.test(sibBase) ? `${prefix}_BASE_URL` : "",
      defaultModel: isGeminiKey ? "gemini-2.5-flash" : "gpt-4o-mini",
      models: isGeminiKey ? PROVIDER_PRESETS.gemini.models : PROVIDER_PRESETS.openai.models,
      maskedKey: maskSecret(raw)
    });
  }

  return found;
}

export function defaultApiConfig() {
  return {
    provider: "deepseek",
    protocol: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    keySource: "manual", // "env" | "manual" | "none"
    envVar: "",
    apiKey: "",
    model: "deepseek-chat",
    persona: "pet", // "pet" | "pro" | "custom"
    customSystemPrompt: "",
    maxContextTurns: 16,
    temperature: 0.7,
    profiles: {}
  };
}

function isLocalEndpoint(cfg) {
  return cfg?.provider === "ollama" || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(String(cfg?.baseUrl || ""));
}

/**
 * Resolve runtime key & effective config (NEVER mutates disk).
 * Priority:
 *   1. If keySource === "env" and envVar exists in process.env -> read process.env[envVar]
 *   2. If keySource === "manual" and apiKey is non-empty -> use apiKey
 *   3. Zero-config auto-fallback: if no manual key & no valid envVar selected, auto-activate first detected env API
 */
export function resolveEffectiveConfig(rawCfg, envObj = process.env) {
  const detected = detectEnvApis(envObj);
  const cfg = { ...defaultApiConfig(), ...(rawCfg || {}) };
  cfg.profiles = (cfg.profiles && typeof cfg.profiles === "object") ? { ...cfg.profiles } : {};

  let resolvedKey = "";
  let activeEnvItem = null;
  let autoDetected = false;

  if (cfg.keySource === "env" && cfg.envVar) {
    activeEnvItem = detected.find(d => d.envVar === cfg.envVar) || null;
    resolvedKey = String(envObj[cfg.envVar] || "").trim();
    // If previously chosen envVar was removed from OS, fallback gracefully to another detected envVar if available
    if (!resolvedKey && detected.length > 0 && !isLocalEndpoint(cfg)) {
      activeEnvItem = detected[0];
      cfg.envVar = activeEnvItem.envVar;
      cfg.provider = activeEnvItem.provider;
      cfg.protocol = activeEnvItem.protocol;
      cfg.baseUrl = activeEnvItem.baseUrl;
      cfg.model = activeEnvItem.defaultModel;
      resolvedKey = String(envObj[activeEnvItem.envVar] || "").trim();
      autoDetected = true;
    }
  } else if (cfg.keySource === "manual" && String(cfg.apiKey || "").trim()) {
    resolvedKey = String(cfg.apiKey).trim();
  } else if (String(cfg.apiKey || "").trim()) {
    // Legacy v4.0 config without keySource field
    cfg.keySource = "manual";
    resolvedKey = String(cfg.apiKey).trim();
  } else if (isLocalEndpoint(cfg)) {
    cfg.keySource = "none";
  } else if (detected.length > 0) {
    // Zero-config auto-detection: prefer env var matching configured provider if present, else first detected!
    activeEnvItem = detected.find(d => d.provider === cfg.provider) || detected[0];
    cfg.keySource = "env";
    cfg.envVar = activeEnvItem.envVar;
    cfg.provider = activeEnvItem.provider;
    cfg.protocol = activeEnvItem.protocol;
    const savedProf = cfg.profiles[`env:${activeEnvItem.envVar}`];
    cfg.baseUrl = savedProf?.baseUrl || activeEnvItem.baseUrl;
    cfg.model = savedProf?.model || activeEnvItem.defaultModel;
    resolvedKey = String(envObj[activeEnvItem.envVar] || "").trim();
    autoDetected = true;
  }

  const effectiveHasKey = isLocalEndpoint(cfg) || Boolean(resolvedKey);
  let activeSourceLabel = "⚠️ 未配置 Key";
  if (cfg.keySource === "env" && resolvedKey) activeSourceLabel = `🌿 ENV: ${cfg.envVar}`;
  else if (cfg.keySource === "manual" && resolvedKey) activeSourceLabel = "🔑 手动配置 Key";
  else if (isLocalEndpoint(cfg)) activeSourceLabel = "💻 本地 Ollama 免 Key";

  return {
    cfg,
    resolvedKey,
    detected,
    activeEnvItem,
    autoDetected,
    effectiveHasKey,
    activeSourceLabel
  };
}

/**
 * Produce UI-safe config object (NEVER puts env var plaintext secret into apiKey!).
 */
export function buildClientConfig(rawCfg, envObj = process.env) {
  const { cfg, detected, activeEnvItem, autoDetected, effectiveHasKey, activeSourceLabel } = resolveEffectiveConfig(rawCfg, envObj);
  return {
    config: {
      ...cfg,
      // Only expose manual key back to the settings input; env keys stay strictly server-side!
      apiKey: cfg.keySource === "manual" ? (cfg.apiKey || "") : "",
      effectiveHasKey,
      autoDetected,
      activeEnvMasked: activeEnvItem?.maskedKey || (cfg.keySource === "env" && cfg.envVar ? maskSecret(envObj[cfg.envVar]) : ""),
      activeSourceLabel
    },
    envApis: detected
  };
}

export function readApiConfig() {
  const def = defaultApiConfig();
  try {
    if (fs.existsSync(API_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(API_CONFIG_FILE, "utf8"));
      if (parsed && typeof parsed === "object") {
        return { ...def, ...parsed, profiles: { ...(parsed.profiles || {}) } };
      }
    }
  } catch (_) {}
  return def;
}

export function saveApiConfig(patch, envObj = process.env) {
  const prev = readApiConfig();
  const detected = detectEnvApis(envObj);
  const profiles = { ...(prev.profiles || {}) };

  // Remember previous profile's baseUrl & model before switching
  const prevKey = prev.keySource === "env" && prev.envVar
    ? `env:${prev.envVar}`
    : `manual:${prev.provider || "deepseek"}`;
  if (prev.model || prev.baseUrl) {
    profiles[prevKey] = {
      provider: prev.provider,
      protocol: prev.protocol,
      baseUrl: prev.baseUrl,
      model: prev.model
    };
  }

  const next = { ...prev, ...(patch || {}), profiles };

  // Quick-switch shortcut: switching to a specific detected envVar
  if (patch?.switchEnvVar) {
    const target = detected.find(d => d.envVar === patch.switchEnvVar);
    if (target) {
      const saved = profiles[`env:${target.envVar}`];
      next.keySource = "env";
      next.envVar = target.envVar;
      next.apiKey = ""; // Never persist env secret to disk!
      next.provider = target.provider;
      next.protocol = saved?.protocol || target.protocol;
      next.baseUrl = saved?.baseUrl || target.baseUrl;
      next.model = saved?.model || target.defaultModel;
    }
    delete next.switchEnvVar;
  } else {
    if (patch?.provider && PROVIDER_PRESETS[patch.provider] && !patch.protocol) {
      next.protocol = PROVIDER_PRESETS[patch.provider].protocol;
    }
    if (typeof patch?.apiKey === "string") {
      const trimmedKey = patch.apiKey.trim();
      if (trimmedKey) {
        next.apiKey = trimmedKey;
        next.keySource = "manual";
      } else if (patch.keySource === "env" && patch.envVar) {
        next.apiKey = "";
        next.keySource = "env";
        next.envVar = String(patch.envVar).trim();
      } else if (patch.keySource === "manual") {
        next.apiKey = "";
      }
    }
    if (patch?.keySource === "env" && patch?.envVar) {
      next.keySource = "env";
      next.envVar = String(patch.envVar).trim();
      next.apiKey = "";
    } else if (next.provider === "ollama" && !next.apiKey && !next.envVar) {
      next.keySource = "none";
      next.apiKey = "";
    }
  }

  next.maxContextTurns = Math.max(2, Math.min(60, Number(next.maxContextTurns) || 16));
  next.temperature = Math.max(0, Math.min(1.8, Number.isFinite(Number(next.temperature)) ? Number(next.temperature) : 0.7));
  next.baseUrl = String(next.baseUrl || "").trim();
  next.model = String(next.model || "").trim();

  // Save current profile entry too
  const curKey = next.keySource === "env" && next.envVar
    ? `env:${next.envVar}`
    : `manual:${next.provider || "deepseek"}`;
  profiles[curKey] = {
    provider: next.provider,
    protocol: next.protocol,
    baseUrl: next.baseUrl,
    model: next.model
  };
  next.profiles = profiles;

  atomicWriteJson(API_CONFIG_FILE, next);
  return next;
}

function createEmptySession(title = "星光日常对话") {
  const now = Date.now();
  return {
    id: `s_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    createdAt: now,
    updatedAt: now,
    messages: []
  };
}

export function readChatHistory() {
  try {
    if (fs.existsSync(CHAT_HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CHAT_HISTORY_FILE, "utf8"));
      if (parsed && Array.isArray(parsed.sessions) && parsed.sessions.length > 0) {
        const activeOk = parsed.sessions.some(s => s.id === parsed.activeSessionId);
        if (!activeOk) parsed.activeSessionId = parsed.sessions[0].id;
        return parsed;
      }
    }
  } catch (_) {}
  const s0 = createEmptySession("星光日常对话");
  return { activeSessionId: s0.id, sessions: [s0] };
}

export function saveChatHistory(hist) {
  atomicWriteJson(CHAT_HISTORY_FILE, hist);
  return hist;
}

export function estimateTokens(messages = []) {
  let total = 0;
  for (const m of messages) {
    const t = String(m?.content || "");
    let cjk = 0;
    for (let i = 0; i < t.length; i++) {
      if (t.charCodeAt(i) > 255) cjk++;
    }
    const ascii = t.length - cjk;
    total += Math.ceil(cjk * 0.72 + ascii * 0.28) + 6;
  }
  return total;
}

export function getActiveSession(hist) {
  return hist.sessions.find(s => s.id === hist.activeSessionId) || hist.sessions[0];
}

export function manageChatSessions({ action, sessionId, title }) {
  const hist = readChatHistory();
  if (action === "new") {
    const s = createEmptySession(title || `新对话 ${hist.sessions.length + 1}`);
    hist.sessions.unshift(s);
    hist.activeSessionId = s.id;
    saveChatHistory(hist);
  } else if (action === "switch" && sessionId) {
    if (hist.sessions.some(s => s.id === sessionId)) {
      hist.activeSessionId = sessionId;
      saveChatHistory(hist);
    }
  } else if (action === "clear") {
    const cur = getActiveSession(hist);
    if (cur) {
      cur.messages = [];
      cur.updatedAt = Date.now();
      saveChatHistory(hist);
    }
  } else if (action === "delete" && sessionId) {
    hist.sessions = hist.sessions.filter(s => s.id !== sessionId);
    if (hist.sessions.length === 0) {
      const s = createEmptySession("星光日常对话");
      hist.sessions = [s];
    }
    if (!hist.sessions.some(s => s.id === hist.activeSessionId)) {
      hist.activeSessionId = hist.sessions[0].id;
    }
    saveChatHistory(hist);
  } else if (action === "pop_last") {
    const cur = getActiveSession(hist);
    if (cur && cur.messages.length > 0) {
      if (cur.messages[cur.messages.length - 1].role === "assistant") cur.messages.pop();
      if (cur.messages.length > 0 && cur.messages[cur.messages.length - 1].role === "user") cur.messages.pop();
      cur.updatedAt = Date.now();
      saveChatHistory(hist);
    }
  }
  const active = getActiveSession(hist);
  const cfg = readApiConfig();
  const windowMsgs = active.messages.slice(-cfg.maxContextTurns * 2);
  return {
    activeSessionId: hist.activeSessionId,
    sessions: hist.sessions.map(s => ({
      id: s.id,
      title: s.title,
      count: s.messages.length,
      updatedAt: s.updatedAt
    })),
    messages: active.messages,
    contextTurnsUsed: Math.floor(windowMsgs.length / 2),
    maxContextTurns: cfg.maxContextTurns,
    estimatedTokens: estimateTokens(windowMsgs),
    sessionUsage: summarizeSessionUsage(active)
  };
}

function buildSystemPrompt(cfg, petState) {
  if (cfg.persona === "custom" && cfg.customSystemPrompt?.trim()) {
    return cfg.customSystemPrompt.trim();
  }
  if (cfg.persona === "pro") {
    return "你是运行在 Antigravity 里的专业 AI 助手（Gemini 风格）。请用清晰、准确、简洁的中文回答用户问题，必要时给出可直接使用的代码与步骤。";
  }
  const lv = petState?.level || 1;
  const title = LEVEL_TITLES[Math.min(lv - 1, LEVEL_TITLES.length - 1)] || "初遇星光";
  const outfit = OUTFIT_LABELS[petState?.outfit] || "经典星芒礼服";
  const coins = petState?.coins ?? 120;
  const hunger = Math.round(petState?.hunger ?? 80);
  const mood = Math.round(petState?.mood ?? 86);
  const energy = Math.round(petState?.energy ?? 90);
  return [
    "你是「Gemini 娘」，一只住在主人 Antigravity 开发环境里的异瞳紫发狐耳星芒电子小宠物（左眼莓果粉紫、右眼琥珀金，头上戴着金色四芒星发卡）。",
    `你当前的状态：Lv.${lv}「${title}」，穿搭「${outfit}」，星币 ${coins} 枚，饱食度 ${hunger}%，心情 ${mood}%，精力 ${energy}%。`,
    "性格：温柔软萌、偶尔带一点点小傲娇与俏皮（会自然用 ✨ / ♡ / 喵~ 等轻量表情，不过度堆砌），既能暖心陪伴吐槽，也能在主人问技术/代码/学习问题时给出真正专业、准确、条理清晰的解答！",
    "回复简洁自然，中文优先，如果主人问代码问题请给出干净可读的代码块。"
  ].join("\n");
}

function resolveOpenAiEndpoint(baseUrl) {
  let u = String(baseUrl || "https://api.deepseek.com/v1").trim().replace(/\/+$/, "");
  if (u.endsWith("/chat/completions")) return u;
  if (u.endsWith("/v1") || u.endsWith("/v1beta") || u.endsWith("/openai") || u.endsWith("/v4")) return `${u}/chat/completions`;
  if (/^https?:\/\/[^/]+$/i.test(u)) return `${u}/v1/chat/completions`;
  return `${u}/chat/completions`;
}

function resolveGeminiEndpoint(baseUrl, model) {
  let u = String(baseUrl || "https://generativelanguage.googleapis.com/v1beta").trim().replace(/\/+$/, "");
  if (!u.includes("/v1")) u = `${u}/v1beta`;
  const m = String(model || "gemini-2.5-flash").replace(/^models\//, "");
  return `${u}/models/${encodeURIComponent(m)}:generateContent`;
}

function inferPoseFromReply(text) {
  const s = String(text || "");
  if (/困|睡|Zzz|晚安|休息/i.test(s)) return "sleep";
  if (/哼|不许|笨蛋|气鼓鼓|抗议|>_</i.test(s)) return "poke";
  if (/好吃|饿|美食|零食|大米|奶茶|蛋糕|寿司/i.test(s)) return "eat";
  if (/喜欢|摸头|开心|抱抱|♡|爱|贴贴|治愈/i.test(s)) return "pat";
  return "cheer";
}

function formatHttpError(status, rawText, provider) {
  let detail = rawText || "";
  try {
    const j = JSON.parse(rawText);
    detail = j?.error?.message || j?.message || detail;
  } catch (_) {}
  detail = String(detail).slice(0, 220);
  if (status === 401) return `API Key 无效或未授权 (401)：${detail}`;
  if (status === 402) return `账户余额不足 (402)：${detail}`;
  if (status === 404) return `接口地址或模型名称不存在 (404)，请检查 Base URL 和模型名：${detail}`;
  if (status === 429) return `请求频率超限或额度用尽 (429)：${detail}`;
  return `${provider} 接口返回错误 (${status})：${detail}`;
}

async function callLlmOnce(rawCfg, sysPrompt, contextMessages) {
  const { cfg, resolvedKey } = resolveEffectiveConfig(rawCfg);
  const isOllama = isLocalEndpoint(cfg);
  if (!resolvedKey && !isOllama) {
    throw new Error("还没有检测到可用 API Key 哦！请设置环境变量（如 DEEPSEEK_API_KEY / GEMINI_API_KEY）或在「🔑 API 设置」手动填入 Key ✨");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 75000);

  try {
    const isGeminiNative = cfg.protocol === "gemini" || cfg.provider === "gemini";
    if (isGeminiNative) {
      const endpoint = resolveGeminiEndpoint(cfg.baseUrl, cfg.model);
      const url = `${endpoint}?key=${encodeURIComponent(resolvedKey)}`;
      const contents = contextMessages.map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m.content || "") }]
      }));
      const body = {
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents,
        generationConfig: { temperature: cfg.temperature }
      };
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const txt = await resp.text();
      if (!resp.ok) throw new Error(formatHttpError(resp.status, txt, "Gemini"));
      const data = JSON.parse(txt);
      const parts = data?.candidates?.[0]?.content?.parts || [];
      let reply = "";
      let reasoning = "";
      for (const p of parts) {
        if (p?.thought && p?.text) reasoning += p.text;
        else if (p?.text) reply += p.text;
      }
      if (!reply && !reasoning) throw new Error("Gemini 返回了空内容，可能触发了安全过滤或模型名不对。");
      const um = data?.usageMetadata || {};
      const estIn = estimateTokens([{ content: sysPrompt }, ...contextMessages]);
      const estOut = estimateTokens([{ content: reply + reasoning }]);
      const hasReal = Number.isFinite(Number(um.promptTokenCount)) || Number.isFinite(Number(um.candidatesTokenCount));
      const rawUsage = {
        input: hasReal ? (Number(um.promptTokenCount) || 0) : estIn,
        cached: hasReal ? (Number(um.cachedContentTokenCount) || 0) : 0,
        output: hasReal ? ((Number(um.candidatesTokenCount) || 0) + (Number(um.thoughtsTokenCount) || 0)) : estOut,
        reasoning: hasReal ? (Number(um.thoughtsTokenCount) || 0) : 0,
        total: hasReal ? (Number(um.totalTokenCount) || ((Number(um.promptTokenCount) || 0) + (Number(um.candidatesTokenCount) || 0))) : (estIn + estOut),
        estimated: !hasReal
      };
      const priced = calculateUsageCost(cfg.model, rawUsage, cfg.provider === "ollama");
      return { reply: reply.trim(), reasoning: reasoning.trim(), model: cfg.model, usage: { ...rawUsage, costUsd: priced.costUsd, costCny: priced.costCny } };
    }

    // OpenAI-compatible (DeepSeek, OpenAI, SiliconFlow, Kimi, Qwen, Zhipu, OpenRouter, Ollama, custom relays)
    const endpoint = resolveOpenAiEndpoint(cfg.baseUrl);
    const messages = [
      { role: "system", content: sysPrompt },
      ...contextMessages.map(m => ({ role: m.role, content: String(m.content || "") }))
    ];
    const body = {
      model: cfg.model || "deepseek-chat",
      messages
    };
    if (!/reasoner|^o1|^o3/i.test(body.model)) {
      body.temperature = cfg.temperature;
    }
    const headers = { "Content-Type": "application/json" };
    if (resolvedKey) headers.Authorization = `Bearer ${resolvedKey}`;

    const resp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const txt = await resp.text();
    if (!resp.ok) throw new Error(formatHttpError(resp.status, txt, cfg.provider || "API"));
    const data = JSON.parse(txt);
    const msg = data?.choices?.[0]?.message || {};
    const reply = String(msg.content || "").trim();
    const reasoning = String(msg.reasoning_content || "").trim();
    if (!reply && !reasoning) throw new Error("接口返回了空回复，请检查模型名称是否正确。");
    const u = data?.usage || {};
    const estIn = estimateTokens(messages);
    const estOut = estimateTokens([{ content: reply + reasoning }]);
    const hasReal = Number.isFinite(Number(u.prompt_tokens)) || Number.isFinite(Number(u.completion_tokens));
    const finalModel = data?.model || body.model;
    const rawUsage = {
      input: hasReal ? (Number(u.prompt_tokens) || 0) : estIn,
      cached: hasReal ? (Number(u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0) || 0) : 0,
      output: hasReal ? (Number(u.completion_tokens) || 0) : estOut,
      reasoning: hasReal ? (Number(u.completion_tokens_details?.reasoning_tokens ?? 0) || 0) : 0,
      total: hasReal ? (Number(u.total_tokens) || ((Number(u.prompt_tokens) || 0) + (Number(u.completion_tokens) || 0))) : (estIn + estOut),
      estimated: !hasReal
    };
    const priced = calculateUsageCost(finalModel, rawUsage, cfg.provider === "ollama");
    return { reply, reasoning, model: finalModel, usage: { ...rawUsage, costUsd: priced.costUsd, costCny: priced.costCny } };
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("请求超时（75秒无响应），请检查网络或代理设置。");
    }
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(String(err?.message || err))) {
      throw new Error(`网络连接失败（${err.message}）。如果你在调用 Gemini/OpenAI，请确认已设置 HTTPS_PROXY 或切换 DeepSeek 等国内直连环境变量 API！`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function chatWithPet({ message, petState }) {
  const text = String(message || "").trim();
  if (!text) return { ok: false, error: "消息不能为空哦~" };

  const rawCfg = readApiConfig();
  const { cfg } = resolveEffectiveConfig(rawCfg);
  const hist = readChatHistory();
  const session = getActiveSession(hist);

  // Build context slice: recent (maxContextTurns - 1) pairs + new user message
  const maxPrev = Math.max(0, (cfg.maxContextTurns - 1) * 2);
  const contextMsgs = [
    ...session.messages.slice(-maxPrev).map(m => ({ role: m.role, content: m.content })),
    { role: "user", content: text }
  ];
  const sysPrompt = buildSystemPrompt(cfg, petState);

  try {
    const res = await callLlmOnce(rawCfg, sysPrompt, contextMsgs);
    const now = Date.now();
    session.messages.push({ role: "user", content: text, ts: now });
    session.messages.push({
      role: "assistant",
      content: res.reply,
      reasoning: res.reasoning || "",
      model: res.model || cfg.model,
      usage: res.usage || null,
      ts: Date.now()
    });
    if (res.usage) {
      recordApiUsage(res.model || cfg.model, cfg.provider, res.usage);
    }
    if (session.messages.length === 2 && (session.title === "星光日常对话" || session.title.startsWith("新对话"))) {
      session.title = text.replace(/\s+/g, " ").slice(0, 14) + (text.length > 14 ? "…" : "");
    }
    session.updatedAt = Date.now();
    if (session.messages.length > 120) {
      session.messages = session.messages.slice(-120);
    }
    saveChatHistory(hist);

    const windowMsgs = session.messages.slice(-cfg.maxContextTurns * 2);
    return {
      ok: true,
      reply: res.reply,
      reasoning: res.reasoning || "",
      model: res.model || cfg.model,
      usage: res.usage || null,
      suggestedPose: inferPoseFromReply(res.reply),
      sessionState: {
        activeSessionId: hist.activeSessionId,
        sessions: hist.sessions.map(s => ({ id: s.id, title: s.title, count: s.messages.length, updatedAt: s.updatedAt })),
        messages: session.messages,
        contextTurnsUsed: Math.floor(windowMsgs.length / 2),
        maxContextTurns: cfg.maxContextTurns,
        estimatedTokens: estimateTokens(windowMsgs),
        sessionUsage: summarizeSessionUsage(session)
      }
    };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

export async function testApiConnection(overrideCfg = null) {
  const merged = overrideCfg ? { ...readApiConfig(), ...overrideCfg } : readApiConfig();
  if (overrideCfg?.provider && PROVIDER_PRESETS[overrideCfg.provider] && !overrideCfg.protocol) {
    merged.protocol = PROVIDER_PRESETS[overrideCfg.provider].protocol;
  }
  const { cfg, activeSourceLabel } = resolveEffectiveConfig(merged);
  const t0 = Date.now();
  try {
    const res = await callLlmOnce(merged, "你是一个连通性测试助手，请只回复「连接成功 ✨」。", [
      { role: "user", content: "测试连接" }
    ]);
    return {
      ok: true,
      latencyMs: Date.now() - t0,
      model: res.model || cfg.model,
      source: activeSourceLabel,
      reply: res.reply.slice(0, 80)
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      source: activeSourceLabel,
      error: String(err?.message || err)
    };
  }
}

function resolveOpenAiModelsUrl(baseUrl) {
  let u = String(baseUrl || "https://api.deepseek.com/v1").trim().replace(/\/+$/, "");
  if (u.endsWith("/chat/completions")) u = u.slice(0, -"/chat/completions".length);
  if (u.endsWith("/models")) return u;
  if (u.endsWith("/v1") || u.endsWith("/v1beta") || u.endsWith("/openai") || u.endsWith("/v4")) return `${u}/models`;
  if (/^https?:\/\/[^/]+$/i.test(u)) return `${u}/v1/models`;
  return `${u}/models`;
}

/**
 * Live-fetch ALL available models from the active provider API:
 *   - Gemini native: GET {baseUrl}/models?pageSize=200&key=... (auto-paginated, filters generateContent-capable models)
 *   - OpenAI-compatible (DeepSeek, OpenAI, relays, SiliconFlow, Kimi, Qwen, Zhipu, OpenRouter, Groq, xAI): GET {baseUrl}/models
 *   - Ollama: tries /v1/models and falls back to /api/tags
 */
export async function fetchProviderModels(overrideCfg = null) {
  const merged = overrideCfg ? { ...readApiConfig(), ...overrideCfg } : readApiConfig();
  if (overrideCfg?.provider && PROVIDER_PRESETS[overrideCfg.provider] && !overrideCfg.protocol) {
    merged.protocol = PROVIDER_PRESETS[overrideCfg.provider].protocol;
  }
  const { cfg, resolvedKey, activeSourceLabel } = resolveEffectiveConfig(merged);
  const presetModels = PROVIDER_PRESETS[cfg.provider]?.models || [];
  const isOllama = isLocalEndpoint(cfg);

  if (!resolvedKey && !isOllama) {
    return {
      ok: false,
      models: presetModels,
      total: presetModels.length,
      source: activeSourceLabel,
      error: "还没有可用 API Key，已先显示内置预设模型列表。"
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const isGeminiNative = cfg.protocol === "gemini" || cfg.provider === "gemini";
    let list = [];

    if (isGeminiNative) {
      let base = String(cfg.baseUrl || "https://generativelanguage.googleapis.com/v1beta").trim().replace(/\/+$/, "");
      if (!base.includes("/v1")) base = `${base}/v1beta`;
      let pageToken = "";
      for (let page = 0; page < 4; page++) {
        const qs = new URLSearchParams({ key: resolvedKey, pageSize: "200" });
        if (pageToken) qs.set("pageToken", pageToken);
        const resp = await fetch(`${base}/models?${qs.toString()}`, {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal
        });
        const txt = await resp.text();
        if (!resp.ok) throw new Error(formatHttpError(resp.status, txt, "Gemini"));
        const data = JSON.parse(txt);
        const items = Array.isArray(data?.models) ? data.models : [];
        for (const it of items) {
          const methods = Array.isArray(it?.supportedGenerationMethods) ? it.supportedGenerationMethods : [];
          if (methods.length > 0 && !methods.includes("generateContent")) continue;
          const id = String(it?.name || "").replace(/^models\//, "").trim();
          if (id) list.push(id);
        }
        pageToken = data?.nextPageToken || "";
        if (!pageToken) break;
      }
      // Put newest Gemini chat models first while keeping every single model!
      list = Array.from(new Set(list)).sort((a, b) => {
        const rank = (s) => {
          if (/^gemini-3/i.test(s)) return 0;
          if (/^gemini-2\.5/i.test(s)) return 1;
          if (/^gemini-2\.0/i.test(s)) return 2;
          if (/^gemini-/i.test(s)) return 3;
          if (/^gemma-/i.test(s)) return 4;
          return 5;
        };
        const d = rank(a) - rank(b);
        return d !== 0 ? d : a.localeCompare(b);
      });
    } else {
      const url = resolveOpenAiModelsUrl(cfg.baseUrl);
      const headers = { Accept: "application/json" };
      if (resolvedKey) headers.Authorization = `Bearer ${resolvedKey}`;
      let fetched = false;
      try {
        const resp = await fetch(url, { method: "GET", headers, signal: controller.signal });
        const txt = await resp.text();
        if (resp.ok) {
          const data = JSON.parse(txt);
          const rawArr = Array.isArray(data?.data) ? data.data : (Array.isArray(data?.models) ? data.models : (Array.isArray(data) ? data : []));
          list = rawArr.map(x => (typeof x === "string" ? x : String(x?.id || x?.name || ""))).filter(Boolean);
          fetched = true;
        } else if (!isOllama) {
          throw new Error(formatHttpError(resp.status, txt, cfg.provider || "API"));
        }
      } catch (err) {
        if (!isOllama) throw err;
      }

      // Ollama native fallback: GET http://127.0.0.1:11434/api/tags
      if (!fetched && isOllama) {
        const root = String(cfg.baseUrl || "http://127.0.0.1:11434").replace(/\/v1\/?$/, "").replace(/\/+$/, "");
        const resp = await fetch(`${root}/api/tags`, { method: "GET", signal: controller.signal });
        const txt = await resp.text();
        if (!resp.ok) throw new Error(formatHttpError(resp.status, txt, "Ollama"));
        const data = JSON.parse(txt);
        list = (Array.isArray(data?.models) ? data.models : []).map(x => String(x?.name || x?.model || "")).filter(Boolean);
      }

      list = Array.from(new Set(list)).sort((a, b) => a.localeCompare(b));
    }

    if (list.length === 0) {
      return {
        ok: true,
        models: presetModels,
        total: presetModels.length,
        live: false,
        source: activeSourceLabel,
        message: "接口未返回模型列表，已显示内置完整预设。"
      };
    }
    return {
      ok: true,
      models: list,
      total: list.length,
      live: true,
      source: activeSourceLabel
    };
  } catch (err) {
    return {
      ok: false,
      models: presetModels,
      total: presetModels.length,
      live: false,
      source: activeSourceLabel,
      error: err?.name === "AbortError" ? "拉取模型超时，已显示内置预设模型。" : String(err?.message || err)
    };
  } finally {
    clearTimeout(timer);
  }
}

function formatResetCountdown(isoStr) {
  if (!isoStr) return "";
  const ms = Date.parse(isoStr) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "即将重置";
  const mins = Math.floor(ms / 60000);
  const days = Math.floor(mins / 1440);
  const hrs = Math.floor((mins % 1440) / 60);
  const remMins = mins % 60;
  if (days > 0) return `${days}天${hrs}小时`;
  if (hrs > 0) return `${hrs}小时${remMins}分`;
  return `${Math.max(1, remMins)}分钟`;
}

async function callAntigravityLs(method) {
  const addr = String(process.env.ANTIGRAVITY_LS_ADDRESS || "").trim();
  const csrf = String(process.env.ANTIGRAVITY_CSRF_TOKEN || "").trim();
  if (!addr || !csrf) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const base = /^https?:\/\//i.test(addr) ? addr : `http://${addr}`;
    const resp = await fetch(`${base}/exa.language_server_pb.LanguageServerService/${method}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-codeium-csrf-token": csrf
      },
      body: "{}",
      signal: controller.signal
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch combined telemetry:
 *  1. Antigravity quota & credits (via official env ANTIGRAVITY_LS_ADDRESS + ANTIGRAVITY_CSRF_TOKEN)
 *  2. Active chat session API token usage & cost (USD + CNY)
 *  3. Global cumulative API usage ledger broken down by model
 */
export async function getTelemetry() {
  const hist = readChatHistory();
  const active = getActiveSession(hist);
  const sessionUsage = summarizeSessionUsage(active);
  const globalUsage = readApiUsage();
  const { cfg, activeSourceLabel } = resolveEffectiveConfig(readApiConfig());

  let agy = {
    available: false,
    planName: "",
    promptCredits: null,
    flowCredits: null,
    monthlyPromptCredits: null,
    groups: [],
    note: ""
  };

  if (process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN) {
    const [qRes, uRes] = await Promise.all([
      callAntigravityLs("RetrieveUserQuotaSummary"),
      callAntigravityLs("GetUserStatus")
    ]);
    const root = qRes?.response || qRes;
    if (root && Array.isArray(root.groups)) {
      agy.available = true;
      agy.groups = root.groups.map(g => ({
        name: g.displayName || "Models",
        buckets: (g.buckets || []).map(b => {
          const remFrac = b.remainingFraction !== undefined ? Number(b.remainingFraction) : 0;
          return {
            id: b.bucketId || "",
            window: b.window || b.displayName || "",
            remainingPct: Math.max(0, Math.min(100, Math.round(remFrac * 1000) / 10)),
            resetTime: b.resetTime || "",
            resetIn: formatResetCountdown(b.resetTime)
          };
        })
      }));
    }
    const ps = uRes?.userStatus?.planStatus;
    if (ps) {
      agy.available = true;
      agy.planName = ps.planInfo?.planName || "";
      agy.promptCredits = ps.availablePromptCredits ?? null;
      agy.flowCredits = ps.availableFlowCredits ?? null;
      agy.monthlyPromptCredits = ps.planInfo?.monthlyPromptCredits ?? null;
    }
    if (!agy.available) {
      agy.note = "当前未连接到 Antigravity 额度服务。";
    }
  } else {
    agy.note = "MCP 子进程未接收到 ANTIGRAVITY_LS_ADDRESS（可在对话中查看或使用已安装的观察窗）";
  }

  const byModelList = Object.values(globalUsage.byModel || {}).sort((a, b) => (b.costUsd || 0) - (a.costUsd || 0));
  const snapshot = {
    updatedAt: Date.now(),
    usdToCny: USD_TO_CNY,
    activeApi: {
      provider: cfg.provider,
      model: cfg.model,
      source: activeSourceLabel,
      pricing: getModelPricing(cfg.model, cfg.provider === "ollama")
    },
    antigravity: agy,
    currentSession: {
      id: active.id,
      title: active.title,
      ...sessionUsage
    },
    globalApi: {
      ...globalUsage,
      totalCostCny: Number(((globalUsage.totalCostUsd || 0) * USD_TO_CNY).toFixed(4)),
      byModelList: byModelList.map(m => ({
        ...m,
        costCny: Number(((m.costUsd || 0) * USD_TO_CNY).toFixed(4))
      }))
    }
  };

  try {
    atomicWriteJson(TELEMETRY_SNAPSHOT_FILE, snapshot);
  } catch (_) {}
  return snapshot;
}
