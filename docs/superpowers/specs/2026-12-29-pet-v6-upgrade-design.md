# Starlight Gemini Pet v6.0.0 — 全感官音乐桌宠大升级设计文档

- **日期**：2026-12-29
- **目标版本**：`v6.0.0`（从 `v5.2.0` 无缝升级）
- **适用平台**：Antigravity（内嵌对话卡片 / 侧边栏面板 / Windows Win32 GDI+ 透明悬浮宠） + DeepSeek Harness（DSH 原生 Cordis 插件与桌面悬浮宠）
- **发布门槛（强约束）**：**仅限本地部署与验证，严禁推送 GitHub、严禁打 Tag 或发布 Release**，需等用户本地全面检查并明确同意后再进入发布流程。

---

## 1. 背景与目标（Intent & Why）

`v5.2.0` 已经实现了双平台架构、768×768 原版/6×高清体素双画风和流畅无抽搐巡游，但用户在实际使用中反馈了四个核心痛点：

1. **动作与待机单一**：全角色仅有 6 个动作立绘（`idle` / `pat` / `poke` / `eat` / `cheer` / `sleep`），非巡游时只有单一的正弦呼吸摇摆。
2. **缺少真实状态共鸣**：宠物对用户当前在做什么、编辑器/AI 是否在忙、用户是否挂机或熬夜缺少丰富的动作与台词联动。
3. **养成与玩法偏单调且已触顶**：等级上限停在 Lv.12（且存在 `Lv.12 undefined` 称号越界显示 Bug），8 套换装极易全解锁后失去成长目标。
4. **缺少音乐陪伴能力**：用户希望接入电脑内部音乐（既能联动电脑正在放的歌，也能直接放电脑本地音乐），让小宠物跟着音乐活灵活现地互动、帮助放松心情。

### 目标（Goals）
- **更丰富的立绘与动作表现**：将双画风动作库从 6 套扩展到 **12 套**，构建 **12 种自主待机微动作状态机** 与 **手动快捷动作面板**。
- **双通道电脑音乐接入**：同时支持 **Windows 系统音频实时节拍 + 歌名感知（外部播放器零配置联动）** 与 **内置星光点唱机（扫描/播放本地电脑音乐 + 实时频谱 + 零文件放松氛围音兜底）**。
- **全感官本地状态感知（方案二）**：融合 AI 协作状态、音乐播放与节拍、纯本地前台场景类别、键鼠 AFK/久坐疲劳、时段作息与宠物自身状态，让小宠物自然响应。
- **玩法深度扩容**：修复 `Lv.12 undefined` 并扩展至 **Lv.30**，新增 **4 套换装（共 12 套）**、**2 个新小游戏**、**星光扭蛋与 16 件纪念物图鉴**、**18 项成就**、**7 日签到与舞台随机奇遇**。
- **双端一致与无缝升级**：Antigravity 与 DSH 共享核心状态与音乐服务模块；`v5.x` 老用户升级时存档 100% 保留、零新增第三方依赖、旧悬浮宠进程自动平滑热切换至新版。

### 非目标与反目标（Non-Goals & Anti-Goals）
- **Non-Goals**：不做联网音乐曲库爬虫/版权流媒体登录；不做云端同步服务器；不在本次改动中引入任何第三方 npm 包或 pip 包。
- **Anti-Goals（绝对禁止）**：
  - 严禁覆盖或清空 `~/.gemini/config/starlight-gemini-pet-data/` 下用户的已有存档、API 配置与聊天记录。
  - 严禁上传、持久化或向 LLM 泄露用户的原始窗口标题或隐私数据（前台窗口感知仅在本地内存归类为粗粒度场景枚举）。
  - 严禁把系统音频采样做成高 CPU 占用的重轮询，导致编辑器卡顿或巡游掉帧/回弹。
  - 严禁在用户确认前推送 GitHub 或修改 `awesome-dsh-plugin` 仓库。

---

## 2. 方案对比与选定（Approaches）

在头脑风暴阶段评估了两种方案：

