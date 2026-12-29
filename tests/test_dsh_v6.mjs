import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-dsh-data-"));
const tmpMusic = fs.mkdtempSync(path.join(os.tmpdir(), "sgp-dsh-music-"));
process.env.GEMINI_PET_DATA_DIR = tmpData;

const sampleMp3 = Buffer.from("ID30123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
fs.writeFileSync(path.join(tmpMusic, "night_relax.mp3"), sampleMp3);
fs.writeFileSync(
  path.join(tmpData, "pet_state.json"),
  JSON.stringify({
    schemaVersion: 3,
    level: 12,
    coins: 999,
    unlockedOutfits: ["classic", "foxmask"],
    music: { folders: [tmpMusic] },
    stats: { pats: 20, feeds: 5, pokes: 2, jobsDone: 3, coinsEarned: 1500 },
  }),
  "utf8"
);

const dshMod = await import("../dsh/index.mjs");

function createMockCtx() {
  const routes = [];
  const ctx = {
    on: () => () => {},
    effect: (fn) => fn(),
    commands: { register: () => () => {} },
    tools: { register: () => () => {} },
    skills: { register: () => () => {} },
    webServer: {
      register: (r) => {
        routes.push(r);
        return () => {};
      },
    },
  };
  dshMod.apply(ctx, { enabled: true });
  return routes;
}

async function invokeRoute(routes, urlPath, method = "GET", headers = {}, bodyObj = null) {
  const pathname = urlPath.split("?")[0];
  const r = routes.find((x) => (x.kind === "exact" ? x.path === pathname : pathname.startsWith(x.path)));
  assert.ok(r, `Route not registered: ${pathname}`);

  const rawBody = bodyObj ? Buffer.from(JSON.stringify(bodyObj), "utf8") : Buffer.alloc(0);
  const listeners = {};
  const req = {
    method,
    url: urlPath,
    headers,
    on(ev, fn) {
      (listeners[ev] ||= []).push(fn);
      if (ev === "end") {
        queueMicrotask(() => {
          if (rawBody.length) (listeners.data || []).forEach((cb) => cb(rawBody));
          (listeners.end || []).forEach((cb) => cb());
        });
      }
      return req;
    },
    [Symbol.asyncIterator]: async function* () {
      if (rawBody.length) yield rawBody;
    },
  };

  let statusCode = 200;
  const resHeaders = {};
  const chunks = [];
  let resolveDone;
  const done = new Promise((res) => (resolveDone = res));
  const res = {
    writeHead(code, hdrs = {}) {
      statusCode = code;
      Object.assign(resHeaders, hdrs);
    },
    setHeader(k, v) {
      resHeaders[k.toLowerCase()] = v;
    },
    write(chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    },
    end(chunk) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      resolveDone();
    },
    on() {},
    once() {},
    emit() {},
  };

  const ret = r.handler(req, res);
  if (ret && typeof ret.then === "function") await ret;
  await done;
  return { statusCode, headers: resHeaders, body: Buffer.concat(chunks) };
}

