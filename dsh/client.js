/**
 * Starlight Gemini Pet v5.2 — DeepSeek Harness (DSH) Native Companion & In-Chat Interactive Card
 *
 * Mounts in FIVE official DSH UI slots so the full 2-column interactive card (Screenshot 2 style!)
 * ALWAYS opens reliably both inline in chat AND as a top-layer portal modal:
 * 0. `conversation.session.header.utilities` (`starlight-gemini-pet-btn`):
 *    Permanent `🦊 Gemini娘 Lv.X` button in the conversation header.
 * 1. `conversation.chat.commandview` (`key: "gemini-pet"`):
 *    Typing `/gemini-pet` embeds the full 2-column interactive pet card directly INLINE in chat.
 * 2. `tool.call.toolview` (`key: "gemini_pet_open"`):
 *    When the AI calls `gemini_pet_open`, replaces the tool row with the full inline interactive card.
 * 3. `conversation.chat.turnTail` (`id: "starlight-gemini-pet-turn-card"`):
 *    Even when DSH auto-collapses finished tool calls ("已完成，用时 XX 秒 v"), renders the full
 *    2-column interactive pet card directly BELOW the assistant reply bubble (NEVER hidden!).
 * 4. `shell.overlay` (`id: "starlight-gemini-pet"`):
 *    Crisp HiDPI companion with 60fps 2nd-order spring physics, rich multi-phase interaction animations
 *    (pat/RPS/magic/sing & dance), and an autonomous Patrol AI state machine that works in BOTH
 *    composer-docked AND free-floating modes!
 */