| 维度 | 方案一：轻盈音乐伴侣版 | 方案二：全感官桌面伙伴版（**用户选定**） |
|------|------------------------|------------------------------------------|
| 音乐联动 | 系统音频节拍 + SMTC 歌名控制 + 本地点唱机 + 放松氛围音 | 同左（完整包含） |
| 动作与立绘 | 12 套双画风立绘 + 12 种自主待机 + 动作轮盘 | 同左（完整包含） |
| 状态感知范围 | AI 状态 + 音乐 + 键鼠 AFK + 时段 + 宠物数值（不读前台窗口） | **在方案一基础上增加纯本地内存前台窗口场景分类**（写代码 / 听歌 / 看视频 / 阅读浏览 / 打游戏），且提供一键开关 |
| 玩法扩容 | Lv.30 + 4 套新装 + 2 新小游戏 + 扭蛋图鉴 + 18 成就 + 奇遇 | 同左（完整包含） |
| 权衡取舍 | 隐私面最小，但平时切换软件时缺少情境共鸣 | 活人感最强，通过“纯本地内存枚举 + 默认可关闭开关”兼顾隐私与体验 |

用户明确选择 **方案二**，并强调 **Antigravity 与 DSH 双端均可用、且老版本用户能够无缝更新**。

---

## 3. 总体架构与双端共享核心

为了避免 `bin/pet-mcp-server.mjs` 与 `dsh/index.mjs` 继续重复维护状态合并和新增音乐逻辑，v6.0 抽取两个零依赖共享 ES Module，供双端共同调用：

```text
starlight-gemini-pet-plugin/
├── bin/
│   ├── pet-state.mjs          # [新增] 共享全局存档读写、v3→v4 无缝迁移、防回退/字段级时间戳合并、30级称号表
│   ├── music-service.mjs      # [新增] 本地音乐目录安全扫描、Windows SMTC 歌名读取、媒体键控制、live_context 桥接、无头感知进程托管
│   ├── win_media_core.py      # [新增] 共享零依赖 Windows 核心（CoreAudio 25Hz 节拍 + SMTC + 本地音频播放 + 场景/AFK 内存分类）
│   ├── win_sensor_daemon.pyw  # [新增] 无头轻量感知守护（仅当 floating-pet.pyw 未运行且 DSH/Antigravity 请求实时节拍或本地播放时按需拉起，空闲 3 分钟自动退出）
│   ├── llm-chat.mjs           # [保留] 多环境变量自动发现、多厂商 LLM 对话与用量统计
│   ├── pet-mcp-server.mjs     # [升级] Antigravity MCP Server：复用 pet-state/music-service + 新增音乐/实时上下文工具 + 旧版悬浮宠自动热更新
│   └── floating-pet.pyw       # [升级] Win32 GDI+ 32-bit 透明悬浮宠：导入 win_media_core + 12 动作 + 12 换装 + 12 自主待机 + 节拍律动
├── dsh/
│   ├── index.mjs              # [升级] DSH Cordis 宿主：复用 pet-state/music-service + HTTP 音频 Range 流媒体/音乐控制/live-context API + DSH AI 状态细化推送
│   └── client.js              # [升级] DSH 前端：ASSET_VER=600 + 持久化背景点唱机与频谱引擎（关弹窗不中断播放）+ 12 动作/12 换装 + 12 自主待机 + 音乐节拍律动 + 5 个官方槽位完整保留
├── app/
│   └── pet-mcp-app.html       # [重建] 由 gemini_pet.html + 从现有包提取并增量扩展的 MCP Bridge 组装（目标体积 ≤ 2.4 MB）
└── assets/
    ├── sprites/*_hi.png         # 12 套 768×768 零白边原版立绘（悬浮宠与 DSH 原生加载）
    ├── sprites_pixel/*_hi.png   # 12 套 768×768（6× 预放大无锯齿）体素立绘
    ├── outfits/*_hi.png         # 11 套可叠加原版换装 PNG（+ classic 默认共 12 套）
    └── outfits_pixel/*_hi.png   # 11 套可叠加体素换装 PNG
```