test("DSH host v6 serves music list, Range 206 streaming, 403 on path traversal, live-context, gacha, and checkin", async () => {
  const routes = createMockCtx();

  const listRes = await invokeRoute(routes, "/gemini-pet/api/music/list", "GET");
  assert.equal(listRes.statusCode, 200);
  const lib = JSON.parse(listRes.body.toString("utf8"));
  assert.equal(lib.tracks.length, 1);
  const trackId = lib.tracks[0].id;

  // Range 206 test
  const streamRes = await invokeRoute(routes, `/gemini-pet/api/music/stream?id=${trackId}`, "GET", { range: "bytes=0-15" });
  assert.equal(streamRes.statusCode, 206);
  assert.equal(streamRes.body.length, 16);
  assert.equal(streamRes.body.toString("utf8"), sampleMp3.subarray(0, 16).toString("utf8"));

  // Path traversal 403 test
  const badRes = await invokeRoute(routes, "/gemini-pet/api/music/stream?id=../../etc/passwd", "GET");
  assert.equal(badRes.statusCode, 403);

  // Live context + dsh-live (no undefined title)
  const lcRes = await invokeRoute(routes, "/gemini-pet/api/live-context?nosensor=1", "GET");
  assert.equal(lcRes.statusCode, 200);
  const lc = JSON.parse(lcRes.body.toString("utf8"));
  assert.equal(typeof lc.musicPlaying, "boolean");

  const dshLiveRes = await invokeRoute(routes, "/gemini-pet/api/dsh-live", "GET");
  assert.equal(dshLiveRes.statusCode, 200);
  const dl = JSON.parse(dshLiveRes.body.toString("utf8"));
  assert.equal(dl.state.level, 12);
  assert.ok(dl.state.levelTitle && !dl.state.levelTitle.includes("undefined"));

  // Gacha & Check-in
  const gRes = await invokeRoute(routes, "/gemini-pet/api/gacha", "POST", {}, {});
  assert.equal(JSON.parse(gRes.body.toString("utf8")).ok, true);
  const cRes = await invokeRoute(routes, "/gemini-pet/api/checkin", "POST", {}, {});
  assert.equal(JSON.parse(cRes.body.toString("utf8")).ok, true);

  // Finding #2: /music/control MUST reject arbitrary client-supplied filePath and unvalidated play ops
  const badCtrl = await invokeRoute(routes, "/gemini-pet/api/music/control", "POST", {}, {
    op: "play",
    filePath: "C:\\Windows\\System32\\evil.mp3",
    trackId: "../../evil",
  });
  assert.equal(badCtrl.statusCode, 403, "Unvalidated /music/control play must return 403");

  // Finding #4: Lv.12 user patting in DSH with enough XP must advance to Lv.13 (not stuck at Lv.12!)
  const curSave = JSON.parse(fs.readFileSync(path.join(tmpData, "pet_state.json"), "utf8"));
  curSave.level = 12;
  curSave.xp = 460; // xpNeeded(12) = 80 + 11*35 = 465, +8 from pat -> Lv.13!
  fs.writeFileSync(path.join(tmpData, "pet_state.json"), JSON.stringify(curSave), "utf8");
  const patRes = await invokeRoute(routes, "/gemini-pet/api/pat", "POST", {}, {});
  const patData = JSON.parse(patRes.body.toString("utf8"));
  assert.equal(patData.state.level, 13, `Expected DSH pat to level up Lv.12 -> Lv.13, got Lv.${patData.state.level}`);

  // Finding #3: dsh/index.mjs must import ensureDataDir so emitPanelSignal writes dsh_panel_signal.json
  const dshIndexSrc = fs.readFileSync(path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/dsh/index.mjs"), "utf8");
  assert.ok(dshIndexSrc.includes("ensureDataDir"), "dsh/index.mjs must import ensureDataDir");
});

test("v6 hygiene: floating-pet preserves v4 fieldTimestamps & gemini_pet.html uses local calendar todayStr", () => {
  // Finding #6: floating-pet.pyw must preserve preferences & music fieldTimestamps
  const fpSrc = fs.readFileSync(path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/bin/floating-pet.pyw"), "utf8");
  assert.ok(fpSrc.includes('"preferences": 0') && fpSrc.includes('"music": 0'), "floating-pet.pyw must preserve preferences & music fieldTimestamps");

  // Finding #8: gemini_pet.html todayStr() must use local calendar date (not UTC toISOString)
  const htmlSrc = fs.readFileSync(path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/app/pet-mcp-app.html"), "utf8");
  assert.ok(!htmlSrc.includes('const todayStr = () => new Date().toISOString().slice(0, 10)'), "todayStr() must use local date, not UTC toISOString()");
});

test("dsh/client.js parses cleanly and declares ASSET_VER >= 600, 8 music dances, and persistent postMessage audio bridge", () => {
  const clientPath = path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/dsh/client.js");
  execFileSync(process.execPath, ["--check", clientPath]);
  const src = fs.readFileSync(clientPath, "utf8");
  const m = src.match(/ASSET_VER\s*=\s*"(\d+)"/);
  assert.ok(m && Number(m[1]) >= 604, "ASSET_VER should be >= 604");
  assert.ok(src.includes("MUSIC_DANCE_ROUTINES") && src.includes("music_glow"), "Missing 8-routine music dance engine");
  assert.ok(src.includes("smartDshMusicControl") && src.includes("dshMusicTracks"), "DSH pet popover must support direct music track switching");
  assert.ok(src.includes("2147483500"), "DSH right-click settings menu must render at top-layer z-index strictly above the pet");
  assert.ok(!/\bt\s*\*\s*bps\s*\*\s*Math\.PI/.test(src), "dsh/client.js must accumulate music phase with dt, never t * bps!");
  assert.ok(src.includes("sgp:music-cmd"), "Missing sgp:music-cmd listener");
  assert.ok(src.includes("sgp:music-state"), "Missing sgp:music-state broadcaster");

  const htmlSrc = fs.readFileSync(path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/app/pet-mcp-app.html"), "utf8");
  assert.ok(!/\bt\s*\*\s*bps\s*\*\s*Math\.PI/.test(htmlSrc), "pet-mcp-app.html must accumulate music phase with dt, never t * bps!");
});

function loadDshClientWithStrictHooks({ initialHidden = false } = {}) {
  const clientPath = path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/dsh/client.js");
  const code = fs.readFileSync(clientPath, "utf8");

  let currentComp = null;
  const states = new Map();
  const ensure = (comp) => {
    if (!states.has(comp)) states.set(comp, { hooks: [], hookIdx: 0, mounted: false, effects: [] });
    return states.get(comp);
  };
  const nextHook = (kind, init) => {
    const st = ensure(currentComp);
    const i = st.hookIdx++;
    if (!st.mounted) {
      const entry = { kind, val: typeof init === "function" ? init() : init };
      st.hooks.push(entry);
      return [entry, i, st];
    }
    if (i >= st.hooks.length) {
      throw new Error(`React Error #310: Rendered more hooks than during the previous render (hook #${i} kind=${kind}, prev=${st.hooks.length})`);
    }
    if (st.hooks[i].kind !== kind) {
      throw new Error(`React Error #310: Hook order mismatch at #${i}: expected ${st.hooks[i].kind}, got ${kind}`);
    }
    return [st.hooks[i], i, st];
  };
  const React = {
    Fragment: Symbol("Fragment"),
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: (init) => {
      const [entry] = nextHook("useState", () => (typeof init === "function" ? init() : init));
      const setter = (v) => {
        entry.val = typeof v === "function" ? v(entry.val) : v;
      };
      return [entry.val, setter];
    },
    useRef: (init) => {
      const [entry] = nextHook("useRef", () => ({ current: init }));
      return entry.val;
    },
    useCallback: (fn) => {
      const [entry] = nextHook("useCallback", () => fn);
      entry.val = fn;
      return entry.val;
    },
    useEffect: (fn) => {
      const [, , st] = nextHook("useEffect", () => ({ fn }));
      st.effects.push(fn);
    },
  };
  const render = (Comp, props = {}) => {
    const st = ensure(Comp);
    st.hookIdx = 0;
    st.effects = [];
    currentComp = Comp;
    const tree = Comp(props);
    if (st.mounted && st.hookIdx < st.hooks.length) {
      throw new Error(`React Error #300: Rendered fewer hooks than expected (ran ${st.hookIdx}, expected ${st.hooks.length})`);
    }
    st.mounted = true;
    currentComp = null;
    return { tree, effects: st.effects };
  };

  const listeners = new Map();
  const ls = new Map();
  if (initialHidden) ls.set("dsh-starlight-gemini-pet:hidden", "1");
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    removeEventListener: () => {},
    dispatchEvent: (ev) => {
      for (const fn of listeners.get(ev.type) || []) fn(ev);
    },
    postMessage: (data) => {
      for (const fn of listeners.get("message") || []) fn({ data });
    },
    __ModuleLoader__: {
      load: ({ factory }) => {
        win.__mod = factory((id) => (id === "react" ? React : null));
      },
    },
  };
  const ctx = vm.createContext({
    window: win,
    document: { body: {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)) },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    performance: { now: () => 1000 },
    CustomEvent: class {
      constructor(type, init) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ level: 19, tracks: [] }) }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    console,
  });
  vm.runInContext(code, ctx);
  const slots = new Map();
  win.__mod.apply({
    slots: {
      inject: (_name, gen) => {
        for (const _ of gen()) {
          // register slot entries
        }
      },
      register: (meta, Comp) => {
        slots.set(meta.name + ":" + (meta.id || meta.key), Comp);
        return meta;
      },
    },
  });
  return { slots, render, ls, win };
}