;(function () {
  "use strict";

  window.__ModuleLoader__.load({
    id: "dsh-starlight-gemini-pet",
    factory: function (require) {
      const React = require("react");
      const ReactDOM = (function () {
        try {
          if (typeof require === "function") return require("react-dom");
        } catch (_) {}
        return typeof window !== "undefined" ? window.ReactDOM || null : null;
      })();
      const h = React.createElement;
      const { useState, useEffect, useRef, useCallback } = React;

      const POS_KEY = "dsh-starlight-gemini-pet:pos";
      const COMP_OFF_KEY = "dsh-starlight-gemini-pet:composerOffsetX";
      const DOCK_KEY = "dsh-starlight-gemini-pet:dockMode"; // "composer" | "free"
      const SIZE_KEY = "dsh-starlight-gemini-pet:size";
      const HIDDEN_KEY = "dsh-starlight-gemini-pet:hidden";
      const HANDLED_TS_KEY = "dsh-starlight-gemini-pet:lastPanelAt";
      const ASSET_VER = "605";
      const MUSIC_DANCE_ROUTINES = [
        { id: "head_nod", name: "🎧 踩点轻点头", pose: "music", tier: "groove", fx: ["♪", "♫"] },
        { id: "sway_groove", name: "🎶 微醺左右摇摆", pose: "music_chill", tier: "calm", fx: ["♫", "✨"] },
        { id: "side_step", name: "💃 节拍左右滑步", pose: "music", tier: "groove", fx: ["♪", "✦", "★"] },
        { id: "hop_bounce", name: "⚡ 蹦迪欢快双连跳", pose: "music_glow", tier: "hype", fx: ["★", "♪", "✨"] },
        { id: "glow_cheer", name: "🪄 双色荧光棒打 Call", pose: "music_glow", tier: "hype", fx: ["✦", "♡", "♫"] },
        { id: "idol_spin", name: "🌟 偶像星光转圈", pose: "music_sing", tier: "hype", fx: ["✨", "⭐", "♪"] },
        { id: "chorus_sing", name: "🎤 副歌陶醉开麦", pose: "music_sing", tier: "groove", fx: ["♪", "♫", "♡"] },
        { id: "chill_float", name: "☁️ 治愈漂浮轻晃", pose: "music_chill", tier: "calm", fx: ["♬", "✨", "✧"] },
      ];
      function pickNextMusicDance(currentId, energy, isAmbient) {
        const calmIds = new Set(["chill_float", "sway_groove", "head_nod", "chorus_sing"]);
        const hypeIds = new Set(["glow_cheer", "hop_bounce", "idol_spin", "chorus_sing", "side_step"]);
        let pool = MUSIC_DANCE_ROUTINES;
        if (isAmbient || energy < 0.16) pool = MUSIC_DANCE_ROUTINES.filter((r) => calmIds.has(r.id));
        else if (energy >= 0.45) pool = MUSIC_DANCE_ROUTINES.filter((r) => hypeIds.has(r.id));
        const filtered = pool.filter((r) => r.id !== currentId);
        const src = filtered.length ? filtered : MUSIC_DANCE_ROUTINES.filter((r) => r.id !== currentId);
        return src[Math.floor(Math.random() * src.length)] || MUSIC_DANCE_ROUTINES[0];
      }
      const SIZES = [
        { label: "小 (104px)", val: 104 },
        { label: "中 (136px)", val: 136 },
        { label: "大 (176px)", val: 176 },
        { label: "特大 (220px)", val: 220 },
      ];

      // Shared module-level store for turns where `gemini_pet_open` was invoked
      const openedPanelTurns = new Set();
      function syncOpenedTurns(arr) {
        if (!Array.isArray(arr)) return;
        let changed = false;
        for (const t of arr) {
          const k = String(t);
          if (k && !openedPanelTurns.has(k)) {
            openedPanelTurns.add(k);
            changed = true;
          }
        }
        if (changed && typeof window !== "undefined") {
          try {
            window.dispatchEvent(new CustomEvent("sgp:panel-turns"));
          } catch (_) {}
        }
      }

      function readStoredPos() {
        try {
          const raw = localStorage.getItem(POS_KEY);
          if (raw) {
            const p = JSON.parse(raw);
            if (typeof p.x === "number" && typeof p.y === "number") return p;
          }
        } catch (_) {}
        return {
          x: Math.max(24, (typeof window !== "undefined" ? window.innerWidth : 1280) - 310),
          y: Math.max(80, (typeof window !== "undefined" ? window.innerHeight : 800) - 210),
        };
      }

      function readStoredDock() {
        try {
          const v = localStorage.getItem(DOCK_KEY);
          if (v === "free" || v === "composer") return v;
        } catch (_) {}
        return "composer";
      }

      function readComposerOffsetX() {
        try {
          const v = Number(localStorage.getItem(COMP_OFF_KEY));
          if (Number.isFinite(v)) return v;
        } catch (_) {}
        return 18;
      }

      function findComposerRect() {
        if (typeof document === "undefined") return null;
        const candidates = [
          document.querySelector("[data-composer-card]"),
          document.querySelector("[data-composer-seat]"),
          document.querySelector("[data-composer-input]")?.closest("[data-composer-card], [data-composer-seat], form, div"),
          document.querySelector("textarea[placeholder*='指令'], textarea[placeholder*='消息']")?.closest("form, div"),
        ];
        for (const el of candidates) {
          if (!el || !el.getBoundingClientRect) continue;
          const r = el.getBoundingClientRect();
          if (r.width >= 180 && r.height >= 28 && r.bottom > 0 && r.top < window.innerHeight) {
            return r;
          }
        }
        return null;
      }

      function spriteUrl(style, pose) {
        const folder = style === "pixel" ? "sprites_pixel" : "sprites";
        return `/gemini-pet/assets/${folder}/${pose}_hi.png?v=${ASSET_VER}`;
      }

      function outfitUrl(style, outfit) {
        const folder = style === "pixel" ? "outfits_pixel" : "outfits";
        return `/gemini-pet/assets/${folder}/${outfit}_hi.png?v=${ASSET_VER}`;
      }

      function renderPortal(el) {
        if (!el) return null;
        if (ReactDOM && typeof ReactDOM.createPortal === "function" && typeof document !== "undefined" && document.body) {
          return ReactDOM.createPortal(el, document.body);
        }
        return el;
      }

      /**
       * Reusable Full 2-Column Interactive Card (identical to Antigravity Screenshot 2!)
       * Embedded directly inside DSH chat via commandview, toolview, and turnTail.
       */
      function GeminiPetInlineCard(props) {
        const title = props?.title || "🦊 Starlight Gemini 娘 · 对话内嵌互动卡片（与 Antigravity 全局存档互通）";
        const onDismiss = props?.onDismiss || null;
        const [collapsed, setCollapsed] = useState(false);
        const [styleMode, setStyleMode] = useState("original");

        useEffect(() => {
          fetch("/gemini-pet/api/state", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((st) => {
              if (st?.spriteStyle) setStyleMode(st.spriteStyle);
            })
            .catch(() => {});
        }, []);

        const toggleStyle = async () => {
          const next = styleMode === "pixel" ? "original" : "pixel";
          setStyleMode(next);
          try {
            await fetch("/gemini-pet/api/style", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ spriteStyle: next }),
            });
          } catch (_) {}
        };

        return h(
          "div",
          {
            style: {
              width: "100%",
              maxWidth: "820px",
              borderRadius: "18px",
              overflow: "hidden",
              background: "#FAF6FA",
              border: "1.5px dashed rgba(139, 92, 246, 0.38)",
              boxShadow: "0 10px 28px rgba(76, 29, 149, 0.14)",
              margin: "8px 0",
            },
          },
          h(
            "div",
            {
              style: {
                height: "36px",
                padding: "0 12px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                background: "linear-gradient(90deg, #F5EEFF, #FFF7FB)",
                borderBottom: collapsed ? "none" : "1px dashed rgba(139, 92, 246, 0.28)",
                color: "#3B2866",
                fontSize: "12.5px",
                fontWeight: 600,
              },
            },
            h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, title),
            h(
              "div",
              { style: { display: "flex", gap: "6px", alignItems: "center", flexShrink: 0 } },
              h(
                "button",
                {
                  type: "button",
                  onClick: toggleStyle,
                  style: {
                    border: "1px solid rgba(124,58,237,0.3)",
                    background: styleMode === "pixel" ? "#5B21B6" : "#fff",
                    color: styleMode === "pixel" ? "#fff" : "#5B21B6",
                    borderRadius: "8px",
                    padding: "2px 8px",
                    fontSize: "11.5px",
                    cursor: "pointer",
                  },
                },
                styleMode === "pixel" ? "👾 HD体素风" : "✨ 2K高清原版"
              ),
              h(
                "button",
                {
                  type: "button",
                  onClick: () => setCollapsed((v) => !v),
                  style: {
                    border: "none",
                    background: "rgba(124, 58, 237, 0.12)",
                    color: "#4C1D95",
                    borderRadius: "8px",
                    padding: "2px 8px",
                    fontSize: "11.5px",
                    cursor: "pointer",
                  },
                },
                collapsed ? "展开" : "收起"
              ),
              onDismiss
                ? h(
                    "button",
                    {
                      type: "button",
                      onClick: onDismiss,
                      title: "隐藏本条卡片",
                      style: {
                        border: "none",
                        background: "rgba(124, 58, 237, 0.12)",
                        color: "#4C1D95",
                        borderRadius: "8px",
                        width: "22px",
                        height: "22px",
                        cursor: "pointer",
                        fontWeight: 700,
                      },
                    },
                    "×"
                  )
                : null
            )
          ),
          collapsed
            ? null
            : h("iframe", {
                src: "/gemini-pet/app",
                title: "Starlight Gemini Pet Inline",
                style: {
                  width: "100%",
                  height: "468px",
                  border: "none",
                  display: "block",
                  background: "#FAF6FA",
                },
              })
        );
      }

      /**
       * Slot 0: `conversation.session.header.utilities`
       * Always-visible one-click `🦊 Gemini娘` button right in DSH's top conversation bar!
       */
      function GeminiPetHeaderButton() {
        const [lv, setLv] = useState(null);
        const [fallbackOpen, setFallbackOpen] = useState(false);
        useEffect(() => {
          fetch("/gemini-pet/api/state", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((st) => {
              if (st && typeof st.level === "number") setLv(st.level);
            })
            .catch(() => {});
        }, []);
        useEffect(() => {
          if (!fallbackOpen) return;
          const onKey = (e) => {
            if (e.key === "Escape") setFallbackOpen(false);
          };
          window.addEventListener("keydown", onKey);
          return () => window.removeEventListener("keydown", onKey);
        }, [fallbackOpen]);
        const fallbackModal = fallbackOpen
          ? renderPortal(
              h(
                "div",
                {
                  onClick: () => setFallbackOpen(false),
                  style: {
                    position: "fixed",
                    inset: 0,
                    zIndex: 2147483000,
                    background: "rgba(22, 16, 40, 0.36)",
                    backdropFilter: "blur(6px)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "16px",
                  },
                },
                h(
                  "div",
                  {
                    onClick: (e) => e.stopPropagation(),
                    style: {
                      width: "min(820px, 96vw)",
                      height: "min(504px, 90vh)",
                      background: "#FAF6FA",
                      borderRadius: "20px",
                      boxShadow: "0 24px 64px rgba(45, 27, 94, 0.32), 0 0 0 1px rgba(139, 92, 246, 0.25)",
                      display: "flex",
                      flexDirection: "column",
                      overflow: "hidden",
                    },
                  },
                  h(
                    "div",
                    {
                      style: {
                        height: "36px",
                        padding: "0 14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        background: "linear-gradient(90deg, #F5EEFF, #FFF7FB)",
                        borderBottom: "1px dashed rgba(139, 92, 246, 0.28)",
                        color: "#3B2866",
                        fontSize: "12.5px",
                        fontWeight: 600,
                      },
                    },
                    h("span", null, `✨ Starlight Gemini 娘${lv ? ` · Lv.${lv}` : ""}`),
                    h(
                      "button",
                      {
                        type: "button",
                        onClick: () => setFallbackOpen(false),
                        style: {
                          border: "none",
                          background: "rgba(124, 58, 237, 0.12)",
                          color: "#4C1D95",
                          borderRadius: "8px",
                          width: "24px",
                          height: "24px",
                          cursor: "pointer",
                          fontWeight: 700,
                        },
                      },
                      "×"
                    )
                  ),
                  h("iframe", {
                    src: "/gemini-pet/app",
                    title: "Starlight Gemini Pet",
                    style: { width: "100%", flex: 1, border: "none", background: "#FAF6FA" },
                  })
                )
              )
            )
          : null;
        return h(
          React.Fragment,
          null,
          h(
            "button",
            {
              type: "button",
              title: "打开 / 收起星芒 Gemini 娘完整互动面板（也支持发送 /gemini-pet 直接内嵌对话）",
              onClick: () => {
                const detail = { handled: false };
                try {
                  window.dispatchEvent(new CustomEvent("sgp:toggle-panel", { detail }));
                } catch (_) {}
                if (!detail.handled) {
                  setFallbackOpen((v) => !v);
                }
              },
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                height: "28px",
                padding: "0 9px",
                borderRadius: "8px",
                border: "1px solid rgba(139, 92, 246, 0.34)",
                background: "rgba(139, 92, 246, 0.12)",
                color: "inherit",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
              },
            },
            h("span", null, "🦊"),
            h("span", null, lv ? `Gemini娘 Lv.${lv}` : "Gemini娘")
          ),
          fallbackModal
        );
      }

      /**
       * Slot 1: `conversation.chat.commandview` (key: "gemini-pet")
       */
      function GeminiPetCommandCard(props) {
        const outcome = props?.node?.outcome;
        if (outcome && outcome.kind === "error") {
          return h(
            "div",
            {
              style: {
                padding: "10px 14px",
                borderRadius: "14px",
                background: "rgba(254, 242, 242, 0.9)",
                border: "1px solid rgba(220, 38, 38, 0.3)",
                color: "#991B1B",
                fontSize: "13px",
              },
            },
            outcome.text || "打开 Gemini 娘失败"
          );
        }
        const rawText = String(outcome?.text || "");
        const isInlineCmd = !outcome || rawText.startsWith("INLINE_PET|") || rawText.includes("内嵌");
        if (!isInlineCmd) {
          return h(
            "div",
            {
              style: {
                padding: "10px 14px",
                borderRadius: "14px",
                background: "linear-gradient(90deg, rgba(245,238,255,0.95), rgba(255,247,251,0.95))",
                border: "1px dashed rgba(139, 92, 246, 0.35)",
                color: "#3B2866",
                fontSize: "13px",
                fontWeight: 500,
              },
            },
            rawText
          );
        }
        return h(GeminiPetInlineCard, null);
      }

      /**
       * Slot 2: `tool.call.toolview` (key: "gemini_pet_open")
       * Whenever AI calls `gemini_pet_open`, replaces the generic tool row with our full inline pet card!
       */
      function GeminiPetToolCard(props) {
        const args = props?.block?.call?.arguments || props?.block?.arguments || {};
        const mode = args?.mode || "panel";
        if (mode === "floating" || mode === "hide_floating") {
          return h(
            "div",
            {
              style: {
                padding: "8px 12px",
                borderRadius: "12px",
                background: "rgba(245, 238, 255, 0.92)",
                border: "1px dashed rgba(139, 92, 246, 0.35)",
                color: "#3B2866",
                fontSize: "12.5px",
                fontWeight: 600,
              },
            },
            mode === "floating" ? "🖥️ 已唤出独立桌面透明悬浮宠 ✨" : "👁️ 已暂时隐藏独立桌面悬浮宠"
          );
        }
        return h(GeminiPetInlineCard, {
          title: "🦊 Starlight Gemini 娘 · 完整互动面板（内嵌于当前对话）",
        });
      }

      /**
       * Slot 3: `conversation.chat.turnTail` (id: "starlight-gemini-pet-turn-card")
       * Because DSH collapses finished tool calls inside "已完成，用时 XX 秒 v", turnTail stays
       * ALWAYS VISIBLE right below the assistant's reply bubble!
       */
      function GeminiPetTurnTailCard(props) {
        const turnKey = props?.turn !== undefined && props?.turn !== null ? String(props.turn) : "";
        const [visible, setVisible] = useState(() => Boolean(turnKey && openedPanelTurns.has(turnKey)));
        const [dismissed, setDismissed] = useState(false);

        useEffect(() => {
          if (!turnKey) return;
          const check = () => {
            if (openedPanelTurns.has(turnKey)) setVisible(true);
          };
          check();
          window.addEventListener("sgp:panel-turns", check);
          return () => window.removeEventListener("sgp:panel-turns", check);
        }, [turnKey]);

        if (!visible || dismissed) return null;
        return h(GeminiPetInlineCard, {
          title: "🦊 Starlight Gemini 娘 · 完整互动面板（与 Antigravity 存档同步）",
          onDismiss: () => setDismissed(true),
        });
      }

      /**
       * Slot 4: `shell.overlay` (id: "starlight-gemini-pet")
       * Crisp HiDPI companion + 60fps spring physics + autonomous Patrol AI + top-layer portal modal
       */
      function GeminiPetOverlay() {
        const [data, setData] = useState(null);
        const [panelOpen, setPanelOpen] = useState(false);
        const [menuOpen, setMenuOpen] = useState(false);
        const [menuAnchorPt, setMenuAnchorPt] = useState({ x: 120, y: 120 });
        const [dockMode, setDockMode] = useState(readStoredDock);
        const [composerOffsetX, setComposerOffsetX] = useState(readComposerOffsetX);
        const [composerRect, setComposerRect] = useState(null);
        const [hidden, setHidden] = useState(() => {
          try {
            return localStorage.getItem(HIDDEN_KEY) === "1";
          } catch (_) {
            return false;
          }
        });
        const [size, setSize] = useState(() => {
          try {
            const n = Number(localStorage.getItem(SIZE_KEY));
            return n >= 88 && n <= 260 ? n : 136;
          } catch (_) {
            return 136;
          }
        });
        const [pos, setPos] = useState(readStoredPos);
        const [fxItems, setFxItems] = useState([]);
        const [localBubble, setLocalBubble] = useState("");
        const [localPose, setLocalPose] = useState("");
        const [hovered, setHovered] = useState(false);
        const [patrol, setPatrol] = useState(false);
        const [subPop, setSubPop] = useState(""); // "" | "actions" | "music"
        const [musicHud, setMusicHud] = useState({ playing: false, trackName: "", ambientPreset: "off", source: "" });
        const [dshMusicTracks, setDshMusicTracks] = useState([]);
        const [dancePose, setDancePose] = useState("music");
        const [danceName, setDanceName] = useState(MUSIC_DANCE_ROUTINES[0].name);
        const musicDanceRef = useRef({ routine: MUSIC_DANCE_ROUTINES[0], elapsed: 0, dur: 6.0, phase: 0, smoothBpm: 108, hopCd: 0, stepDir: 1, swayX: 0 });
        const liveCtxRef = useRef({ musicPlaying: false, audioPeak: 0, beatPulse: 0, beatBpmEst: 108, trackTitle: "", sceneCategory: "other", afkSec: 0 });
        const hostAudioRef = useRef({
          audio: null, ac: null, analyser: null, data: null, srcNode: null,
          queue: [], idx: -1, playMode: "list", volume: 0.7,
          trackId: "", trackName: "", playing: false, paused: false,
          ambientPreset: "off", ambientTimer: null, ambientNoise: null, ambientGain: null,
          lastBeatPulse: 0,
        });
        const idleRef = useRef({ name: "", start: 0, until: 0, nextAt: performance.now() / 1000 + 8, lastName: "", fxSent: false, noteAccum: 0, lastTrack: "" });

        // Live refs for smooth 60fps animation & patrol state machine without React render lag
        const spriteWrapRef = useRef(null);
        const containerRef = useRef(null);
        const lastPanelSeqRef = useRef(null);
        const dragRef = useRef(null);
        const movedRef = useRef(false);
        const bubbleTimerRef = useRef(null);
        const localPoseTimerRef = useRef(null);
        const dockModeRef = useRef(dockMode);
        const composerRectRef = useRef(composerRect);
        const sizeRef = useRef(size);
        const patrolRef = useRef(patrol);
        const composerOffRef = useRef(composerOffsetX);
        const posRef = useRef(pos);
        const renderXYRef = useRef({ x: pos.x, y: pos.y });
        const localStyleLockRef = useRef({ style: "", until: 0 });
        const activityRef = useRef("idle");

        // Spring physics & smooth patrol AI state
        const physRef = useRef({
          sx: 1, sy: 1, sxV: 0, syV: 0,
          rot: 0, rotV: 0,
          jumpY: 0, jumpVy: 0,
          bob: 0,
          facing: 1, visualFacing: 1,
          animMode: "", animStart: 0, animUntil: 0, animFxAccum: 0,
          pDir: 1, pState: "walk", pStateStart: 0, pStateUntil: 0, pPhase: 0, pStepFx: 0, pLookTurned: false,
        });

        dockModeRef.current = dockMode;
        composerRectRef.current = composerRect;
        sizeRef.current = size;
        patrolRef.current = patrol;
        // CRITICAL: Never overwrite live patrol coordinates when React re-renders (poll / fx / bubble / hover)!
        if (!patrol) {
          composerOffRef.current = composerOffsetX;
          posRef.current = pos;
        }

        const flashBubble = useCallback((text, ms = 3600) => {
          setLocalBubble(text);
          if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
          bubbleTimerRef.current = setTimeout(() => setLocalBubble(""), ms);
        }, []);

        const flashPose = useCallback((p, ms = 2000) => {
          setLocalPose(p);
          if (localPoseTimerRef.current) clearTimeout(localPoseTimerRef.current);
          localPoseTimerRef.current = setTimeout(() => setLocalPose(""), ms);
        }, []);

        const emitFx = useCallback((chars, count = 4) => {
          const list = Array.isArray(chars) ? chars : [chars];
          const curSz = sizeRef.current || 136;
          const added = [];
          for (let i = 0; i < count; i++) {
            added.push({
              id: Date.now() + Math.random() + i,
              ch: list[Math.floor(Math.random() * list.length)],
              left: 16 + Math.random() * Math.max(40, curSz - 32),
              top: 4 + Math.random() * 24,
            });
          }
          setFxItems((arr) => [...arr.slice(-10), ...added]);
          setTimeout(() => {
            const ids = new Set(added.map((a) => a.id));
            setFxItems((arr) => arr.filter((x) => !ids.has(x.id)));
          }, 1280);
        }, []);

        const startAnim = useCallback((mode, durSec, kick = null) => {
          const ph = physRef.current;
          const now = performance.now() / 1000;
          ph.animMode = mode;
          ph.animStart = now;
          ph.animUntil = now + durSec;
          ph.animFxAccum = 0;
          if (kick) {
            if (typeof kick.sx === "number") ph.sx = kick.sx;
            if (typeof kick.sy === "number") ph.sy = kick.sy;
            if (typeof kick.rot === "number") ph.rot = kick.rot;
            if (typeof kick.rotV === "number") ph.rotV += kick.rotV;
            if (typeof kick.jumpVy === "number") ph.jumpVy = kick.jumpVy;
          }
        }, []);

        const loadDshMusicTracks = useCallback(async () => {
          try {
            const r = await fetch("/gemini-pet/api/music/list");
            const j = await r.json();
            if (Array.isArray(j?.tracks)) setDshMusicTracks(j.tracks);
          } catch (_) {}
        }, []);

        useEffect(() => {
          if (subPop === "music") loadDshMusicTracks();
        }, [subPop, loadDshMusicTracks]);

        // Listen for top-bar `🦊 Gemini娘` button click to toggle the interactive panel immediately!
        useEffect(() => {
          const onToggle = (ev) => {
            if (ev && ev.detail) ev.detail.handled = true;
            setHidden(false);
            try { localStorage.setItem(HIDDEN_KEY, "0"); } catch (_) {}
            setPanelOpen((v) => !v);
          };
          const onOpen = (ev) => {
            if (ev && ev.detail) ev.detail.handled = true;
            setHidden(false);
            try { localStorage.setItem(HIDDEN_KEY, "0"); } catch (_) {}
            setPanelOpen(true);
          };
          window.addEventListener("sgp:toggle-panel", onToggle);
          window.addEventListener("sgp:open-panel", onOpen);
          return () => {
            window.removeEventListener("sgp:toggle-panel", onToggle);
            window.removeEventListener("sgp:open-panel", onOpen);
          };
        }, []);

        // v6.0 Persistent Shell-Overlay Audio Host (survives closing panel modal & switching chats!)
        useEffect(() => {
          const ha = hostAudioRef.current;
          if (!ha.audio && typeof Audio !== "undefined") {
            ha.audio = new Audio();
            ha.audio.crossOrigin = "anonymous";
          }

          const ensureGraph = () => {
            if (!ha.ac) {
              const AC = window.AudioContext || window.webkitAudioContext;
              if (!AC) return null;
              ha.ac = new AC();
              ha.analyser = ha.ac.createAnalyser();
              ha.analyser.fftSize = 64;
              ha.analyser.smoothingTimeConstant = 0.78;
              ha.data = new Uint8Array(ha.analyser.frequencyBinCount);
              ha.analyser.connect(ha.ac.destination);
            }
            if (ha.ac.state === "suspended") ha.ac.resume().catch(() => {});
            if (ha.audio && !ha.srcNode) {
              try {
                ha.srcNode = ha.ac.createMediaElementSource(ha.audio);
                ha.srcNode.connect(ha.analyser);
              } catch (_) {}
            }
            return ha.ac;
          };

          const stopAmbient = () => {
            if (ha.ambientTimer) { clearInterval(ha.ambientTimer); ha.ambientTimer = null; }
            if (ha.ambientNoise) { try { ha.ambientNoise.stop(); ha.ambientNoise.disconnect(); } catch (_) {} ha.ambientNoise = null; }
            if (ha.ambientGain) { try { ha.ambientGain.disconnect(); } catch (_) {} ha.ambientGain = null; }
            ha.ambientPreset = "off";
          };

          const startAmbient = (preset, vol) => {
            stopAmbient();
            if (!preset || preset === "off") return;
            const ac = ensureGraph();
            if (!ac) return;
            if (ha.audio) { ha.audio.pause(); ha.playing = false; ha.paused = false; }
            ha.ambientPreset = preset;
            const master = ac.createGain();
            master.gain.value = Math.max(0.04, Math.min(0.35, (vol ?? ha.volume) * 0.28));
            master.connect(ha.analyser);
            ha.ambientGain = master;
            if (preset === "soft_rain") {
              const len = ac.sampleRate * 2;
              const buf = ac.createBuffer(1, len, ac.sampleRate);
              const ch = buf.getChannelData(0);
              let b0 = 0, b1 = 0, b2 = 0;
              for (let i = 0; i < len; i++) {
                const w = Math.random() * 2 - 1;
                b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048;
                ch[i] = (b0 + b1 + b2 + w * 0.015) * 0.55;
              }
              const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
              const flt = ac.createBiquadFilter(); flt.type = "lowpass"; flt.frequency.value = 1150;
              src.connect(flt); flt.connect(master); src.start();
              ha.ambientNoise = src;
            } else if (preset === "starlight_box") {
              const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
              let step = 0;
              const tickNote = () => {
                if (ha.ambientPreset !== "starlight_box") return;
                const f = scale[(step++ * 3 + Math.floor(Math.random() * 3)) % scale.length];
                const o = ac.createOscillator(), g = ac.createGain();
                o.type = "sine"; o.frequency.value = f;
                const t0 = ac.currentTime;
                g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.45, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);
                o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 1.4);
              };
              tickNote(); ha.ambientTimer = setInterval(tickNote, 640);
            } else if (preset === "lofi_warm" || preset === "warm_fire") {
              const chords = [[261.63, 329.63, 392, 493.88], [220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [196, 246.94, 293.66, 392]];
              let ci = 0;
              const tickCh = () => {
                if (ha.ambientPreset !== "lofi_warm" && ha.ambientPreset !== "warm_fire") return;
                const ch = chords[ci++ % chords.length]; const t0 = ac.currentTime;
                ch.forEach((f) => {
                  const o = ac.createOscillator(), g = ac.createGain(), flt = ac.createBiquadFilter();
                  o.type = "triangle"; o.frequency.value = f; flt.type = "lowpass"; flt.frequency.value = preset === "warm_fire" ? 620 : 780;
                  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.16, t0 + 0.28); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.35);
                  o.connect(flt); flt.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 2.4);
                });
              };
              tickCh(); ha.ambientTimer = setInterval(tickCh, 2200);
            }
          };

          const broadcastState = () => {
            let bars = null;
            let beatPulse = 0;
            const localActive = Boolean((ha.audio && !ha.audio.paused && !ha.audio.ended) || ha.ambientPreset !== "off");
            if (localActive && ha.analyser && ha.data) {
              ha.analyser.getByteFrequencyData(ha.data);
              bars = Array.from({ length: 24 }, (_, i) => (ha.data[i] || 0) / 255);
              let bass = 0;
              for (let i = 0; i < 6; i++) bass += ha.data[i];
              beatPulse = Math.min(1, (bass / (6 * 255)) * 1.45);
            }
            ha.lastBeatPulse = beatPulse;
            const ambLabel = { starlight_box: "🌌 星光八音盒", soft_rain: "🌧️ 窗边微雨", lofi_warm: "☕ 深夜 Lo-Fi", warm_fire: "🔥 温暖篝火" }[ha.ambientPreset] || "";
            const stObj = {
              playing: localActive,
              paused: Boolean(ha.paused),
              trackId: ha.trackId,
              trackName: ha.ambientPreset !== "off" ? ambLabel : ha.trackName,
              volume: ha.volume,
              ambientPreset: ha.ambientPreset,
              bars,
              beatPulse,
            };
            setMusicHud((prev) =>
              prev.playing === stObj.playing && prev.trackName === stObj.trackName && prev.ambientPreset === stObj.ambientPreset
                ? prev
                : { playing: stObj.playing, trackName: stObj.trackName, ambientPreset: stObj.ambientPreset, source: localActive ? "local" : "" }
            );
            try {
              document.querySelectorAll("iframe").forEach((fr) => {
                if (fr.contentWindow) fr.contentWindow.postMessage({ type: "sgp:music-state", state: stObj }, "*");
              });
            } catch (_) {}
          };

          const playQueueIdx = (idx) => {
            if (!ha.audio || idx < 0 || idx >= ha.queue.length) return;
            stopAmbient();
            ensureGraph();
            ha.idx = idx;
            const tr = ha.queue[idx];
            ha.trackId = tr.id; ha.trackName = tr.name; ha.playing = true; ha.paused = false;
            ha.audio.src = `/gemini-pet/api/music/stream?id=${encodeURIComponent(tr.id)}`;
            ha.audio.volume = ha.volume;
            ha.audio.play().catch(() => {});
            broadcastState();
          };

          const onEnded = () => {
            if (!ha.queue.length) return;
            if (ha.playMode === "loop") playQueueIdx(ha.idx);
            else if (ha.playMode === "shuffle") playQueueIdx(Math.floor(Math.random() * ha.queue.length));
            else playQueueIdx((ha.idx + 1) % ha.queue.length);
          };
          if (ha.audio) ha.audio.addEventListener("ended", onEnded);

          const onMessage = (ev) => {
            if (!ev?.data || ev.data.type !== "sgp:music-cmd") return;
            const { cmd, payload } = ev.data;
            const p = payload || {};
            if ((cmd === "playTrack" || cmd === "play") && p.trackId) {
              if (Array.isArray(p.queue) && p.queue.length) ha.queue = p.queue;
              if (typeof p.volume === "number") ha.volume = Math.max(0, Math.min(1, p.volume));
              if (p.playMode) ha.playMode = p.playMode;
              const found = ha.queue.findIndex((x) => x.id === p.trackId);
              if (found >= 0) playQueueIdx(found);
              else {
                ha.queue = [{ id: p.trackId, name: p.trackName || "本地音乐" }, ...ha.queue];
                playQueueIdx(0);
              }
            } else if (cmd === "toggle") {
              if (ha.ambientPreset !== "off") { stopAmbient(); }
              else if (ha.audio && ha.trackId) {
                if (ha.audio.paused) { ensureGraph(); ha.audio.play().catch(() => {}); ha.playing = true; ha.paused = false; }
                else { ha.audio.pause(); ha.playing = false; ha.paused = true; }
              }
              broadcastState();
            } else if (cmd === "next" && ha.queue.length) {
              playQueueIdx((ha.idx + 1) % ha.queue.length);
            } else if (cmd === "prev" && ha.queue.length) {
              playQueueIdx((ha.idx - 1 + ha.queue.length) % ha.queue.length);
            } else if (cmd === "stop") {
              stopAmbient();
              if (ha.audio) { ha.audio.pause(); ha.playing = false; ha.paused = false; }
              broadcastState();
            } else if (cmd === "volume" && typeof p.volume === "number") {
              ha.volume = Math.max(0, Math.min(1, p.volume));
              if (ha.audio) ha.audio.volume = ha.volume;
              if (ha.ambientGain) ha.ambientGain.gain.value = Math.max(0.04, Math.min(0.35, ha.volume * 0.28));
              broadcastState();
            } else if (cmd === "playMode" && p.playMode) {
              ha.playMode = p.playMode;
            } else if (cmd === "ambient") {
              startAmbient(p.preset, p.volume);
              broadcastState();
            } else if (cmd === "sync") {
              broadcastState();
            }
          };
          window.addEventListener("message", onMessage);

          const specIv = setInterval(() => {
            if ((ha.audio && !ha.audio.paused && !ha.audio.ended) || ha.ambientPreset !== "off") {
              broadcastState();
            }
          }, 70);

          // Adaptive poll for Windows CoreAudio / SMTC / local scene context (260ms during active PC music, 1.5s when idle)
          let lcAlive = true;
          let lcTimer = null;
          const pollLiveCtx = async () => {
            if (!lcAlive) return;
            try {
              const r = await fetch("/gemini-pet/api/live-context", { cache: "no-store" });
              if (r.ok) {
                const j = await r.json();
                if (lcAlive && j) {
                  liveCtxRef.current = j;
                  if (j.musicPlaying && j.trackTitle && j.trackTitle !== idleRef.current.lastTrack) {
                    idleRef.current.lastTrack = j.trackTitle;
                    flashBubble(`🎵 正在听：《${j.trackTitle.slice(0, 22)}》~ 跟着踩点摇摆 ♪`, 3400);
                  }
                }
              }
            } catch (_) {}
            if (lcAlive) {
              const fast = Boolean(liveCtxRef.current?.musicPlaying);
              lcTimer = setTimeout(pollLiveCtx, fast ? 260 : 1500);
            }
          };
          pollLiveCtx();

          return () => {
            lcAlive = false;
            if (lcTimer) clearTimeout(lcTimer);
            clearInterval(specIv);
            window.removeEventListener("message", onMessage);
            if (ha.audio) ha.audio.removeEventListener("ended", onEnded);
            stopAmbient();
          };
        }, [flashBubble]);

        // 60 FPS Spring Physics + Expressive Choreography + Autonomous Patrol AI Loop
        // Works seamlessly in BOTH composer-docked AND free-floating modes!
        useEffect(() => {
          let rafId = 0;
          let lastT = performance.now();

          const applyContainerXY = (x, y) => {
            renderXYRef.current.x = x;
            renderXYRef.current.y = y;
            if (containerRef.current) {
              containerRef.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
            }
          };

          const step = (nowMs) => {
            const dt = Math.min(0.05, Math.max(0.004, (nowMs - lastT) / 1000));
            lastT = nowMs;
            const t = nowMs / 1000;
            const ph = physRef.current;

            // 1. Gravity & bouncy landing
            if (ph.jumpY > 0 || ph.jumpVy !== 0) {
              ph.jumpVy -= 980 * dt;
              ph.jumpY += ph.jumpVy * dt;
              if (ph.jumpY <= 0) {
                const imp = Math.abs(ph.jumpVy);
                ph.jumpY = 0;
                ph.jumpVy = 0;
                if (imp > 90) {
                  ph.sx = Math.min(1.22, 1 + imp * 0.0007);
                  ph.sy = Math.max(0.8, 1 - imp * 0.0007);
                }
              }
            }

            let tgtSx = 1;
            let tgtSy = 1;
            let tgtRot = 0;
            let extraBob = 0;

            // 2. Active interaction choreography
            if (ph.animMode && t < ph.animUntil) {
              const el = t - ph.animStart;
              ph.animFxAccum += dt;
              if (ph.animMode === "pat") {
                tgtRot += Math.sin(el * 15) * 7.5;
                tgtSx += Math.sin(el * 12) * 0.05;
                tgtSy -= Math.sin(el * 12) * 0.05;
              } else if (ph.animMode === "rps") {
                const bt = Math.abs(Math.sin(el * 15));
                extraBob = Math.max(extraBob, bt * 12);
                tgtRot += Math.sin(el * 15) * 9;
                tgtSx -= bt * 0.06;
                tgtSy += bt * 0.07;
              } else if (ph.animMode === "magic") {
                if (el < 0.58) {
                  const p = el / 0.58;
                  tgtRot += Math.sin(el * 30) * (10 + p * 9);
                  tgtSx += p * 0.14;
                  tgtSy -= p * 0.14;
                } else {
                  tgtRot += Math.sin(el * 11) * 6;
                }
              } else if (ph.animMode === "sing") {
                const bt = Math.sin(el * 5.2);
                tgtRot += bt * 7.2;
                extraBob = Math.max(extraBob, Math.abs(bt) * 8.0);
                tgtSx -= Math.abs(bt) * 0.04;
                tgtSy += Math.abs(bt) * 0.045;
                ph.facing = (Math.floor(el * 0.65) % 2 === 1) ? -1 : 1;
                if (ph.animFxAccum >= 0.55) {
                  ph.animFxAccum = 0;
                  emitFx(["♪", "♫", "✦", "♡", "🌟"], 2);
                }
              }
            } else if (ph.animMode) {
              ph.animMode = "";
              if (!patrolRef.current) ph.facing = 1;
            }

            // 3. Butter-Smooth GPU-Composited 60FPS Autonomous Patrol (ZERO snapback, ZERO manic flipping!)
            if (patrolRef.current && !dragRef.current) {
              if (t >= ph.pStateUntil) {
                const roll = Math.random();
                ph.pStateStart = t;
                ph.pLookTurned = false;
                if ((ph.pState === "walk" || ph.pState === "hop_skip") && roll < 0.34) {
                  ph.pState = "look_around";
                  ph.pStateUntil = t + 2.4 + Math.random() * 1.4;
                  if (Math.random() < 0.45) {
                    const lines = [
                      "巡逻中~ 工作台一切星光正常 ✨",
                      "哒哒哒~ 发现一颗野生星星 ⭐！",
                      "甩甩蓬松大尾巴，巡游好开心 🦊♡",
                      "主人加油写代码，我替你四处放哨 ✨",
                    ];
                    flashBubble(lines[Math.floor(Math.random() * lines.length)], 2600);
                  }
                } else if (roll < 0.43) {
                  // Single gentle happy hop (NO frantic 10Hz strobe flipping!)
                  ph.pState = "happy_hop";
                  ph.pStateUntil = t + 0.95;
                  ph.jumpVy = 148;
                  flashPose("cheer", 950);
                  emitFx(["✨", "⭐", "♡"], 3);
                } else if (roll < 0.60) {
                  ph.pState = "hop_skip";
                  ph.pStateUntil = t + 1.8 + Math.random() * 1.4;
                  if (Math.random() < 0.30) ph.pDir *= -1;
                  flashPose("cheer", 1800);
                } else {
                  ph.pState = "walk";
                  ph.pStateUntil = t + 3.0 + Math.random() * 2.4;
                  if (Math.random() < 0.22) ph.pDir *= -1;
                }
              }

              if (ph.pState === "walk" || ph.pState === "hop_skip") {
                const isSkip = ph.pState === "hop_skip";
                const spd = isSkip ? 90 : 60;
                const curSize = sizeRef.current || 136;
                const cr = composerRectRef.current;
                const useComposer = dockModeRef.current === "composer" && cr && cr.width > curSize + 24;

                if (useComposer) {
                  const minOff = 12;
                  const maxOff = Math.max(minOff + 20, cr.width - curSize - 12);
                  let nextOff = composerOffRef.current + ph.pDir * spd * dt;
                  if (nextOff >= maxOff) {
                    nextOff = maxOff;
                    ph.pDir = -1;
                  } else if (nextOff <= minOff) {
                    nextOff = minOff;
                    ph.pDir = 1;
                  }
                  composerOffRef.current = nextOff;
                  const xPx = Math.max(8, Math.min(window.innerWidth - curSize - 8, cr.left + nextOff));
                  const yPx = Math.max(44, cr.top - curSize + 10);
                  applyContainerXY(xPx, yPx);
                } else {
                  const minX = 16;
                  const maxX = Math.max(minX + 40, window.innerWidth - curSize - 16);
                  let nextX = posRef.current.x + ph.pDir * spd * dt;
                  if (nextX >= maxX) {
                    nextX = maxX;
                    ph.pDir = -1;
                  } else if (nextX <= minX) {
                    nextX = minX;
                    ph.pDir = 1;
                  }
                  posRef.current = { x: nextX, y: posRef.current.y };
                  applyContainerXY(nextX, Math.max(44, Math.min(window.innerHeight - curSize - 8, posRef.current.y)));
                }

                ph.facing = ph.pDir >= 0 ? 1 : -1;
                ph.pPhase += dt * (isSkip ? 6.8 : 5.2);
                const arc = Math.abs(Math.sin(ph.pPhase));
                extraBob = Math.max(extraBob, arc * (isSkip ? 10.5 : 5.5));
                tgtRot += Math.sin(ph.pPhase) * (isSkip ? 5.8 : 4.0);
                const sq = (0.5 - arc) * (isSkip ? 0.07 : 0.05);
                tgtSx += sq;
                tgtSy -= sq;
                ph.pStepFx += dt;
                if (ph.pStepFx >= (isSkip ? 1.15 : 1.65)) {
                  ph.pStepFx = 0;
                  emitFx(isSkip ? ["✨", "⭐"] : ["✦"], 1);
                }
              } else if (ph.pState === "look_around") {
                // Calm curiosity: turn smoothly ONCE halfway through instead of jittering!
                const dur = Math.max(0.5, ph.pStateUntil - ph.pStateStart);
                const prog = (t - ph.pStateStart) / dur;
                if (prog >= 0.5 && !ph.pLookTurned) {
                  ph.pLookTurned = true;
                  ph.facing = -ph.facing;
                }
                tgtRot += Math.sin(t * 2.8) * 3.2;
                extraBob = Math.max(extraBob, (0.5 + 0.5 * Math.sin(t * 2.4)) * 2.2);
              } else if (ph.pState === "happy_hop") {
                const el = t - ph.pStateStart;
                tgtRot += Math.sin(el * 9.0) * 5.5;
              }
            } else {
              // v6.0 Silky-Smooth 8-Routine Music Dance Choreography (monotonic phase, zero BPM-jump jitter!)
              const ha = hostAudioRef.current;
              const lc = liveCtxRef.current || {};
              const localMusicOn = Boolean((ha.audio && !ha.audio.paused && !ha.audio.ended) || ha.ambientPreset !== "off");
              const extMusicOn = Boolean(lc.musicPlaying);
              const busy = activityRef.current === "thinking" || activityRef.current === "tool";
              const md = musicDanceRef.current;
              if ((localMusicOn || extMusicOn) && !busy && !ph.animMode) {
                const tgtBpm = Math.max(72, Math.min(156, Number(lc.beatBpmEst || 108)));
                md.smoothBpm += (tgtBpm - md.smoothBpm) * Math.min(1, dt * 1.6);
                const bps = md.smoothBpm / 60;
                md.phase += dt * bps * Math.PI * 2;
                if (md.phase > 1e6) md.phase %= (Math.PI * 8);
                const bph = md.phase;
                const wave = Math.pow(0.5 + 0.5 * Math.sin(bph), 2);
                const pulse = localMusicOn
                  ? Math.max(ha.lastBeatPulse || 0, wave * 0.38)
                  : Math.max(Number(lc.beatPulse || 0), Number(lc.audioPeak || 0) * 1.1, wave * 0.35);
                const isAmb = localMusicOn && ha.ambientPreset !== "off";
                md.elapsed += dt;
                if (md.hopCd > 0) md.hopCd -= dt;
                if (md.elapsed >= md.dur) {
                  const nxt = pickNextMusicDance(md.routine.id, isAmb ? 0.1 : pulse, isAmb);
                  md.routine = nxt;
                  md.elapsed = 0;
                  md.dur = 5.5 + Math.random() * 3.0;
                  md.stepDir = Math.random() > 0.5 ? 1 : -1;
                  ph.facing = 1;
                  setDancePose(nxt.pose);
                  setDanceName(nxt.name);
                }
                const r = md.routine;
                const el = md.elapsed;
                let tgtSwayX = 0;
                if (r.id === "head_nod") {
                  const nod = Math.pow(Math.abs(Math.sin(bph * 0.5)), 1.4);
                  extraBob = Math.max(extraBob, nod * 7.5);
                  tgtRot += Math.sin(bph * 0.25) * 5.2;
                  tgtSx += (0.45 - nod) * 0.065;
                  tgtSy += (nod - 0.45) * 0.075;
                } else if (r.id === "sway_groove") {
                  const sw = Math.sin(bph * 0.25);
                  tgtRot += sw * 8.5;
                  extraBob = Math.max(extraBob, (0.5 + 0.5 * Math.cos(bph * 0.5)) * 5.5);
                  tgtSx -= Math.abs(sw) * 0.03;
                  tgtSy += Math.abs(sw) * 0.035;
                } else if (r.id === "side_step") {
                  const stepOsc = Math.sin(bph * 0.25);
                  const stepVel = Math.cos(bph * 0.25) * md.stepDir;
                  const stepHop = Math.abs(Math.sin(bph * 0.5));
                  if (Math.abs(stepVel) > 0.25) ph.facing = stepVel > 0 ? 1 : -1;
                  extraBob = Math.max(extraBob, stepHop * 7.5);
                  tgtRot += Math.sin(bph * 0.25) * 5.8;
                  tgtSx += (0.4 - stepHop) * 0.045;
                  tgtSy += (stepHop - 0.4) * 0.055;
                  tgtSwayX = stepOsc * 14 * md.stepDir;
                } else if (r.id === "hop_bounce") {
                  tgtRot += Math.sin(bph * 0.25) * 6.0;
                  if (ph.jumpY <= 0 && md.hopCd <= 0 && (pulse > 0.55 || Math.sin(bph * 0.5) > 0.94)) {
                    ph.jumpVy = 138;
                    md.hopCd = Math.max(0.85, 2.0 / bps);
                  }
                } else if (r.id === "glow_cheer") {
                  const cw = Math.sin(bph * 0.5);
                  const pump = Math.abs(cw);
                  tgtRot += cw * 7.8;
                  extraBob = Math.max(extraBob, pump * 8.5);
                  tgtSx -= pump * 0.04;
                  tgtSy += pump * 0.055;
                  ph.facing = (Math.floor(el / 2.2) % 2 === 0) ? 1 : -1;
                } else if (r.id === "idol_spin") {
                  const prog = (el % 3.2) / 3.2;
                  ph.facing = prog < 0.5 ? 1 : -1;
                  tgtRot += Math.sin(prog * Math.PI * 2) * 8.0;
                  extraBob = Math.max(extraBob, Math.sin(prog * Math.PI) * 9.5);
                  tgtSx -= Math.sin(prog * Math.PI) * 0.05;
                  tgtSy += Math.sin(prog * Math.PI) * 0.065;
                } else if (r.id === "chorus_sing") {
                  const sway = Math.sin(bph * 0.25);
                  const passion = Math.pow(0.5 + 0.5 * Math.sin(bph * 0.5), 2);
                  tgtRot += sway * 7.2;
                  extraBob = Math.max(extraBob, passion * 7.5);
                  tgtSy += passion * 0.06;
                  tgtSx -= passion * 0.04;
                } else {
                  const lev = 0.5 + 0.5 * Math.sin(bph * 0.2);
                  extraBob = Math.max(extraBob, 4.0 + lev * 8.0);
                  tgtRot += Math.sin(bph * 0.15) * 4.8;
                  tgtSx -= lev * 0.022;
                  tgtSy += lev * 0.028;
                }
                md.swayX += (tgtSwayX - md.swayX) * Math.min(1, dt * 8);
                idleRef.current.noteAccum += dt;
                const nPer = r.tier === "hype" ? 0.65 : (r.tier === "calm" ? 1.2 : 0.9);
                if (idleRef.current.noteAccum >= nPer && (pulse > 0.25 || isAmb)) {
                  idleRef.current.noteAccum = 0;
                  emitFx(r.fx || ["♪", "♫", "♬", "✨"], 1);
                }
              } else {
                md.swayX *= Math.max(0, 1 - dt * 10);
                const breath = Math.sin(t * (busy ? 5.2 : 2.7));
                tgtSx -= breath * 0.015;
                tgtSy += breath * 0.018;
                if (!ph.animMode) {
                  const idl = idleRef.current;
                  if (!busy && idl.name && t < idl.until) {
                    const el = t - idl.start;
                    const dur = Math.max(0.5, idl.until - idl.start);
                    const rn = idl.name;
                    if (rn === "ear_twitch") {
                      const tw = Math.sin(el * 24) * Math.max(0, 1 - el / dur);
                      tgtRot += tw * 6.5; tgtSy += Math.abs(tw) * 0.05;
                    } else if (rn === "look_around") {
                      ph.facing = el < dur * 0.5 ? -1 : 1;
                      tgtRot += Math.sin(el * 3.5) * 4.5;
                    } else if (rn === "stretch") {
                      const p = Math.sin((el / dur) * Math.PI);
                      tgtSy += p * 0.14; tgtSx -= p * 0.09; extraBob = Math.max(extraBob, p * 6);
                    } else if (rn === "happy_hop") {
                      const hop = Math.abs(Math.sin(el * 8.5));
                      extraBob = Math.max(extraBob, hop * 14); tgtSx -= hop * 0.05; tgtSy += hop * 0.06;
                    } else if (rn === "spin_twirl") {
                      ph.facing = el / dur < 0.5 ? -1 : 1;
                      tgtRot += Math.sin((el / dur) * Math.PI * 2) * 9.5;
                      extraBob = Math.max(extraBob, Math.sin((el / dur) * Math.PI) * 9);
                    } else if (rn === "tail_wag") {
                      tgtRot += Math.sin(el * 11) * 7;
                    } else if (rn === "hum_tune") {
                      tgtRot += Math.sin(el * 5.2) * 6;
                      extraBob = Math.max(extraBob, Math.abs(Math.sin(el * 5.2)) * 4);
                      if (!idl.fxSent && el > 0.45) { idl.fxSent = true; emitFx(["♪", "♫"], 1); }
                    } else if (rn === "daydream_nod") {
                      if (el < dur * 0.72) { tgtRot += Math.sin(el * 2.4) * 8.5; tgtSy -= 0.04; }
                      else { extraBob = Math.max(extraBob, 10); tgtSy += 0.07; }
                    }
                  } else if (idl.name) {
                    idl.lastName = idl.name; idl.name = ""; ph.facing = 1;
                    idl.nextAt = t + 7.5 + Math.random() * 8;
                  } else if (!busy && t >= idl.nextAt) {
                    const pool = ["ear_twitch", "look_around", "stretch", "happy_hop", "spin_twirl", "tail_wag", "hum_tune", "daydream_nod"].filter((x) => x !== idl.lastName);
                    const nxt = pool[Math.floor(Math.random() * pool.length)];
                    const dur = 1.8 + Math.random() * 1.6;
                    idl.name = nxt; idl.start = t; idl.until = t + dur; idl.fxSent = false;
                    if (nxt === "look_around") flashPose("curious", dur * 1000);
                    else if (nxt === "spin_twirl") { flashPose("cheer", dur * 1000); emitFx(["✨", "⭐"], 2); }
                  } else {
                    tgtRot += Math.sin(t * (busy ? 4.2 : 1.7)) * (busy ? 3.5 : 1.8);
                    extraBob = Math.max(extraBob, (0.5 + 0.5 * breath) * (busy ? 6.5 : 3.5));
                  }
                }
              }
            }

            // 4. Integrate 2nd-order springs + smooth bob & smooth plush turn-around
            ph.bob += (extraBob - ph.bob) * Math.min(1, dt * 16);
            ph.visualFacing += (ph.facing - ph.visualFacing) * Math.min(1, dt * 14);
            const vf = Math.abs(ph.visualFacing) < 0.12 ? (ph.facing >= 0 ? 0.12 : -0.12) : ph.visualFacing;
            ph.sxV += ((tgtSx - ph.sx) * 165 - ph.sxV * 14.5) * dt;
            ph.syV += ((tgtSy - ph.sy) * 165 - ph.syV * 14.5) * dt;
            ph.rotV += ((tgtRot - ph.rot) * 135 - ph.rotV * 12.5) * dt;
            ph.sx = Math.max(0.75, Math.min(1.28, ph.sx + ph.sxV * dt));
            ph.sy = Math.max(0.75, Math.min(1.28, ph.sy + ph.syV * dt));
            ph.rot = Math.max(-20, Math.min(20, ph.rot + ph.rotV * dt));

            if (spriteWrapRef.current) {
              const liftY = -(ph.jumpY + ph.bob);
              const shiftX = musicDanceRef.current?.swayX || 0;
              spriteWrapRef.current.style.transform =
                `translate3d(${shiftX.toFixed(1)}px, ${liftY.toFixed(1)}px, 0) scaleX(${(vf * ph.sx).toFixed(4)}) scaleY(${ph.sy.toFixed(4)}) rotate(${ph.rot.toFixed(2)}deg)`;
            }
            rafId = requestAnimationFrame(step);
          };

          rafId = requestAnimationFrame(step);
          return () => cancelAnimationFrame(rafId);
        }, [emitFx, flashBubble, flashPose]);

        // Poll DSH live state + shared pet state every 1.2s — NEVER setDead(true) on transient 404/reconnect!
        useEffect(() => {
          let alive = true;
          const poll = async () => {
            try {
              const r = await fetch("/gemini-pet/api/dsh-live", { cache: "no-store" });
              if (!r.ok) return;
              const j = await r.json();
              if (!alive) return;
              // Respect brief local optimistic style lock so an in-flight poll never flickers back
              const lock = localStyleLockRef.current;
              if (lock.style && Date.now() < lock.until && j?.state) {
                j.state.spriteStyle = lock.style;
              }
              setData(j);
              activityRef.current = j?.live?.activity || "idle";
              if (Array.isArray(j?.live?.panelTurns)) {
                syncOpenedTurns(j.live.panelTurns);
              }
              const seq = Number(j?.live?.openPanelSeq || 0);
              const openAt = Number(j?.live?.openPanelAt || 0);
              let lastHandledAt = 0;
              try {
                lastHandledAt = Number(sessionStorage.getItem(HANDLED_TS_KEY) || "0");
              } catch (_) {}

              const isFreshSignal = openAt > lastHandledAt && Date.now() - openAt < 15000;
              if (lastPanelSeqRef.current === null) {
                lastPanelSeqRef.current = seq;
                if (isFreshSignal) {
                  try { sessionStorage.setItem(HANDLED_TS_KEY, String(openAt)); } catch (_) {}
                  setHidden(false);
                  setPanelOpen(true);
                }
              } else if (seq > lastPanelSeqRef.current || isFreshSignal) {
                lastPanelSeqRef.current = Math.max(lastPanelSeqRef.current, seq);
                if (openAt) {
                  try { sessionStorage.setItem(HANDLED_TS_KEY, String(openAt)); } catch (_) {}
                }
                setHidden(false);
                setPanelOpen(true);
              }
            } catch (_) {}
          };
          poll();
          const iv = setInterval(poll, 1200);
          return () => {
            alive = false;
            clearInterval(iv);
          };
        }, []);

        // Track DSH composer box rect smoothly
        useEffect(() => {
          if (dockMode !== "composer") {
            setComposerRect(null);
            return;
          }
          const measure = () => {
            const r = findComposerRect();
            setComposerRect((prev) => {
              if (!r && !prev) return prev;
              if (
                r &&
                prev &&
                Math.abs(r.left - prev.left) < 1 &&
                Math.abs(r.top - prev.top) < 1 &&
                Math.abs(r.width - prev.width) < 1
              ) {
                return prev;
              }
              return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
            });
          };
          measure();
          const iv = setInterval(measure, 240);
          window.addEventListener("resize", measure);
          return () => {
            clearInterval(iv);
            window.removeEventListener("resize", measure);
          };
        }, [dockMode]);

        // Keep free position inside viewport on resize
        useEffect(() => {
          const onResize = () => {
            setPos((prev) => ({
              x: Math.max(12, Math.min(window.innerWidth - size - 12, prev.x)),
              y: Math.max(48, Math.min(window.innerHeight - size - 16, prev.y)),
            }));
          };
          window.addEventListener("resize", onResize);
          return () => window.removeEventListener("resize", onResize);
        }, [size]);

        // Close context menu / modal on outside click or Escape
        useEffect(() => {
          if (!menuOpen && !panelOpen) return;
          const onKey = (e) => {
            if (e.key === "Escape") {
              setMenuOpen(false);
              setPanelOpen(false);
            }
          };
          const onDocClick = () => setMenuOpen(false);
          window.addEventListener("keydown", onKey);
          if (menuOpen) setTimeout(() => window.addEventListener("click", onDocClick, { once: true }), 0);
          return () => {
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("click", onDocClick);
          };
        }, [menuOpen, panelOpen]);

        const effectivePos = (() => {
          if (dockMode === "composer" && composerRect) {
            const maxOff = Math.max(0, composerRect.width - size - 8);
            const clampedOff = Math.max(4, Math.min(maxOff, composerOffsetX));
            return {
              x: Math.max(8, Math.min(window.innerWidth - size - 8, Math.round(composerRect.left + clampedOff))),
              y: Math.max(44, Math.round(composerRect.top - size + 10)),
            };
          }
          return {
            x: Math.max(8, Math.min(window.innerWidth - size - 8, pos.x)),
            y: Math.max(44, Math.min(window.innerHeight - size - 8, pos.y)),
          };
        })();

        const onPointerDown = (e) => {
          if (e.button !== 0) return;
          setMenuOpen(false);
          movedRef.current = false;
          // Use live rendered coordinates (important if grabbing mid-patrol!)
          const curX = patrolRef.current ? renderXYRef.current.x : effectivePos.x;
          const curY = patrolRef.current ? renderXYRef.current.y : effectivePos.y;
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: curX,
            origY: curY,
            origCompOff: composerOffRef.current,
          };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch (_) {}
        };

        const onPointerMove = (e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedRef.current = true;
          if (!movedRef.current) return;
          if (dockMode === "composer" && composerRect) {
            if (Math.abs(dy) > 90) {
              setDockMode("free");
              try {
                localStorage.setItem(DOCK_KEY, "free");
              } catch (_) {}
            } else {
              const maxOff = Math.max(0, composerRect.width - size - 8);
              const nextOff = Math.max(4, Math.min(maxOff, dragRef.current.origCompOff + dx));
              composerOffRef.current = nextOff;
              const xPx = Math.max(8, Math.min(window.innerWidth - size - 8, composerRect.left + nextOff));
              const yPx = Math.max(44, composerRect.top - size + 10);
              renderXYRef.current = { x: xPx, y: yPx };
              if (containerRef.current) {
                containerRef.current.style.transform = `translate3d(${xPx.toFixed(2)}px, ${yPx.toFixed(2)}px, 0)`;
              }
              setComposerOffsetX(nextOff);
              return;
            }
          }
          const nx = Math.max(8, Math.min(window.innerWidth - size - 8, dragRef.current.origX + dx));
          const ny = Math.max(40, Math.min(window.innerHeight - size - 8, dragRef.current.origY + dy));
          posRef.current = { x: nx, y: ny };
          renderXYRef.current = { x: nx, y: ny };
          if (containerRef.current) {
            containerRef.current.style.transform = `translate3d(${nx.toFixed(2)}px, ${ny.toFixed(2)}px, 0)`;
          }
          setPos({ x: nx, y: ny });
        };

        const onPointerUp = (e) => {
          if (!dragRef.current) return;
          const wasMoved = movedRef.current;
          dragRef.current = null;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch (_) {}
          if (wasMoved) {
            try {
              if (dockMode === "composer" && composerRect) {
                localStorage.setItem(COMP_OFF_KEY, String(Math.round(composerOffRef.current)));
              } else {
                localStorage.setItem(POS_KEY, JSON.stringify({ x: Math.round(posRef.current.x), y: Math.round(posRef.current.y) }));
              }
            } catch (_) {}
          }
        };

        const onPat = async () => {
          if (movedRef.current) return;
          emitFx(["💖", "✨", "♡"], 4);
          startAnim("pat", 1.15, { sx: 1.2, sy: 0.82, rotV: Math.random() > 0.5 ? 95 : -95 });
          flashPose("pat", 1800);
          try {
            const r = await fetch("/gemini-pet/api/pat", { method: "POST" });
            const j = await r.json();
            if (j?.line) flashBubble(j.line, 3400);
            if (j?.state) setData((prev) => (prev ? { ...prev, state: j.state } : prev));
          } catch (_) {}
        };

        const onDoubleClick = () => {
          setMenuOpen(false);
          setPanelOpen(true);
        };

        const onContextMenu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenuAnchorPt({ x: e.clientX || 120, y: e.clientY || 120 });
          setMenuOpen((v) => !v);
        };

        const setSizeAndSave = (val) => {
          setSize(val);
          setMenuOpen(false);
          try {
            localStorage.setItem(SIZE_KEY, String(val));
          } catch (_) {}
        };

        const switchDockMode = (mode) => {
          setDockMode(mode);
          setMenuOpen(false);
          try {
            localStorage.setItem(DOCK_KEY, mode);
          } catch (_) {}
          flashBubble(
            mode === "composer"
              ? "已贴合到对话框上方 ✨ 左右拖动可微调！"
              : "已切换为自由拖拽悬浮模式 📌",
            3000
          );
        };

        const togglePatrolMode = () => {
          setMenuOpen(false);
          setPatrol((prev) => {
            const next = !prev;
            const ph = physRef.current;
            if (next) {
              const nowS = performance.now() / 1000;
              // Seed patrol refs cleanly from current live position before starting
              if (dockModeRef.current === "composer" && composerRectRef.current) {
                const maxOff = Math.max(12, composerRectRef.current.width - (sizeRef.current || 136) - 12);
                ph.pDir = composerOffRef.current > maxOff * 0.65 ? -1 : 1;
              } else {
                ph.pDir = posRef.current.x > (window.innerWidth - (sizeRef.current || 136)) * 0.65 ? -1 : 1;
              }
              ph.pState = "walk";
              ph.pStateStart = nowS;
              ph.pStateUntil = nowS + 3.0 + Math.random() * 2.0;
              ph.pPhase = 0;
              ph.pStepFx = 0;
              ph.jumpVy = 135;
              emitFx(["✨", "⭐"], 3);
              flashPose("cheer", 1000);
              flashBubble("🚶 巡游模式开启！看我悠闲散步巡逻工作台 ✨", 3000);
            } else {
              ph.facing = 1;
              // Persist final patrol position cleanly once patrol stops!
              if (dockModeRef.current === "composer" && composerRectRef.current) {
                const finalOff = Math.round(composerOffRef.current);
                setComposerOffsetX(finalOff);
                try { localStorage.setItem(COMP_OFF_KEY, String(finalOff)); } catch (_) {}
              } else {
                const finalPos = { x: Math.round(posRef.current.x), y: Math.round(posRef.current.y) };
                setPos(finalPos);
                try { localStorage.setItem(POS_KEY, JSON.stringify(finalPos)); } catch (_) {}
              }
              flashBubble("巡游散步暂停，乖乖陪主人待机 ✨", 2400);
            }
            return next;
          });
        };

        const switchArtStyle = async (nextStyle) => {
          setMenuOpen(false);
          const cleanStyle = nextStyle === "pixel" ? "pixel" : "original";
          localStyleLockRef.current = { style: cleanStyle, until: Date.now() + 4000 };
          setData((prev) => (prev ? { ...prev, state: { ...(prev.state || {}), spriteStyle: cleanStyle } } : prev));
          startAnim("pat", 0.7, { sx: 1.16, sy: 0.85, jumpVy: 155 });
          emitFx(["✨", "⭐"], 5);
          try {
            const r = await fetch("/gemini-pet/api/style", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ spriteStyle: cleanStyle }),
            });
            const j = await r.json();
            if (j?.state) setData((prev) => (prev ? { ...prev, state: j.state } : prev));
            flashBubble(j?.line || (cleanStyle === "pixel" ? "已切换 HD 像素体素风 👾✨" : "已切换 2K 高清原版 ✨"), 3000);
          } catch (_) {}
        };

        const toggleHidden = (val) => {
          setHidden(val);
          setMenuOpen(false);
          try {
            localStorage.setItem(HIDDEN_KEY, val ? "1" : "0");
          } catch (_) {}
        };

        const resetPosition = () => {
          setDockMode("composer");
          setComposerOffsetX(18);
          const p = {
            x: Math.max(24, window.innerWidth - 310),
            y: Math.max(80, window.innerHeight - 210),
          };
          setPos(p);
          setMenuOpen(false);
          try {
            localStorage.setItem(DOCK_KEY, "composer");
            localStorage.setItem(COMP_OFF_KEY, "18");
            localStorage.setItem(POS_KEY, JSON.stringify(p));
          } catch (_) {}
        };

        const playQuickRps = async (choice) => {
          setMenuOpen(false);
          flashPose("cheer", 900);
          startAnim("rps", 0.72);
          flashBubble("剪刀…石头…布！！✊✌️🖐️", 900);
          setTimeout(async () => {
            try {
              const r = await fetch("/gemini-pet/api/rps", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ choice: choice || "" }),
              });
              const j = await r.json();
              if (j?.outcome === "win") {
                startAnim("pat", 0.9, { sx: 0.85, sy: 1.18, jumpVy: 215 });
                emitFx(["🎉", "⭐", "🪙", "✨"], 6);
                flashPose("poke", 2200);
              } else if (j?.outcome === "lose") {
                startAnim("pat", 0.9, { sx: 1.18, sy: 0.84, jumpVy: 185 });
                emitFx(["✌️", "💫"], 4);
                flashPose("cheer", 2200);
              } else {
                startAnim("pat", 0.8, { sx: 1.14, sy: 0.88, rot: 8 });
                emitFx(["✨", "🤝"], 4);
                flashPose("pat", 2000);
              }
              if (j?.line) flashBubble(j.line, 4000);
              if (j?.state) setData((prev) => (prev ? { ...prev, state: j.state } : prev));
            } catch (_) {}
          }, 620);
        };

        const castQuickMagic = async () => {
          setMenuOpen(false);
          flashPose("cheer", 2600);
          startAnim("magic", 1.7);
          flashBubble("🪄 星芒咒语咏唱中… 3、2、1！", 800);
          setTimeout(async () => {
            try {
              const r = await fetch("/gemini-pet/api/magic", { method: "POST" });
              const j = await r.json();
              startAnim("pat", 1.0, { sx: 1.24, sy: 0.78, jumpVy: 235 });
              emitFx(["🪄", "✨", "🌟", "💫", "🌈", "♡"], 7);
              if (j?.line) flashBubble(j.line, 4000);
              if (j?.state) setData((prev) => (prev ? { ...prev, state: j.state } : prev));
            } catch (_) {}
          }, 560);
        };

        const singQuickDance = async () => {
          setMenuOpen(false);
          flashPose("cheer", 4200);
          startAnim("sing", 4.2, { jumpVy: 175 });
          emitFx(["♪", "♫", "✦", "♡"], 5);
          try {
            const r = await fetch("/gemini-pet/api/sing", { method: "POST" });
            const j = await r.json();
            if (j?.line) flashBubble(j.line, 4200);
            if (j?.state) setData((prev) => (prev ? { ...prev, state: j.state } : prev));
          } catch (_) {}
        };

        const launchDesktopOverlay = async () => {
          setMenuOpen(false);
          try {
            const r = await fetch("/gemini-pet/api/floating", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ enabled: true, anchor: "corner_br" }),
            });
            const j = await r.json();
            flashBubble(j?.message || "已启动独立桌面悬浮宠 ✨", 3200);
          } catch (_) {}
        };

        const petState = data?.state || {
          level: 1,
          coins: 120,
          spriteStyle: "original",
          outfit: "classic",
          hunger: 82,
          energy: 92,
          mood: 86,
          sulking: false,
        };
        const liveInfo = data?.live || { activity: "idle", pose: "idle", bubble: "" };
        const pose = localPose || liveInfo.pose || (petState.sulking ? "poke" : "idle");
        const outfit = petState.outfit || "classic";
        const artStyle = petState.spriteStyle === "pixel" ? "pixel" : "original";
        const bubble =
          localBubble || liveInfo.bubble || (petState.sulking ? "💢 正在生小气中（点我摸头哄哄嘛）" : "");
        const isApproval = liveInfo.activity === "approval";

        const modalNode = panelOpen
          ? h(
              "div",
              {
                onClick: () => setPanelOpen(false),
                style: {
                  position: "fixed",
                  inset: 0,
                  zIndex: 2147483000,
                  background: "rgba(22, 16, 40, 0.36)",
                  backdropFilter: "blur(6px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "16px",
                },
              },
              h(
                "div",
                {
                  onClick: (e) => e.stopPropagation(),
                  style: {
                    width: "min(820px, 96vw)",
                    height: "min(504px, 90vh)",
                    background: "#FAF6FA",
                    borderRadius: "20px",
                    boxShadow: "0 24px 64px rgba(45, 27, 94, 0.32), 0 0 0 1px rgba(139, 92, 246, 0.25)",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                  },
                },
                h(
                  "div",
                  {
                    style: {
                      height: "36px",
                      padding: "0 14px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: "linear-gradient(90deg, #F5EEFF, #FFF7FB)",
                      borderBottom: "1px dashed rgba(139, 92, 246, 0.28)",
                      color: "#3B2866",
                      fontSize: "12.5px",
                      fontWeight: 600,
                    },
                  },
                  h(
                    "span",
                    null,
                    `✨ Starlight Gemini 娘 · Lv.${petState.level} · 🪙 ${petState.coins}（聊天内输入 /gemini-pet 或让 AI 调用工具也可直接内嵌到对话）`
                  ),
                  h(
                    "div",
                    { style: { display: "flex", gap: "8px", alignItems: "center" } },
                    h(
                      "button",
                      {
                        type: "button",
                        onClick: () => switchArtStyle(artStyle === "pixel" ? "original" : "pixel"),
                        style: {
                          border: "1px solid rgba(124,58,237,0.28)",
                          background: artStyle === "pixel" ? "#5B21B6" : "#fff",
                          color: artStyle === "pixel" ? "#fff" : "#5B21B6",
                          borderRadius: "8px",
                          padding: "2px 8px",
                          fontSize: "11.5px",
                          cursor: "pointer",
                        },
                      },
                      artStyle === "pixel" ? "👾 HD体素" : "✨ 高清原版"
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        onClick: launchDesktopOverlay,
                        style: {
                          border: "1px solid rgba(124,58,237,0.28)",
                          background: "#fff",
                          color: "#5B21B6",
                          borderRadius: "8px",
                          padding: "2px 8px",
                          fontSize: "11.5px",
                          cursor: "pointer",
                        },
                      },
                      "🖥 独立悬浮宠"
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        onClick: () => setPanelOpen(false),
                        style: {
                          border: "none",
                          background: "rgba(124, 58, 237, 0.12)",
                          color: "#4C1D95",
                          borderRadius: "8px",
                          width: "24px",
                          height: "24px",
                          cursor: "pointer",
                          fontWeight: 700,
                        },
                      },
                      "×"
                    )
                  )
                ),
                h("iframe", {
                  src: "/gemini-pet/app",
                  title: "Starlight Gemini Pet",
                  style: {
                    width: "100%",
                    flex: 1,
                    border: "none",
                    background: "#FAF6FA",
                  },
                })
              )
            )
          : null;

        const modalEl = renderPortal(modalNode);
        const menuOverlayEl = menuOpen
          ? renderPortal(
              h(
                "div",
                {
                  onClick: () => setMenuOpen(false),
                  onContextMenu: (e) => { e.preventDefault(); setMenuOpen(false); },
                  style: {
                    position: "fixed",
                    inset: 0,
                    zIndex: 2147483500,
                    background: "transparent",
                  },
                },
                h(
                  "div",
                  {
                    onClick: (e) => e.stopPropagation(),
                    style: {
                      position: "fixed",
                      left: Math.max(12, Math.min(window.innerWidth - 236, menuAnchorPt.x)) + "px",
                      top: Math.max(12, Math.min(window.innerHeight - 440, menuAnchorPt.y)) + "px",
                      maxHeight: "calc(100vh - 24px)",
                      overflowY: "auto",
                      minWidth: "220px",
                      background: "rgba(252, 249, 255, 0.99)",
                      color: "#312054",
                      border: "1.5px solid rgba(139, 92, 246, 0.42)",
                      borderRadius: "12px",
                      padding: "6px",
                      fontSize: "12.5px",
                      boxShadow: "0 18px 42px rgba(49, 32, 84, 0.28)",
                      zIndex: 2147483501,
                    },
                  },
                  h(
                    "div",
                    {
                      style: {
                        padding: "4px 8px 6px",
                        fontSize: "11.5px",
                        color: "#6D28D9",
                        borderBottom: "1px dashed rgba(139, 92, 246, 0.22)",
                        marginBottom: "4px",
                      },
                    },
                    `✨ Lv.${petState.level} ${petState.levelTitle || ""} · 🪙${petState.coins} · 🍚${Math.round(petState.hunger)}% · ⚡${Math.round(petState.energy)}%`
                  ),
                  h("div", { className: "sgp-mi", onClick: () => { setMenuOpen(false); setPanelOpen(true); } }, "🎀 打开完整互动面板 / 聊天"),
                  h("div", { className: "sgp-mi", onClick: () => playQuickRps("") }, "✊ 快捷剪刀石头布 (+星币)"),
                  h("div", { className: "sgp-mi", onClick: castQuickMagic }, "🪄 星光变魔术 (随机掉落)"),
                  h("div", { className: "sgp-mi", onClick: singQuickDance }, "🎤 星光唱歌打 call (+心情/+星币)"),
                  h("div", { className: "sgp-mi", onClick: togglePatrolMode }, (patrol ? "✓ " : "○ ") + "🚶 自由巡游模式（蹦跳/张望/转圈）"),
                  h("div", { style: { borderTop: "1px dashed rgba(139,92,246,0.2)", margin: "4px 0" } }),
                  h(
                    "div",
                    {
                      className: "sgp-mi",
                      onClick: () => switchArtStyle("original"),
                      style: artStyle === "original" ? { fontWeight: 700, color: "#6D28D9" } : undefined,
                    },
                    (artStyle === "original" ? "● " : "○ ") + "✨ 2K 高清原版立绘"
                  ),
                  h(
                    "div",
                    {
                      className: "sgp-mi",
                      onClick: () => switchArtStyle("pixel"),
                      style: artStyle === "pixel" ? { fontWeight: 700, color: "#6D28D9" } : undefined,
                    },
                    (artStyle === "pixel" ? "● " : "○ ") + "👾 HD 像素体素风（无锯齿超清点阵）"
                  ),
                  h("div", { style: { borderTop: "1px dashed rgba(139,92,246,0.2)", margin: "4px 0" } }),
                  h(
                    "div",
                    {
                      className: "sgp-mi",
                      onClick: () => switchDockMode("composer"),
                      style: dockMode === "composer" ? { fontWeight: 700, color: "#6D28D9" } : undefined,
                    },
                    (dockMode === "composer" ? "● " : "○ ") + "💬 贴合对话框上方"
                  ),
                  h(
                    "div",
                    {
                      className: "sgp-mi",
                      onClick: () => switchDockMode("free"),
                      style: dockMode === "free" ? { fontWeight: 700, color: "#6D28D9" } : undefined,
                    },
                    (dockMode === "free" ? "● " : "○ ") + "📌 自由悬浮拖拽"
                  ),
                  h("div", { style: { borderTop: "1px dashed rgba(139,92,246,0.2)", margin: "4px 0" } }),
                  SIZES.map((s) =>
                    h(
                      "div",
                      {
                        key: s.val,
                        className: "sgp-mi",
                        onClick: () => setSizeAndSave(s.val),
                        style: s.val === size ? { fontWeight: 700, color: "#6D28D9" } : undefined,
                      },
                      (s.val === size ? "● " : "○ ") + "尺寸 " + s.label
                    )
                  ),
                  h("div", { style: { borderTop: "1px dashed rgba(139,92,246,0.2)", margin: "4px 0" } }),
                  h("div", { className: "sgp-mi", onClick: launchDesktopOverlay }, "🖥 启动独立透明桌宠"),
                  h("div", { className: "sgp-mi", onClick: resetPosition }, "↺ 回到默认位置"),
                  h("div", { className: "sgp-mi", onClick: () => toggleHidden(true) }, "🙈 暂时收起到角落")
                )
              )
            )
          : null;

        if (hidden) {
          return h(
            React.Fragment,
            null,
            h(
              "button",
              {
                type: "button",
                onClick: () => toggleHidden(false),
                title: "召唤星芒 Gemini 娘",
                style: {
                  position: "fixed",
                  right: "16px",
                  bottom: "16px",
                  zIndex: 9000,
                  background: "rgba(250, 246, 250, 0.94)",
                  color: "#5B21B6",
                  border: "1px solid rgba(139, 92, 246, 0.35)",
                  borderRadius: "999px",
                  padding: "5px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  boxShadow: "0 6px 18px rgba(91, 33, 182, 0.16)",
                  cursor: "pointer",
                },
              },
              `✨ Gemini娘 Lv.${petState.level}`
            ),
            modalEl
          );
        }

        const triggerDshAction = async (poseId, line, fxChars) => {
          setSubPop(""); setMenuOpen(false);
          flashPose(poseId, 3800);
          const isMusic = poseId === "music" || poseId === "music_sing" || poseId === "music_glow" || poseId === "music_chill";
          startAnim(isMusic ? "sing" : "pat", isMusic ? 3.2 : 2.0, { jumpVy: poseId === "music_glow" ? 165 : 115 });
          emitFx(fxChars || ["✨"], 4);
          flashBubble(line, 3400);
          try {
            await fetch("/gemini-pet/api/action", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ pose: poseId, line }),
            });
          } catch (_) {}
        };

        const cycleDshMusicDance = () => {
          const md = musicDanceRef.current;
          const idx = MUSIC_DANCE_ROUTINES.findIndex((r) => r.id === md.routine.id);
          const nxt = MUSIC_DANCE_ROUTINES[(idx + 1) % MUSIC_DANCE_ROUTINES.length];
          md.routine = nxt;
          md.elapsed = 0;
          md.dur = 5.5 + Math.random() * 2.5;
          setDancePose(nxt.pose);
          setDanceName(nxt.name);
          flashPose(nxt.pose, 3600);
          startAnim("sing", 3.0, { jumpVy: 145 });
          emitFx(nxt.fx || ["♪", "♫"], 4);
          flashBubble(`💃 切换听歌舞步：${nxt.name} ✨`, 2800);
        };

        const controlSysMedia = async (action) => {
          try {
            await fetch("/gemini-pet/api/music/control", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ action }),
            });
          } catch (_) {}
          flashPose("music", 2000);
          emitFx(["♪", "♫"], 2);
        };

        const smartDshMusicControl = (action) => {
          const ha = hostAudioRef.current;
          const jbActive = Boolean(ha.playing || (ha.paused && ha.trackId));
          if (jbActive) {
            const cmd = action === "playpause" ? "toggle" : action;
            window.postMessage({ type: "sgp:music-cmd", cmd, payload: {} }, "*");
            flashPose("music", 2200);
            emitFx(["♪", "♫"], 2);
            return;
          }
          if (action === "playpause" && !liveCtxRef.current?.musicPlaying && dshMusicTracks.length > 0) {
            const first = dshMusicTracks[0];
            window.postMessage({ type: "sgp:music-cmd", cmd: "playTrack", payload: { trackId: first.id, trackName: first.name, queue: dshMusicTracks } }, "*");
            flashPose("music", 2400);
            emitFx(["♪", "♫"], 3);
            return;
          }
          controlSysMedia(action);
        };

        // Shimmer-free crisp rendering: both 768px original AND 6x-preupscaled 768px pixel master scale cleanly with smooth auto!
        const imgRenderStyle = { imageRendering: "auto" };
        const effectivePose =
          !localPose && (musicHud.playing || liveCtxRef.current?.musicPlaying) && activityRef.current === "idle"
            ? (dancePose || "music")
            : pose;
        const isBackOutfit = outfit === "angel_wings";

        const curContainerX = patrol ? renderXYRef.current.x : effectivePos.x;
        const curContainerY = patrol ? renderXYRef.current.y : effectivePos.y;
        if (!patrol) {
          renderXYRef.current.x = effectivePos.x;
          renderXYRef.current.y = effectivePos.y;
        }

        return h(
          React.Fragment,
          null,
          h(
            "div",
            {
              ref: containerRef,
              onMouseEnter: () => setHovered(true),
              onMouseLeave: () => setHovered(false),
              style: {
                position: "fixed",
                left: 0,
                top: 0,
                transform: `translate3d(${curContainerX.toFixed(2)}px, ${curContainerY.toFixed(2)}px, 0)`,
                willChange: "transform",
                zIndex: 9100,
                userSelect: "none",
                touchAction: "none",
              },
            },
            bubble
              ? h(
                  "div",
                  {
                    style: {
                      position: "absolute",
                      bottom: size + 8 + "px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      maxWidth: "236px",
                      background: isApproval
                        ? "rgba(254, 243, 199, 0.98)"
                        : "rgba(252, 248, 255, 0.96)",
                      color: isApproval ? "#92400E" : "#3B2866",
                      border: isApproval
                        ? "1.5px solid #F59E0B"
                        : "1px solid rgba(139, 92, 246, 0.35)",
                      borderRadius: "12px",
                      padding: "6px 10px",
                      fontSize: "12px",
                      lineHeight: "1.4",
                      whiteSpace: "normal",
                      textAlign: "center",
                      boxShadow: "0 8px 20px rgba(76, 29, 149, 0.16)",
                      pointerEvents: "none",
                    },
                  },
                  bubble
                )
              : null,
            isApproval
              ? h("div", {
                  style: {
                    position: "absolute",
                    inset: "-6px",
                    borderRadius: "18px",
                    border: "2.5px solid #F59E0B",
                    animation: "sgp-pulse 0.85s ease-in-out infinite",
                    pointerEvents: "none",
                  },
                })
              : null,
            h(
              "div",
              {
                ref: spriteWrapRef,
                onPointerDown,
                onPointerMove,
                onPointerUp,
                onClick: onPat,
                onDoubleClick,
                onContextMenu,
                title: `星芒 Gemini 娘 Lv.${petState.level}（单击摸头 · 双击打开完整面板 · 拖拽移动 · 右键切画风/巡游/唱歌/猜拳 · 聊天发 /gemini-pet 直接内嵌到对话）`,
                style: {
                  position: "relative",
                  width: size + "px",
                  height: size + "px",
                  cursor: "grab",
                  transformOrigin: "50% 94%",
                  willChange: "transform",
                },
              },
              outfit !== "classic" && isBackOutfit
                ? h("img", {
                    src: outfitUrl(artStyle, outfit),
                    draggable: false,
                    alt: "",
                    style: {
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      pointerEvents: "none",
                      zIndex: 1,
                      ...imgRenderStyle,
                    },
                  })
                : null,
              h("img", {
                src: spriteUrl(artStyle, effectivePose),
                draggable: false,
                alt: "Starlight Gemini Pet",
                style: {
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  pointerEvents: "none",
                  zIndex: 2,
                  ...imgRenderStyle,
                },
              }),
              outfit !== "classic" && !isBackOutfit
                ? h("img", {
                    src: outfitUrl(artStyle, outfit),
                    draggable: false,
                    alt: "",
                    style: {
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      pointerEvents: "none",
                      zIndex: 3,
                      ...imgRenderStyle,
                    },
                  })
                : null
            ),
            subPop === "actions" && !menuOpen
              ? h(
                  "div",
                  {
                    onClick: (e) => e.stopPropagation(),
                    style: {
                      position: "absolute",
                      bottom: size + 10 + "px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      display: "grid",
                      gridTemplateColumns: "repeat(2, 1fr)",
                      gap: "4px",
                      padding: "6px",
                      borderRadius: "12px",
                      background: "rgba(252, 248, 255, 0.98)",
                      border: "1px solid rgba(139, 92, 246, 0.34)",
                      boxShadow: "0 8px 22px rgba(49, 32, 84, 0.2)",
                      whiteSpace: "nowrap",
                      zIndex: 9180,
                    },
                  },
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("music", "🎧 戴上星芒耳机听歌摇摆 ♪", ["♪", "♫"]) }, "🎧 戴耳听歌"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("music_sing", "🎤 举起星星麦副歌开唱！啦啦啦~ ♫✨", ["♪", "♫", "♡"]) }, "🎤 星星开唱"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("music_glow", "🪄 双色荧光棒全开！疯狂打 Call ✨", ["★", "✦", "♫"]) }, "🪄 荧光打Call"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("music_chill", "🎶 闭眼戴耳机陶醉听慢歌~ ♬", ["♬", "✨"]) }, "🎶 闭眼陶醉"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("code", "💻 陪主人敲代码中 ✨", ["★", "✨"]) }, "💻 敲代码"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("shy", "😳 呜哇…会脸红的啦 ♡", ["♡", "💗"]) }, "😳 害羞"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("curious", "🔍 举起放大镜找 Bug~", ["?", "✨"]) }, "🔍 侦探"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("yawn", "🥱 哈欠…记得休息哦", ["z", "Z"]) }, "🥱 哈欠"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => triggerDshAction("sulk", "💢 哼！快摸头哄我~", ["💢"]) }, "💢 撒娇"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => { setSubPop(""); playQuickRps(""); } }, "✊ 猜拳")
                )
              : null,
            subPop === "music" && !menuOpen
              ? h(
                  "div",
                  {
                    onClick: (e) => e.stopPropagation(),
                    style: {
                      position: "absolute",
                      bottom: size + 10 + "px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                      padding: "7px 8px",
                      minWidth: "194px",
                      borderRadius: "12px",
                      background: "rgba(252, 248, 255, 0.98)",
                      border: "1px solid rgba(139, 92, 246, 0.34)",
                      boxShadow: "0 8px 22px rgba(49, 32, 84, 0.2)",
                      zIndex: 9180,
                    },
                  },
                  h("div", { style: { fontSize: "11px", fontWeight: 700, color: "#5B21B6", textAlign: "center", maxWidth: "190px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
                    musicHud.playing ? `🎵 ${musicHud.trackName}` : (liveCtxRef.current?.trackTitle ? `🎧 ${liveCtxRef.current.trackTitle}` : "🎵 电脑音乐 & 放松氛围")),
                  h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "4px", fontSize: "10.5px", color: "#6D28D9" } },
                    h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, `💃 ${danceName}`),
                    h("button", { type: "button", className: "sgp-qbtn", onClick: cycleDshMusicDance, style: { background: "rgba(139,92,246,0.14)" } }, "🎲 换舞步")
                  ),
                  h("div", { style: { display: "flex", justifyContent: "center", gap: "4px" } },
                    h("button", { type: "button", className: "sgp-qbtn", onClick: () => smartDshMusicControl("prev") }, "⏮"),
                    h("button", { type: "button", className: "sgp-qbtn", onClick: () => smartDshMusicControl("playpause") }, musicHud.playing ? "⏸ 暂停" : "▶ 播放"),
                    h("button", { type: "button", className: "sgp-qbtn", onClick: () => smartDshMusicControl("next") }, "⏭")
                  ),
                  dshMusicTracks.length > 0
                    ? h(
                        "div",
                        { style: { maxHeight: "96px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "2px", borderTop: "1px dashed rgba(139,92,246,0.2)", paddingTop: "4px" } },
                        dshMusicTracks.slice(0, 12).map((tr) =>
                          h(
                            "button",
                            {
                              key: tr.id,
                              type: "button",
                              className: "sgp-qbtn",
                              onClick: () => {
                                window.postMessage({ type: "sgp:music-cmd", cmd: "playTrack", payload: { trackId: tr.id, trackName: tr.name, queue: dshMusicTracks } }, "*");
                                flashPose("music", 2400);
                                emitFx(["♪", "♫"], 3);
                              },
                              style: {
                                textAlign: "left",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                maxWidth: "184px",
                                background: musicHud.trackName === tr.name && musicHud.playing ? "rgba(124,58,237,0.16)" : "transparent",
                              },
                            },
                            (musicHud.trackName === tr.name && musicHud.playing ? "▶ " : "♪ ") + tr.name
                          )
                        )
                      )
                    : null,
                  h("div", { style: { display: "flex", justifyContent: "center", gap: "4px", borderTop: "1px dashed rgba(139,92,246,0.2)", paddingTop: "4px" } },
                    h("button", { type: "button", className: "sgp-qbtn", onClick: () => { window.postMessage({ type: "sgp:music-cmd", cmd: "ambient", payload: { preset: musicHud.ambientPreset === "starlight_box" ? "off" : "starlight_box" } }, "*"); } }, "🌌八音盒"),
                    h("button", { type: "button", className: "sgp-qbtn", onClick: () => { window.postMessage({ type: "sgp:music-cmd", cmd: "ambient", payload: { preset: musicHud.ambientPreset === "soft_rain" ? "off" : "soft_rain" } }, "*"); } }, "🌧️微雨"),
                    h("button", { type: "button", className: "sgp-qbtn", onClick: () => { window.postMessage({ type: "sgp:music-cmd", cmd: "ambient", payload: { preset: musicHud.ambientPreset === "warm_fire" ? "off" : "warm_fire" } }, "*"); } }, "🔥篝火"),
                    h("button", { type: "button", className: "sgp-qbtn", onClick: () => { setSubPop(""); setPanelOpen(true); } }, "📂")
                  )
                )
              : null,
            hovered && !menuOpen
              ? h(
                  "div",
                  {
                    onClick: (e) => e.stopPropagation(),
                    style: {
                      position: "absolute",
                      top: size - 4 + "px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      display: "flex",
                      gap: "3px",
                      padding: "3px 6px",
                      borderRadius: "999px",
                      background: "rgba(252, 248, 255, 0.96)",
                      border: "1px solid rgba(139, 92, 246, 0.34)",
                      boxShadow: "0 4px 12px rgba(49, 32, 84, 0.18)",
                      whiteSpace: "nowrap",
                      zIndex: 9150,
                    },
                  },
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => { setSubPop(""); setPanelOpen(true); } }, "🎀面板"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => setSubPop((v) => (v === "actions" ? "" : "actions")), style: subPop === "actions" ? { background: "#5B21B6", color: "#fff" } : undefined }, "🎭动作"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => setSubPop((v) => (v === "music" ? "" : "music")), style: (subPop === "music" || musicHud.playing) ? { background: "#7C3AED", color: "#fff" } : undefined }, "🎵音乐"),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "sgp-qbtn",
                      onClick: togglePatrolMode,
                      style: patrol ? { background: "#5B21B6", color: "#fff" } : undefined,
                    },
                    patrol ? "🚶巡游中" : "🚶巡游"
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "sgp-qbtn",
                      onClick: () => switchArtStyle(artStyle === "pixel" ? "original" : "pixel"),
                    },
                    artStyle === "pixel" ? "✨原版" : "👾体素"
                  )
                )
              : null,
            fxItems.map((fx) =>
              h(
                "span",
                {
                  key: fx.id,
                  className: "sgp-heart",
                  style: { left: fx.left + "px", top: fx.top + "px" },
                },
                fx.ch
              )
            ),
            h(
              "style",
              null,
              "@keyframes sgp-pulse{0%,100%{opacity:0.35}50%{opacity:1}}" +
                "@keyframes sgp-heart{0%{transform:translateY(0) scale(0.8);opacity:1}100%{transform:translateY(-48px) scale(1.3);opacity:0}}" +
                ".sgp-heart{position:absolute;font-size:15px;pointer-events:none;animation:sgp-heart 1.25s ease-out forwards}" +
                ".sgp-mi{padding:5px 9px;border-radius:8px;cursor:pointer;white-space:nowrap}" +
                ".sgp-mi:hover{background:rgba(139,92,246,0.14)}" +
                ".sgp-qbtn{border:none;background:transparent;color:#4C1D95;font-size:11px;font-weight:600;padding:2px 5px;border-radius:6px;cursor:pointer}" +
                ".sgp-qbtn:hover{background:rgba(139,92,246,0.16)}"
            )
          ),
          menuOverlayEl,
          modalEl
        );
      }

      return {
        name: "dsh-starlight-gemini-pet",
        inject: ["slots"],
        apply: function (ctx) {
          // 0. Always-visible `🦊 Gemini娘` button in DSH conversation top bar!
          try {
            ctx.slots.inject("conversation.session.header.utilities", function* () {
              yield ctx.slots.register(
                { name: "conversation.session.header.utilities", id: "starlight-gemini-pet-btn", order: 80 },
                GeminiPetHeaderButton
              );
            });
          } catch (_) {}
          // 1. Native in-chat embedded interactive pet card when user runs `/gemini-pet`!
          ctx.slots.inject("conversation.chat.commandview", function* () {
            yield ctx.slots.register(
              { name: "conversation.chat.commandview", key: "gemini-pet" },
              GeminiPetCommandCard
            );
          });
          // 2. Native in-chat embedded interactive card when AI calls `gemini_pet_open`!
          try {
            ctx.slots.inject("tool.call.toolview", function* () {
              yield ctx.slots.register(
                { name: "tool.call.toolview", key: "gemini_pet_open" },
                GeminiPetToolCard
              );
            });
          } catch (_) {}
          // 3. Uncollapsed Turn-Tail inline card right below AI reply whenever `gemini_pet_open` ran!
          try {
            ctx.slots.inject("conversation.chat.turnTail", function* () {
              yield ctx.slots.register(
                { name: "conversation.chat.turnTail", id: "starlight-gemini-pet-turn-card", order: 30 },
                GeminiPetTurnTailCard
              );
            });
          } catch (_) {}
          // 4. Live companion overlay (composer-perched or free drag + 60fps patrol & portal modal)
          ctx.slots.inject("shell.overlay", function* () {
            yield ctx.slots.register(
              { name: "shell.overlay", id: "starlight-gemini-pet", order: 65 },
              GeminiPetOverlay
            );
          });
        },
      };
    },
  });
})();
