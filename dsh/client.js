/**
 * Starlight Gemini Pet v5.1 — DeepSeek Harness (DSH) Browser / Desktop Overlay Client
 *
 * Mounts in DSH `shell.overlay` slot:
 * - Draggable Starlight Gemini-chan chibi companion with live outfit overlay & DSH session reactions
 * - Single-click: pat head (+3 star coins, heart fx, coax sulking)
 * - Double-click / Right-click / `/gemini-pet`: opens the full interactive v5.1 Starlight Gemini Pet
 *   card right inside DSH (with shop, 8 outfits, 8 foods, toys, jobs, multi-env API chat & telemetry)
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
      const SIZE_KEY = "dsh-starlight-gemini-pet:size";
      const HIDDEN_KEY = "dsh-starlight-gemini-pet:hidden";
      const SIZES = [
        { label: "小 (110px)", val: 110, asset: 125 },
        { label: "中 (145px)", val: 145, asset: 150 },
        { label: "大 (185px)", val: 185, asset: 200 },
      ];

      function assetSizeFor(px) {
        if (px <= 115) return 125;
        if (px <= 160) return 150;
        return 200;
      }

      function readStoredPos() {
        try {
          const raw = localStorage.getItem(POS_KEY);
          if (raw) {
            const p = JSON.parse(raw);
            if (typeof p.x === "number" && typeof p.y === "number") return p;
          }
        } catch (_) {}
        // Offset cleanly from bottom-right so we coexist peacefully with whale-on-desk!
        return {
          x: Math.max(24, (typeof window !== "undefined" ? window.innerWidth : 1280) - 310),
          y: Math.max(80, (typeof window !== "undefined" ? window.innerHeight : 800) - 210),
        };
      }

      function GeminiPetOverlay() {
        const [data, setData] = useState(null);
        const [dead, setDead] = useState(false);
        const [panelOpen, setPanelOpen] = useState(false);
        const [menuOpen, setMenuOpen] = useState(false);
        const [hidden, setHidden] = useState(() => {
          try { return localStorage.getItem(HIDDEN_KEY) === "1"; } catch (_) { return false; }
        });
        const [size, setSize] = useState(() => {
          try {
            const n = Number(localStorage.getItem(SIZE_KEY));
            return n >= 90 && n <= 240 ? n : 145;
          } catch (_) { return 145; }
        });
        const [pos, setPos] = useState(readStoredPos);
        const [hearts, setHearts] = useState([]);
        const [localBubble, setLocalBubble] = useState("");
        const lastPanelSeqRef = useRef(0);
        const dragRef = useRef(null);
        const movedRef = useRef(false);
        const bubbleTimerRef = useRef(null);

        const flashBubble = useCallback((text, ms = 3600) => {
          setLocalBubble(text);
          if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
          bubbleTimerRef.current = setTimeout(() => setLocalBubble(""), ms);
        }, []);

        // Poll DSH live state + shared pet state every 1.6s
        useEffect(() => {
          let alive = true;
          const poll = async () => {
            try {
              const r = await fetch("/gemini-pet/api/dsh-live", { cache: "no-store" });
              if (r.status === 404) {
                if (alive) setDead(true);
                return;
              }
              if (!r.ok) return;
              const j = await r.json();
              if (!alive) return;
              setData(j);
              const seq = j?.live?.openPanelSeq || 0;
              if (seq > lastPanelSeqRef.current) {
                if (lastPanelSeqRef.current > 0) {
                  setHidden(false);
                  setPanelOpen(true);
                }
                lastPanelSeqRef.current = seq;
              }
            } catch (_) {}
          };
          poll();
          const iv = setInterval(poll, 1600);
          return () => {
            alive = false;
            clearInterval(iv);
          };
        }, []);

        // Keep pet inside viewport on resize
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

        // Close context menu on outside click / Escape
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

        const onPointerDown = (e) => {
          if (e.button !== 0) return;
          setMenuOpen(false);
          movedRef.current = false;
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
        };

        const onPointerMove = (e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedRef.current = true;
          if (!movedRef.current) return;
          const nx = Math.max(8, Math.min(window.innerWidth - size - 8, dragRef.current.origX + dx));
          const ny = Math.max(40, Math.min(window.innerHeight - size - 8, dragRef.current.origY + dy));
          setPos({ x: nx, y: ny });
        };

        const onPointerUp = (e) => {
          if (!dragRef.current) return;
          const wasMoved = movedRef.current;
          dragRef.current = null;
          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (_) {}
          if (wasMoved) {
            try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (_) {}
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
          try { localStorage.setItem(SIZE_KEY, String(val)); } catch (_) {}
        };

        const toggleHidden = (val) => {
          setHidden(val);
          setMenuOpen(false);
          try { localStorage.setItem(HIDDEN_KEY, val ? "1" : "0"); } catch (_) {}
        };

        const resetPosition = () => {
          const p = {
            x: Math.max(24, window.innerWidth - 310),
            y: Math.max(80, window.innerHeight - 210),
          };
          setPos(p);
          setMenuOpen(false);
          try { localStorage.setItem(POS_KEY, JSON.stringify(p)); } catch (_) {}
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

        if (dead) return null;

        const petState = data?.state || { level: 1, coins: 120, outfit: "classic", hunger: 82, energy: 92, mood: 86, sulking: false };
        const liveInfo = data?.live || { activity: "idle", pose: "idle", bubble: "" };
        const pose = liveInfo.pose || (petState.sulking ? "poke" : "idle");
        const outfit = petState.outfit || "classic";
        const aSize = assetSizeFor(size);
        const bubble = localBubble || liveInfo.bubble || (petState.sulking ? "💢 正在生小气中（点我摸头哄哄嘛）" : "");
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
                    height: "min(490px, 90vh)",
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
                    `✨ Starlight Gemini 娘 · Lv.${petState.level} · 🪙 ${petState.coins}（与 Antigravity 全局存档互通）`
                  ),
                  h(
                    "div",
                    { style: { display: "flex", gap: "8px", alignItems: "center" } },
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

        // Collapsed mini pill when hidden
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

        return h(
          React.Fragment,
          null,
          h(
            "div",
            {
              style: {
                position: "fixed",
                left: pos.x + "px",
                top: pos.y + "px",
                zIndex: 9100,
                userSelect: "none",
                touchAction: "none",
              },
            },
            // Speech bubble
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
            // Approval highlight ring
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
            // Right-click menu
            menuOpen
              ? h(
                  "div",
                  {
                    onClick: (e) => e.stopPropagation(),
                    style: {
                      position: "absolute",
                      bottom: size + 10 + "px",
                      right: 0,
                      minWidth: "182px",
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
                  h("div", { className: "sgp-mi", onClick: launchDesktopOverlay }, "🖥 启动独立透明桌宠"),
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
                  h("div", { className: "sgp-mi", onClick: resetPosition }, "↺ 回到默认位置"),
                  h("div", { className: "sgp-mi", onClick: () => toggleHidden(true) }, "🙈 暂时收起到角落")
                )
              : null,
            // Sprite container
            h(
              "div",
              {
                onPointerDown,
                onPointerMove,
                onPointerUp,
                onClick: onPat,
                onDoubleClick,
                onContextMenu,
                title: `星芒 Gemini 娘 Lv.${petState.level}（单击摸头 · 双击打开完整互动面板 · 拖拽移动 · 右键菜单）`,
                className:
                  liveInfo.activity === "thinking" || liveInfo.activity === "tool"
                    ? "sgp-bob-fast"
                    : "sgp-bob",
                style: {
                  position: "relative",
                  width: size + "px",
                  height: size + "px",
                  cursor: "grab",
                  filter: "drop-shadow(0 6px 12px rgba(76, 29, 149, 0.22))",
                },
              },
              h("img", {
                src: `/gemini-pet/assets/sprites/${pose}_${aSize}.png`,
                draggable: false,
                alt: "Starlight Gemini Pet",
                style: {
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  pointerEvents: "none",
                },
              }),
              outfit !== "classic"
                ? h("img", {
                    src: `/gemini-pet/assets/outfits/${outfit}_${aSize}.png`,
                    draggable: false,
                    alt: "",
                    style: {
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      pointerEvents: "none",
                    },
                  })
                : null
            ),
            // Heart particles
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
                ".sgp-mi:hover{background:rgba(139,92,246,0.14)}"
            )
          ),
          modalEl
        );
      }

      return {
        name: "dsh-starlight-gemini-pet",
        inject: ["slots"],
        apply: function (ctx) {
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