function findInTree(node, pred) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findInTree(n, pred);
      if (hit) return hit;
    }
    return null;
  }
  if (pred(node)) return node;
  return findInTree(node.children, pred);
}

test("DSH GeminiPetOverlay keeps identical hook count across hidden=true -> false toggle via header button", () => {
  const { slots, render, ls } = loadDshClientWithStrictHooks({ initialHidden: true });
  const Overlay = slots.get("shell.overlay:starlight-gemini-pet");
  const HeaderBtn = slots.get("conversation.session.header.utilities:starlight-gemini-pet-btn");
  assert.ok(Overlay && HeaderBtn);

  const r1 = render(Overlay);
  for (const eff of r1.effects) eff();

  // Clicking header button when hidden=true must NOT throw React Error #310 and must open the /gemini-pet/app modal
  const btn = findInTree(render(HeaderBtn).tree, (n) => n.type === "button");
  btn.props.onClick();
  const r2 = render(Overlay);
  const iframe = findInTree(r2.tree, (n) => n.type === "iframe" && n.props?.src === "/gemini-pet/app");
  assert.ok(iframe, "Clicking header button must open the /gemini-pet/app panel iframe");
  assert.equal(ls.get("dsh-starlight-gemini-pet:hidden"), "0", "Unhiding via header button must clear hidden localStorage flag");
});