### 运行时零依赖约束
- **Node.js 端**：仅使用 `node:fs`, `node:path`, `node:os`, `node:http`, `node:crypto`, `node:child_process`, `node:url`。`package.json` 保持无任何 `dependencies`。
- **Windows Python 悬浮宠端**：仅使用系统自带 Python 3.12 标准库 + `ctypes` 调用系统 DLL（`gdiplus.dll`, `user32.dll`, `gdi32.dll`, `ole32.dll`, `winmm.dll`）。

---

## 4. 核心功能详细设计

### 4.1 12 套双画风立绘、12 套换装与 12 种自主待机系统

#### A. 立绘动作扩展（6 → 12 套，原版 & 体素双套 768×768 零白边 PNG）
保留现有 6 套（`idle`, `pat`, `poke`, `eat`, `cheer`, `sleep`），新增 6 套：
1. `music`：戴紫金星芒耳机、闭眼陶醉微笑、音符漂浮（听歌/点唱机/跟唱专用）。
2. `code`：专注抱着迷你星光笔记本敲键盘（AI 写代码/调用工具/主人编程场景专用）。
3. `shy`：双颊绯红、小手捂半脸偷看（被连续夸奖/记忆翻牌猜错/动作轮盘比心害羞专用）。
4. `curious`：举着星芒放大镜歪头探查（AI 思考/等待审批/探索奇遇/排查问题专用）。
5. `yawn`：揉眼打哈欠、半眯困倦眼神（深夜提醒/精力偏低/AFK 犯困专用）。
6. `sulk`：双手抱胸鼓腮帮微撅嘴（被冷落生小气/饿肚子抗议/工具报错委屈专用）。

*美术一致性与体积控制（工程裁定）*：
- 磁盘资源（供 Windows 悬浮宠与 DSH 端直接加载）：以原角色上传图及现有 `idle_hi.png` 为严格参考，生成新 3×2 动作图集（原版 + 体素各一套），高精度去白边（zero halo），统一输出 `768×768` PNG（体素版采用最近邻 6× 预放大）。
- 内嵌卡片资源（`app/pet-mcp-app.html` 舞台展示尺寸约 174–240px）：内嵌 base64 WebP 采用 **原版 384×384 (q=86)** + **体素 128×128 无损配合 `image-rendering: pixelated`**，既保持 Retina 2× 锐利清晰，又将 24 张立绘总内嵌体积控制在约 0.5–0.8 MB、整页 HTML 保持在 **≤ 2.4 MB**（比 v5.2 更轻更快，杜绝 MCP 资源超限）。

#### B. 新增 4 套完全不重复的换装（8 → 12 套，工程裁定）
保留现有 8 套（`classic`, `berry` 草莓蝴蝶结, `crown` 星河王冠, `witch` 星空巫女帽, `halo` 异瞳圣光环, `headphones` 星云猫耳耳机, `goggles` 赛博护目镜, `foxmask` 祭典白狐面具），新增 4 套全新不重复品类换装（双端叠加 PNG + 卡片 SVG 同步）：
1. `maid_ribbon`：**星夜蕾丝女仆发带**（220🪙）
2. `beret`：**星空画家贝雷帽**（260🪙）
3. `flower_crown`：**樱雪星花环**（300🪙）
4. `angel_wings`：**星羽小翼**（380🪙，背后双翼 + 闪烁星辉装饰）

