/**
 * Starlight Gemini Pet v5.2 — DeepSeek Harness (DSH) Native Companion & In-Chat Card
 *
 * Mounts in TWO official DSH UI slots:
 * 1. `conversation.chat.commandview` (key: "gemini-pet"):
 *    Typing `/gemini-pet` in ANY DSH conversation embeds the FULL interactive Starlight Gemini Pet
 *    card directly INLINE inside the chat message stream (just like Antigravity's open_pet_inline)!
 * 2. `shell.overlay` (id: "starlight-gemini-pet"):
 *    - Two placement modes:
 *        * "composer" (DEFAULT): Perches flush directly ABOVE the DSH chat input box (`[data-composer-card]`),
 *          just like a live pixel/chibi companion sitting on the chat bar!
 *        * "free": Freely draggable anywhere inside DSH.
 *    - Dual Art Styles (global save synced across DSH + Antigravity + Windows floating pet):
 *        * "original": 2K Hi-Res crisp anime chibi (`_hi.png`, 560x560 native)
 *        * "pixel":    16-bit blocky Pixel/Voxel chibi (`image-rendering: pixelated`, razor-sharp at 2K/4K!)
 *    - Rock-solid resilience: NEVER vanishes on transient 404 or conversation switch!
 */
;(function () {
  "use strict";

  window.__ModuleLoader__.load({
    id: "dsh-starlight-gemini-pet",
    factory: function (require) {
      const React = require("react");
      const h = React.createElement;
      const { useState, useEffect, useRef, useCallback } = React;

      const POS_KEY = "dsh-starlight-gemini-pet:pos";
      const COMP_OFF_KEY = "dsh-starlight-gemini-pet:composerOffsetX";
      const DOCK_KEY = "dsh-starlight-gemini-pet:dockMode"; // "composer" | "free"
      const SIZE_KEY = "dsh-starlight-gemini-pet:size";
      const HIDDEN_KEY = "dsh-starlight-gemini-pet:hidden";
      const SIZES = [
        { label: "小 (104px)", val: 104 },
        { label: "中 (136px)", val: 136 },
        { label: "大 (176px)", val: 176 },
        { label: "特大 (220px)", val: 220 },
      ];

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
        return 18; // Perch cleanly near left-top edge of the composer box (like the reference video!)
      }

      function findComposerRect() {
        if (typeof document === "undefined") return null;
        const el =
          document.querySelector("[data-composer-card]") ||
          document.querySelector("[data-composer-seat]") ||
          document.querySelector("[data-composer-input]")?.closest("form, [class*='composer'], div");
        if (!el || !el.getBoundingClientRect) return null;
        const r = el.getBoundingClientRect();
        if (r.width < 180 || r.height < 28 || r.bottom <= 0 || r.top >= window.innerHeight) return null;
        return r;
      }

      const ASSET_VER = "530";
      function spriteUrl(style, pose) {
        const folder = style === "pixel" ? "sprites_pixel" : "sprites";
        return `/gemini-pet/assets/${folder}/${pose}_hi.png?v=${ASSET_VER}`;
      }

      function outfitUrl(style, outfit) {
        const folder = style === "pixel" ? "outfits_pixel" : "outfits";
        return `/gemini-pet/assets/${folder}/${outfit}_hi.png?v=${ASSET_VER}`;
      }

      /**
       * Slot 0: `conversation.session.header.utilities`
       * Always-visible one-click `🦊 Gemini娘` button right in DSH's top conversation bar!
       */
      function GeminiPetHeaderButton() {
        const [lv, setLv] = useState(null);
        useEffect(() => {
          fetch("/gemini-pet/api/state", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((st) => {
              if (st && typeof st.level === "number") setLv(st.level);
            })
            .catch(() => {});
        }, []);
        return h(
          "button",
          {
            type: "button",
            title: "打开 / 收起星芒 Gemini 娘互动面板（也支持发送 /gemini-pet 直接内嵌对话）",
            onClick: () => {
              try {
                window.dispatchEvent(new CustomEvent("sgp:toggle-panel"));
              } catch (_) {}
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
        );
      }

      /**
       * Slot 1: `conversation.chat.commandview` (key: "gemini-pet")
       * Renders the FULL interactive Gemini-chan pet card directly INLINE inside a DSH conversation!
       */
      function GeminiPetCommandCard(props) {
        const outcome = props?.node?.outcome;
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

        // Non-inline subcommands (e.g. /gemini-pet status) render a compact crisp banner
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

        return h(
          "div",
          {
            style: {
              width: "100%",
              maxWidth: "808px",
              borderRadius: "18px",
              overflow: "hidden",
              background: "#FAF6FA",
              border: "1.5px dashed rgba(139, 92, 246, 0.38)",
              boxShadow: "0 10px 28px rgba(76, 29, 149, 0.14)",
              margin: "6px 0",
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
                background: "linear-gradient(90deg, #F5EEFF, #FFF7FB)",
                borderBottom: collapsed ? "none" : "1px dashed rgba(139, 92, 246, 0.28)",
                color: "#3B2866",
                fontSize: "12.5px",
                fontWeight: 600,
              },
            },
            h("span", null, "🦊 Starlight Gemini 娘 · 对话内嵌互动卡片（与 Antigravity 全局存档互通）"),
            h(
              "div",
              { style: { display: "flex", gap: "6px", alignItems: "center" } },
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
                styleMode === "pixel" ? "👾 像素体素风" : "✨ 2K高清原版"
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
              )
            )
          ),
          collapsed
            ? null
            : h("iframe", {
                src: "/gemini-pet/app",
                title: "Starlight Gemini Pet Inline",
                style: {
                  width: "100%",
                  height: "462px",
                  border: "none",
                  display: "block",
                  background: "#FAF6FA",
                },
              })
        );
      }

      /**
       * Slot 2: `shell.overlay` (id: "starlight-gemini-pet")
       * Composer-perched (video style!) OR freely draggable companion + modal host
       */
      function GeminiPetOverlay() {
        const [data, setData] = useState(null);
        const [panelOpen, setPanelOpen] = useState(false);
        const [menuOpen, setMenuOpen] = useState(false);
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
        const [hearts, setHearts] = useState([]);
        const [localBubble, setLocalBubble] = useState("");
        const [hovered, setHovered] = useState(false);
        const [patrol, setPatrol] = useState(false);
        const patrolDirRef = useRef(1);
        const lastPanelSeqRef = useRef(null);
        const dragRef = useRef(null);
        const movedRef = useRef(false);
        const bubbleTimerRef = useRef(null);

        const flashBubble = useCallback((text, ms = 3600) => {
          setLocalBubble(text);
          if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
          bubbleTimerRef.current = setTimeout(() => setLocalBubble(""), ms);
        }, []);

        // Listen for top-bar `🦊 Gemini娘` button click to toggle the interactive panel immediately!
        useEffect(() => {
          const onToggle = () => {
            setHidden(false);
            setPanelOpen((v) => !v);
          };
          const onOpen = () => {
            setHidden(false);
            setPanelOpen(true);
          };
          window.addEventListener("sgp:toggle-panel", onToggle);
          window.addEventListener("sgp:open-panel", onOpen);
          return () => {
            window.removeEventListener("sgp:toggle-panel", onToggle);
            window.removeEventListener("sgp:open-panel", onOpen);
          };
        }, []);

        // Optional cute patrol stroll along the top of the DSH composer bar!
        useEffect(() => {
          if (!patrol || dockMode !== "composer" || !composerRect) return;
          const iv = setInterval(() => {
            setComposerOffsetX((prev) => {
              const maxOff = Math.max(12, composerRect.width - size - 12);
              let next = prev + patrolDirRef.current * 4;
              if (next >= maxOff) {
                next = maxOff;
                patrolDirRef.current = -1;
              } else if (next <= 12) {
                next = 12;
                patrolDirRef.current = 1;
              }
              return next;
            });
          }, 90);
          return () => clearInterval(iv);
        }, [patrol, dockMode, composerRect, size]);

        // Poll DSH live state + shared pet state every 1.4s — NEVER setDead(true) on transient 404/reconnect!
        // Uses `null` sentinel so the VERY FIRST `gemini_pet_open` call (seq 0 -> 1) ALWAYS opens the panel immediately!
        useEffect(() => {
          let alive = true;
          const poll = async () => {
            try {
              const r = await fetch("/gemini-pet/api/dsh-live", { cache: "no-store" });
              if (!r.ok) return;
              const j = await r.json();
              if (!alive) return;
              setData(j);
              const seq = j?.live?.openPanelSeq || 0;
              if (lastPanelSeqRef.current === null) {
                lastPanelSeqRef.current = seq;
              } else if (seq > lastPanelSeqRef.current) {
                lastPanelSeqRef.current = seq;
                setHidden(false);
                setPanelOpen(true);
              }
            } catch (_) {}
          };
          poll();
          const iv = setInterval(poll, 1400);
          return () => {
            alive = false;
            clearInterval(iv);
          };
        }, []);

        // Track DSH composer box rect smoothly so in "composer" mode she perches directly on top of the chat bar!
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
          const iv = setInterval(measure, 220);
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

        // Compute effective (x, y) — perched on composer top when in "composer" mode and composer is visible!
        const effectivePos = (() => {
          if (dockMode === "composer" && composerRect) {
            const maxOff = Math.max(0, composerRect.width - size - 8);
            const clampedOff = Math.max(4, Math.min(maxOff, composerOffsetX));
            return {
              x: Math.max(8, Math.min(window.innerWidth - size - 8, Math.round(composerRect.left + clampedOff))),
              // Feet sit flush on top border of the composer box (slight 8px tuck so paws rest on the bar!)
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
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: effectivePos.x,
            origY: effectivePos.y,
            origCompOff: composerOffsetX,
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
            // Dragging sideways slides her along the top of the composer bar!
            // Dragging far up/away (>90px) smoothly detaches to free mode.
            if (Math.abs(dy) > 90) {
              setDockMode("free");
              try {
                localStorage.setItem(DOCK_KEY, "free");
              } catch (_) {}
            } else {
              const maxOff = Math.max(0, composerRect.width - size - 8);
              const nextOff = Math.max(4, Math.min(maxOff, dragRef.current.origCompOff + dx));
              setComposerOffsetX(nextOff);
              return;
            }
          }
          const nx = Math.max(8, Math.min(window.innerWidth - size - 8, dragRef.current.origX + dx));
          const ny = Math.max(40, Math.min(window.innerHeight - size - 8, dragRef.current.origY + dy));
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
                localStorage.setItem(COMP_OFF_KEY, String(Math.round(composerOffsetX)));
              } else {
                localStorage.setItem(POS_KEY, JSON.stringify(pos));
              }
            } catch (_) {}
          }
        };

        const onPat = async () => {
          if (movedRef.current) return;
          const hid = Date.now() + Math.random();
          setHearts((arr) => [...arr.slice(-5), hid]);
          setTimeout(() => setHearts((arr) => arr.filter((x) => x !== hid)), 1300);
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

        const switchArtStyle = async (nextStyle) => {
          setMenuOpen(false);
          try {
            const r = await fetch("/gemini-pet/api/style", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ spriteStyle: nextStyle }),
            });
            const j = await r.json();
            if (j?.state) setData((prev) => (prev ? { ...prev, state: j.state } : prev));
            flashBubble(j?.line || (nextStyle === "pixel" ? "已切换像素体素风 👾✨" : "已切换 2K 高清原版 ✨"), 3000);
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
          try {
            const r = await fetch("/gemini-pet/api/rps", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ choice: choice || "" }),
            });
            const j = await r.json();
            if (j?.line) flashBubble(j.line, 4000);
            if (j?.state) setData((prev) => (prev ? { ...prev, state: j.state } : prev));
          } catch (_) {}
        };

        const castQuickMagic = async () => {
          setMenuOpen(false);
          try {
            const r = await fetch("/gemini-pet/api/magic", { method: "POST" });
            const j = await r.json();
            if (j?.line) flashBubble(j.line, 4000);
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
        const pose = liveInfo.pose || (petState.sulking ? "poke" : "idle");
        const outfit = petState.outfit || "classic";
        const artStyle = petState.spriteStyle === "pixel" ? "pixel" : "original";
        const bubble =
          localBubble || liveInfo.bubble || (petState.sulking ? "💢 正在生小气中（点我摸头哄哄嘛）" : "");
        const isApproval = liveInfo.activity === "approval";

        const modalEl = panelOpen
          ? h(
              "div",
              {
                onClick: () => setPanelOpen(false),
                style: {
                  position: "fixed",
                  inset: 0,
                  zIndex: 99990,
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
                    width: "min(812px, 96vw)",
                    height: "min(494px, 90vh)",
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
                    `✨ Starlight Gemini 娘 · Lv.${petState.level} · 🪙 ${petState.coins}（聊天内输入 /gemini-pet 也可直接内嵌到对话）`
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
                      artStyle === "pixel" ? "👾 像素体素" : "✨ 高清原版"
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

        // Crisp HiDPI rendering: NEVER attach CSS `filter: drop-shadow` on an animated container
        // (Chromium/Electron downscales filtered animated layers to 1x CSS pixels causing severe blur!).
        const imgRenderStyle =
          artStyle === "pixel"
            ? { imageRendering: "pixelated" }
            : { imageRendering: "-webkit-optimize-contrast" };

        return h(
          React.Fragment,
          null,
          h(
            "div",
            {
              onMouseEnter: () => setHovered(true),
              onMouseLeave: () => setHovered(false),
              style: {
                position: "fixed",
                left: effectivePos.x + "px",
                top: effectivePos.y + "px",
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
                      bottom: size + 6 + "px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      maxWidth: "230px",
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
            menuOpen
              ? h(
                  "div",
                  {
                    onClick: (e) => e.stopPropagation(),
                    style: {
                      position: "absolute",
                      bottom: size + 10 + "px",
                      left: 0,
                      minWidth: "204px",
                      background: "rgba(252, 249, 255, 0.98)",
                      color: "#312054",
                      border: "1px solid rgba(139, 92, 246, 0.3)",
                      borderRadius: "12px",
                      padding: "6px",
                      fontSize: "12.5px",
                      boxShadow: "0 14px 32px rgba(49, 32, 84, 0.22)",
                      zIndex: 9200,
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
                    `✨ Lv.${petState.level} · 🪙${petState.coins} · 🍚${Math.round(petState.hunger)}% · ⚡${Math.round(petState.energy)}%`
                  ),
                  h("div", { className: "sgp-mi", onClick: () => { setMenuOpen(false); setPanelOpen(true); } }, "🎀 打开完整互动面板 / 聊天"),
                  h("div", { className: "sgp-mi", onClick: () => playQuickRps("") }, "✊ 快捷剪刀石头布 (+星币)"),
                  h("div", { className: "sgp-mi", onClick: castQuickMagic }, "🪄 星光变魔术 (随机掉落)"),
                  h("div", { className: "sgp-mi", onClick: () => { setPatrol((v) => !v); setMenuOpen(false); } }, (patrol ? "✓ " : "○ ") + "🚶 沿输入框巡逻散步"),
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
                    (artStyle === "pixel" ? "● " : "○ ") + "👾 像素体素风（清晰点阵）"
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
              : null,
            h(
              "div",
              {
                onPointerDown,
                onPointerMove,
                onPointerUp,
                onClick: onPat,
                onDoubleClick,
                onContextMenu,
                title: `星芒 Gemini 娘 Lv.${petState.level}（单击摸头 · 双击打开完整面板 · 拖拽移动 · 右键切体素风/猜拳/位置 · 聊天发 /gemini-pet 可直接内嵌到对话）`,
                className:
                  liveInfo.activity === "thinking" || liveInfo.activity === "tool"
                    ? "sgp-bob-fast"
                    : "sgp-bob",
                style: {
                  position: "relative",
                  width: size + "px",
                  height: size + "px",
                  cursor: "grab",
                },
              },
              h("img", {
                src: spriteUrl(artStyle, pose),
                draggable: false,
                alt: "Starlight Gemini Pet",
                style: {
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  pointerEvents: "none",
                  ...imgRenderStyle,
                },
              }),
              outfit !== "classic"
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
                      ...imgRenderStyle,
                    },
                  })
                : null
            ),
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
                      gap: "4px",
                      padding: "3px 6px",
                      borderRadius: "999px",
                      background: "rgba(252, 248, 255, 0.96)",
                      border: "1px solid rgba(139, 92, 246, 0.34)",
                      boxShadow: "0 4px 12px rgba(49, 32, 84, 0.18)",
                      whiteSpace: "nowrap",
                      zIndex: 9150,
                    },
                  },
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => setPanelOpen(true) }, "🎀面板"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: () => playQuickRps("") }, "✊猜拳"),
                  h("button", { type: "button", className: "sgp-qbtn", onClick: castQuickMagic }, "🪄魔术"),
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
            hearts.map((id) =>
              h(
                "span",
                {
                  key: id,
                  className: "sgp-heart",
                  style: { left: 26 + ((id * 17) % Math.max(40, size - 52)) + "px" },
                },
                "💖"
              )
            ),
            h(
              "style",
              null,
              "@keyframes sgp-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}" +
                "@keyframes sgp-bob-fast{0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-7px) rotate(1deg)}}" +
                "@keyframes sgp-pulse{0%,100%{opacity:0.35}50%{opacity:1}}" +
                "@keyframes sgp-heart{0%{transform:translateY(0) scale(0.9);opacity:1}100%{transform:translateY(-44px) scale(1.3);opacity:0}}" +
                ".sgp-bob{animation:sgp-bob 2.6s ease-in-out infinite}" +
                ".sgp-bob-fast{animation:sgp-bob-fast 0.85s ease-in-out infinite}" +
                ".sgp-heart{position:absolute;top:0;font-size:15px;pointer-events:none;animation:sgp-heart 1.25s ease-out forwards}" +
                ".sgp-mi{padding:5px 9px;border-radius:8px;cursor:pointer;white-space:nowrap}" +
                ".sgp-mi:hover{background:rgba(139,92,246,0.14)}" +
                ".sgp-qbtn{border:none;background:transparent;color:#4C1D95;font-size:11px;font-weight:600;padding:2px 5px;border-radius:6px;cursor:pointer}" +
                ".sgp-qbtn:hover{background:rgba(139,92,246,0.16)}"
            )
          ),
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
          // 2. Live companion overlay (perches above composer by default, or free drag)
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