test("DSH GeminiPetHeaderButton still opens fallback panel modal even if shell.overlay is not mounted", () => {
  const { slots, render } = loadDshClientWithStrictHooks({ initialHidden: false });
  const HeaderBtn = slots.get("conversation.session.header.utilities:starlight-gemini-pet-btn");
  assert.ok(HeaderBtn);

  const btn1 = findInTree(render(HeaderBtn).tree, (n) => n.type === "button");
  btn1.props.onClick();
  const afterTree = render(HeaderBtn).tree;
  const iframe = findInTree(afterTree, (n) => n.type === "iframe" && n.props?.src === "/gemini-pet/app");
  assert.ok(iframe, "Header button must render fallback /gemini-pet/app modal when overlay is unmounted");
});

test("DSH client music popover uses playTrack/play consistently and supports warm_fire ambient preset", () => {
  const src = fs.readFileSync(path.resolve("e:/gemini ai/协作/starlight-gemini-pet-plugin/dsh/client.js"), "utf8");
  assert.ok(/cmd\s*===\s*"playTrack"\s*\|\|\s*cmd\s*===\s*"play"/.test(src) || !src.includes('cmd: "play"'), "Music popover must match onMessage playTrack handler");
  assert.ok(src.includes('preset === "warm_fire"'), "startAmbient must handle warm_fire preset used by 🔥篝火 button");
});

test.after(() => {
  for (const d of [tmpData, tmpMusic]) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) {}
  }
});