#### C. 12 种自主待机微动作状态机（三端统一逻辑）
当宠物处于非交互、非睡眠、非强音频蹦迪状态时，每 `7~16s` 按权重不重复触发一种微动作（持续 `1.6~4.0s` 后平滑回归柔和呼吸），所有变换均基于物理弹簧参数叠加，**绝不干扰巡游坐标或造成回弹抽搐**：
1. `breath_soft`（轻柔呼吸）
2. `ear_twitch`（狐耳机灵轻抖两下）
3. `look_around`（左右翻转张望 + 短切 `curious`）
4. `stretch`（向上伸大懒腰拉伸再轻弹落地）
5. `happy_hop`（开心小碎步原地二连跳）
6. `spin_twirl`（原地华丽转身 `scaleX` 翻转 + 星光粒子）
7. `tail_wag`（欢快扭动摇尾巴波浪）
8. `hum_tune`（哼歌轻摇 + 飘出 `♪` 音符）
9. `butterfly_chase`（追逐漂浮星蝶小幅度位移后回到原位）
10. `daydream_nod`（发呆轻点两次头，突然惊醒弹起）
11. `yawn_drowsy`（精力 < 45 或深夜时段自动触发 `yawn` + 飘 `zZ`）
12. `sulk_stomp`（饱食 < 30 或生小气时触发 `sulk` 小跺脚）

#### D. 手动快捷动作轮盘/面板
- **内嵌/侧边栏面板**：舞台顶部 HUD 新增 `🎭 动作` 按钮，点击展开紧凑动作弹层，一键触发 10 种表演（听歌摇摆、敲代码、害羞捂脸、侦探放大镜、打哈欠、鼓腮撒娇、猜拳、变魔术、唱歌、开始/停止巡游）。
- **DSH 悬浮宠**：悬浮底部工具胶囊升级为 `🎀面板 · 🎭动作 · 🎵音乐 · 🚶巡游 · 👾体素`（点击 `🎭动作` / `🎵音乐` 弹出自动防越界的小浮层，不遮挡输入框）。
- **Windows 透明悬浮宠**：右键菜单与双指/悬停动作条同步新增动作触发与音乐控制。

---

### 4.2 电脑音乐接入与实时节拍律动引擎

采用 **双模式融合架构**，覆盖“电脑外部放歌”与“宠物内部放本地歌”，并保证 Antigravity 沙箱 iframe 与 DSH Webview 双端均可顺畅体验。

#### 模式 A：系统音频实时节拍 + SMTC 歌名联动（支持网易云 / QQ 音乐 / 酷狗 / Spotify / B站 / 浏览器等）
1. **实时音量/节拍采集（CoreAudio WASAPI）与双端无头兜底（工程裁定）**：
   - 将 Windows CoreAudio `IAudioMeterInformation`（25Hz 采样，CPU < 0.1%）、SMTC 歌名读取、前景窗口场景分类、`GetLastInputInfo` AFK 计算与本地原生音频播放统一封装到共享零依赖模块 `bin/win_media_core.py`。
   - **当 `floating-pet.pyw` 运行时**：直接由 `floating-pet.pyw` 后台线程执行，零额外进程。
   - **当 `floating-pet.pyw` 未运行时（如纯 DSH 用户或关闭悬浮宠的 Antigravity 用户）**：`bin/music-service.mjs` 按需启动轻量无头守护 `bin/win_sensor_daemon.pyw`（复用同一套 `win_media_core.py`，且在双端超过 3 分钟无心跳轮询时自动退出），保证 **DSH 与 Antigravity 无论是否开启 Win32 悬浮宠，都能享受完整实时节拍律动、SMTC 歌名与前台场景感知**。
2. **当前曲目与播放器控制（Windows SMTC + 媒体键）**：
   - 后台每 `2.5s` 通过无弹窗 PowerShell WinRT (`GlobalSystemMediaTransportControlsSessionManager`) 读取当前播放曲目 `{ title, artist, status, sourceApp }`（若系统暂无 SMTC 会话则静默降级为仅节拍感知）。
   - 上一首 / 播放暂停 / 下一首通过 Win32 `keybd_event` 发送 `VK_MEDIA_PREV_TRACK (0xB1)` / `VK_MEDIA_PLAY_PAUSE (0xB3)` / `VK_MEDIA_NEXT_TRACK (0xB0)`，兼容几乎所有 Windows 音乐软件。
3. **跨端同步通道 (`live_context.json`) 与分级轮询频率（工程裁定）**：
   - `win_media_core.py` 原子写入 `~/.gemini/config/starlight-gemini-pet-data/live_context.json`（音频活跃时 250ms 刷新、静默时 1.5s 刷新），输出 `{ audioPeak, beatPulse, beatBpmEst, musicPlaying, trackTitle, trackArtist, sceneCategory, afkSec, jukeboxState, updatedAt }`。
   - **Windows 悬浮宠**：进程内直读 25Hz CoreAudio，零 RPC 延迟。
   - **DSH 前端 (`dsh/client.js`)**：轮询本地 HTTP `/gemini-pet/api/live-context`（音乐活跃时 250ms、静默时 1.5s）。
   - **Antigravity 内嵌卡 (`pet-mcp-app.html`)**：通过 MCP 工具 `pet_get_live_context` 以温和频率（**1.5s**）同步歌名、播放状态、能量与估测 BPM，避免高频 RPC 刷屏或限流；帧间结合估测节拍合成丝滑 60fps 律动，而在 iframe 本地选曲和放松氛围音模式下直接使用原生 60fps Web Audio `AnalyserNode`。
   - **MCP Bridge 构建方式（工程裁定）**：`assemble_v6.py` 从现有 `app/pet-mcp-app.html` 提取已验证的内置 MCP Bridge 并增量扩展通用 `callTool` 及音乐/上下文方法，无需重新联网拉取 npm 包。
4. **活灵活现的音乐反馈**：
   - 检测到系统正在播放音乐（SMTC 为 `playing`，或连续 1.5s 系统音频高于阈值）且开关开启时：
     - 宠物进入 **🎵 听歌律动状态**：自动切换 `music` 姿（高潮强节拍时穿插 `cheer` 跃起），按实时 `beatPulse` 产生踩点挤压回弹（`scaleX`/`scaleY` + 垂直弹跳）、左右摇摆、耳朵微弹，并在节拍点飘出彩色 `♪ ♫ ♬ ✨` 音符粒子。
     - 舞台/悬浮宠气泡边缘展示精巧的当前曲目标签（如 `🎵 正在听：xxx`）与迷你切歌按钮。
     - 每共同听歌满 90 秒自动微幅回复心情 `+1`（不刷星币，主打放松陪伴）。
   - 设置里提供 **「跟随电脑音乐律动」总开关** 及 **律动强度档位**（柔和 / 标准 / 蹦迪）。

#### 模式 B：内置「星光点唱机」（本地音乐文件夹 + 频谱 + 零文件放松氛围音）
在交互面板新增 **`🎵 音乐` 弹窗**（舞台顶部 HUD 新增 `🎵` 按钮），包含三个分页：
1. **电脑音乐库（本地文件夹扫描）**：
   - 默认扫描系统 `~/Music`（`C:\Users\<user>\Music`），支持用户添加/移除自定义本地音乐文件夹路径（持久化至 `pet_state.json` 的 `music.folders`），支持 `.mp3`, `.wav`, `.flac`, `.m4a`, `.ogg`, `.aac`。
   - **安全校验**：所有文件流读取必须通过 `path.resolve` 严格校验位于已授权音乐目录内且扩展名在音频白名单内，杜绝路径穿越。
   - **双端播放与后台持久化路径（工程裁定）**：
     - **DSH 端（关弹窗不中断播放）**：`<audio>` 播放引擎、Web Audio `AnalyserNode` 24 柱频谱与 3 种放松氛围音合成器全部**提升至常驻 `shell.overlay`（`dsh/client.js`）**，通过 `/gemini-pet/api/music/stream?id=...`（完整支持 `Range` 206 拖拽进度）播放，并与内嵌/弹窗 iframe（`pet-mcp-app.html`）通过 `postMessage` 双向同步播放控制与实时频谱。用户选好歌后关掉面板弹窗，音乐照常播放、桌宠继续踩点跳舞，并可从桌宠悬浮 `🎵` 迷你条切歌/暂停。
     - **Antigravity 内嵌/侧边栏端**：
       - **本地选曲/选文件夹按钮**（`<input type="file" accept="audio/*" multiple>`）：浏览器沙箱内直接 `URL.createObjectURL` + Web Audio `AnalyserNode` 零障碍播放（原生支持 mp3/wav/flac/m4a/ogg/opus）并驱动 24 柱频谱。
       - **电脑音乐目录直放（完整播放控制）**：通过 MCP 工具 `pet_music_play` / `pet_music_control` 向 `win_media_core.py`（由运行中的悬浮宠或无头守护承载）发送指令，支持 **播放/暂停/停止/上一首/下一首/音量调节/列表自动续播**；Windows 原生播放器采用 WPF `MediaPlayer`（兼容 mp3/wav/m4a/wma/flac）+ `winmm.dll` 兜底（mp3/wav；若用户选中 `.ogg` 则在前端提示使用本地选曲按钮播放），播放声音自动被 CoreAudio 实时抓回驱动律动。
2. **系统正在播放（外接播放器遥控）**：
   - 展示当前 Windows 正在播放的歌名、歌手、播放状态与实时音量电平条，支持直接点上一首 / 暂停播放 / 下一首，以及切换律动灵敏度。
3. **放松氛围音（无需任何本地文件即可用）**：
   - 纯 Web Audio API 合成 3 种轻柔助眠/放松音景：**🌌 星光八音盒**、**🌧️ 窗边微雨**、**☕ 深夜 Lo-Fi 暖弦**，同样接入 `AnalyserNode` 实时频谱并驱动宠物轻柔闭眼摇摆。

---

### 4.3 全感官本地状态感知系统（方案二）

#### 状态优先级与防打扰节流
优先级：`用户直接交互/小游戏` > `AI 实时协作事件` > `音乐律动` > `宠物危急状态（饿/困/生小气）` > `前台场景 & AFK & 时段响应` > `自主待机微动作`。
- 自动触发的主动气泡严格遵守冷却时间（常规场景切换 ≥ 90s、久坐提醒 ≥ 90min、同一场景不重复刷屏），不干扰正常工作流。

#### 四大感知维度
1. **AI 协作状态（工程裁定边界）**：
   - **DSH**：通过官方 Cordis `agents` 钩子监听全部主对话状态：`thinking` → `curious` 拿放大镜思考；`tool` → `code` 敲键盘伴工；`approval` → `curious` 挥手提醒“主人需要你点确认哦”；`done` → `cheer` 欢呼庆祝；`error` → `sulk`/`shy` 暖心安慰并陪伴排查。
   - **Antigravity**：遵循合规边界（绝不探测未文档化的 IDE 内部接口），追踪 `pet-mcp-server.mjs` 自身的聊天/工具请求状态与现有 `telemetry_snapshot.json` 额度状态（`thinking` / `done` / `quota_low`），同时结合本地前台 `coding` 场景与键鼠活跃状态实现自然伴写反馈。
2. **本地前台窗口场景感知（纯内存枚举，默认开启、设置可一键关闭，工程裁定）**：
   - `win_media_core.py` 每 2.5s 通过 `GetForegroundWindow` + 进程名映射为 6 个粗粒度类别之一：`coding` / `music` / `video` / `gaming` / `reading` / `other`。
   - 对主流浏览器进程（`chrome.exe`, `msedge.exe`, `firefox.exe`），**仅在函数局部内存中**读取一次 `GetWindowTextW` 做关键词归类（如哔哩哔哩/YouTube/爱奇艺 → `video`；网易云/QQ音乐/Spotify 网页版 → `music`；GitHub/localhost → `coding`），归类后**立即丢弃原始标题字符串**。
   - **严格隐私红线**：原始窗口标题与完整路径**永不写入磁盘、永不进入 `live_context.json`、永不写日志、永不发给任何网络或 LLM 接口**。
   - 各场景对应差异化姿态与暖心互动（如 `coding` 切换 `code` 陪敲代码、`music` 自动进入 `music` 摇摆、`gaming` 切换 `cheer` 助威加油、`video` 悠闲吃零食看剧）。
3. **键鼠活跃 / AFK 与久坐提醒**：
   - 通过 Win32 `GetLastInputInfo` 计算空闲秒数：空闲 ≥ 5 分钟进入发呆/打哈欠，≥ 15 分钟自动蜷起来小憩（`sleep` + 飘 `zZ`），键鼠恢复活动时立刻元气醒来打招呼（`cheer`）。
   - 连续活跃编程 ≥ 90 分钟时温柔提醒喝水伸懒腰。
4. **时段作息与宠物自身状态**：
   - 早安（6–9）、午饭（12–13）、下午茶（15–17）、晚间放松（19–22）、深夜护肝（23–4，触发 `yawn` 催睡）。
   - 保持现有真实物理校验（空精力拒绝对抗运动/打工、空饱食抗议、长时间忽略触发 `sulk` 生小气）。

---

### 4.4 玩法与养成内容大扩容

1. **修复 `Lv.12 undefined` 并扩展至 Lv.30**：
   - 统一由 `bin/pet-state.mjs` 与前端共用 30 级称号表（Lv.1 `初遇星光` … Lv.12 `星海永恒守望` … Lv.20 `星穹协奏大师` … Lv.30 `星穹双子唯一契约`），所有称号读取强制安全钳位，彻底根除 `undefined`。
   - 经验曲线：`xpNeeded(lv) = 80 + (lv - 1) * 35`（Lv.12 之后平滑递增，已有 Lv.12 存档无缝延续升级）。
2. **新增 2 个趣味小游戏**（整合进游乐场 `🎮` 弹窗，现共 4 款）：
   - **🎵 星光节拍拍（Rhythm Tap）**：4 键（`D/F/J/K` 或鼠标点击）节奏下落音符小游戏，支持自带轻快节拍或随当前点唱机音乐节奏游玩，按连击与准度奖励星币、心情与经验。
   - **✨ 记忆星图（Memory Match）**：4×3 星光翻牌配对游戏，配对成功触发 `cheer` 粒子、失误触发 `shy` 捂脸，通关奖励星币与经验。
3. **🎰 星光扭蛋机 & 16 件纪念物图鉴**：
   - 60🪙 一抽 + 每日首次免费抽，包含 16 件专属纪念物（R 8 件 / SR 5 件 / SSR 3 件，如「异瞳星尘瓶」「黑胶星光唱片」「深夜咖啡杯」「双子星怀表」等），重复抽中返还 35🪙 + 15 XP。
   - 在 **📖 图鉴与成就** 弹窗展示纪念物收藏进度与故事短句。
4. **🏆 成就系统扩容（6 → 18 项）+ 领奖机制**：
   - 覆盖听歌时长、小游戏高分、换装收集、扭蛋图鉴、打工勤奋、深夜陪伴、等级里程碑等，解锁后可一键领取星币奖励。
5. **🎁 7 日连续签到 & 舞台随机奇遇**：
   - 连续签到递增奖励（30🪙 → 120🪙 + 免费扭蛋券感体验）；每 15~25 分钟在舞台/悬浮宠旁有概率漂浮一个可点击的随机奇遇图标（流星许愿 / 神秘零食盒 / 音符精灵），点击触发专属小剧情与奖励。

---

## 5. 无缝升级与向后兼容设计（v5.x → v6.0.0）

确保 Antigravity 与 DSH 老用户覆盖更新后**零报错、零掉档、零手动清理缓存**：

1. **存档 Schema 自动迁移（`schemaVersion: 3 → 4`）**：
   - `bin/pet-state.mjs` 的 `normalizeState()` 接收任何 v1/v2/v3 旧存档，保留全部原有字段（`level`, `xp`, `coins`, `unlockedOutfits`, `unlockedToys`, `inventory`, `stats`, `floating`, `layout`, `spriteStyle`, `outfit`），仅补齐新增的 `preferences`、`music`、`collection` 与新增 `stats` 计数。
   - 所有新增数值（`songsListened`, `rhythmBest`, `memoryWins`, `gachaTotal`, `actionsPlayed`）及集合（`keepsakes`, `claimedAchievements`）全部纳入**单调递增/并集防回退保护**，多标签页或多工作区并发写入绝不丢进度。
   - `fieldTimestamps` 新增 `preferences` 和 `music` 字段级时间戳，避免旧标签页被动保存覆盖用户刚改好的音乐目录或感知开关。
2. **旧版悬浮宠自动无缝热更新**：
   - `floating-pet.pyw` 启动时将 `{ pid, version: "6.0.0", startedAt }` 写入 `~/.gemini/config/starlight-gemini-pet-data/floating_pet_runtime.json`。
   - 当老用户从 v5.2 升级到 v6.0 并再次打开小宠物时，`pet-mcp-server.mjs` 检查运行中悬浮宠的版本：若缺失或版本 `< "6.0.0"`，先平滑结束旧版 `floating-pet.pyw` 再拉起新版 `v6.0.0`，用户无需手动杀进程或重启电脑。
3. **DSH 与 Antigravity 打包与槽位兼容**：
   - `package.json` 保持 `name: "dsh-starlight-gemini-pet"`、升级 `version: "6.0.0"`、保留现有 `exports` / `dsh.bundle.patch` / `peerDependencies`，新增模块全部位于已包含的 `bin/` 与 `dsh/` 目录内。
   - `dsh/client.js` 升级 `ASSET_VER = "600"`，自动刷新浏览器/Electron 静态资源缓存；保留全部 5 个官方 UI 槽位与 API 路由（仅做增量扩展，不破坏旧接口）。
   - `plugin.json` 保持 `name: "starlight-gemini-pet"`、升级 `version: "6.0.0"`；MCP 保留原有 5 个工具签名，新增音乐/实时上下文工具均为向后兼容增量。

---

## 6. 留给实现计划的细化决策（Left to Builder）

以下实现细节可在编写实施计划与代码时合理裁定，不影响产品形态：
- 6 套新立绘与 4 套新换装的具体提示词微调、背景抠图参数及叠加锚点微调像素。
- 3 种 Web Audio 放松氛围音的具体和弦音高、滤波器截止频率与包络参数。
- 16 件扭蛋纪念物、18 项成就、30 级称号与随机奇遇的具体文案润色与数值平衡微调。
- 弹窗内部 CSS 细节排版与暗色/浅色主题变量自适应。

---

## 7. 验证与本地检查清单（发布前门禁）

在把版本交给用户本地检查之前，必须全部通过以下验证：
1. **语法与构建校验**：`node --check` 检查所有 `.mjs` / `.js`（含 `pet-state.mjs`, `music-service.mjs`, `pet-mcp-server.mjs`, `dsh/index.mjs`, `dsh/client.js`, 内嵌 HTML JS）；`python -m py_compile bin/floating-pet.pyw`；`assemble_v4.py`（升级适配 v6.0）重建 `app/pet-mcp-app.html` 且缺失 DOM ID = 0。
2. **无缝升级回归测试**：使用用户真实存档快照的副本（Lv.12+、星币、8 套换装、背包、聊天记录）验证 `v3 → v4` 迁移 100% 无损且无 `undefined` 称号；验证旧进程自动替换。
3. **音乐引擎实测**：验证 `music-service.mjs` 扫描本地目录与路径穿越拦截；验证 CoreAudio 实时电平与 SMTC 读取在无歌曲/有歌曲两种状态下均不报错；验证 DSH Range 音频流接口与 Antigravity 放松氛围音正常。
4. **双端本地同步部署**：先停旧 `pythonw` → 同步至 `C:\Users\25028\.gemini\config\plugins\starlight-gemini-pet\` → 拉起新版悬浮宠确认窗口存活 → 精简同步至 `E:\ai\dsh1-home\local-plugins\dsh-starlight-gemini-pet\`。
5. **严守本地边界**：确认 `git status` 未推送、无新远程 Tag/Release，随后交由用户亲自体验检查。
