# Changelog

All notable changes to **Starlight Gemini Pet** are documented in this file.

## [6.0.0] - 2026-12-29

### Added (全感官音乐桌宠大升级 · Antigravity + DeepSeek Harness 双平台无缝升级)
- **🎵 电脑音乐实时律动 + 星光点唱机（零第三方依赖）**：
  - **系统音频实时踩点（Windows CoreAudio WASAPI `IAudioMeterInformation`）**：无论使用网易云、QQ 音乐、酷狗、Spotify、B站还是网页播放音乐，悬浮宠、Antigravity 内嵌卡与 DSH 伴生宠都会实时抓到节拍起伏、自动切入听歌姿、踩点蹦跳摇摆并飘出彩色音符；
  - **系统歌名感知与切歌遥控（Windows SMTC + 媒体键）**：实时显示正在播放的曲目名称与音量电平，支持一键上一首 / 播放暂停 / 下一首与 3 档律动灵敏度（柔和 / 标准 / 蹦迪）；
  - **星光点唱机与 3 种零文件放松氛围音**：支持扫描电脑本地音乐文件夹（默认 `~/Music`，可自由增删自定义目录，含严格路径穿越防护）+ 直接导入本地歌曲，内置「🌌 星光八音盒」「🌧️ 窗边微雨」「☕ 深夜 Lo-Fi 暖弦」实时 24 柱 Web Audio FFT 频谱；DSH 端将播放引擎提升至常驻 `shell.overlay`，关闭面板弹窗后音乐照常播放不断流。
- **🎭 12 套双画风动作 + 12 套换装 + 12 种自主待机微动作**：
  - 原版（768×768）与体素（128×128→6× 768×768）新增 6 套全新动作：`music`（戴耳机听歌）、`code`（抱星光小本本敲代码）、`shy`（害羞捂脸）、`curious`（举放大镜探查）、`yawn`（软萌打哈欠）、`sulk`（鼓腮闹小气）；
  - 换装扩充至 12 套：新增 **星夜女仆发带 / 星空贝雷帽 / 樱雪星花环 / 星羽小翼**（星羽小翼智能分层渲染于角色背后）；
  - 升级 12 种自主待机微动作状态机（抖狐耳、左右张望、伸懒腰、开心二连跳、转身撒星、摇尾巴、轻哼小曲、追光蝶、发呆点头惊醒、犯困哈欠、生小气跺脚）与一键 `🎭 动作` 轮盘。
- **🌐 全感官本地状态感知（纯内存隐私保护，一键开关）**：
  - 融合 DSH AI 协作状态（思考→放大镜、工具→敲代码、待审批→提醒、完成→欢呼、报错→委屈陪伴）、音乐节拍、纯本地内存前台场景分类（写代码 / 听音乐 / 看视频 / 打游戏 / 阅读浏览，原始窗口标题用完即弃绝不落盘上传）、键鼠 AFK 挂机自动打盹、连续编码 90 分钟护眼提醒与深夜护肝催睡；
  - 纯 DSH 或隐藏 Win32 悬浮宠用户按需自动启动轻量无头感知守护（空闲 3 分钟自动退出）。
- **🎮 玩法与成长全面扩容**：
  - 等级上限提升至 **Lv.30**（30 个专属称号并彻底根治 `Lv.12 undefined`）；
  - 游乐场新增 **🎵 星光节拍拍（D/F/J/K 音游）** 与 **✨ 记忆星图（4×3 翻牌）**；
  - 新增 **🎰 星光扭蛋机 & 16 件纪念物图鉴**、**🏆 18 项可领奖成就**、**🎁 7 日递增连续签到** 与 **🌠 舞台随机奇遇**。

### Seamless Upgrade (v5.x → v6.0.0 无缝升级保障)
- 抽取双端共享零依赖核心 `bin/pet-state.mjs`、`bin/music-service.mjs` 与 `bin/win_media_core.py`；
- `schemaVersion: 3 → 4` 无损自动迁移，老用户 Lv.12+ 等级、星币、换装、背包、API 配置与聊天记录 100% 保留；
- 新增 `floating_pet_runtime.json` 版本检测，升级后自动平滑热替换旧版悬浮宠进程；DSH 静态资源自动刷新（`ASSET_VER = "600"`）。

## [5.2.0] - 2026-12-23

### Added (Antigravity + DeepSeek Harness 双平台重磅升级)
- **🎨 双画风超清重制一键切换（2K 高清原版 / 👾 HD 像素体素风）**：
  - **2K 高清原版**：重新提取 **768×768** 边缘保真去噪 + 线条加深锐化 + 零白边/零封闭白块精细抠图母版（HTML 内嵌 640×640 q95 WebP），修复欢呼姿势裙摆蕾丝微小误抠点，4K 屏放大至 `420px` 依然锐利通透；
  - **HD 像素体素风**：全新打造 6 姿态 + 配套像素换装 **128×128 规整调色板点阵 → 6× 整数预放大 768×768 母版**（HTML 内嵌 512×512 无损 WebP），取消非整数倍率下的 `NearestNeighbor / pixelated` 扭曲条纹，任何缩放倍率与 DPI 下像素块均方正均匀无闪烁；
  - Antigravity 内嵌卡片、Windows 桌面悬浮宠、DeepSeek Harness (DSH) 挂件三端实时同步画风。
- **✨ Windows 桌面悬浮宠真抗锯齿渲染（Win32 GDI+ 32-bit `UpdateLayeredWindow`）**：
  - 彻底告别 Tkinter `-transparentcolor` 1-bit 锯齿，改用 Windows 原生 `gdiplus.dll` + `PixelFormat32bppPARGB` 每像素 8-bit 半透明合成；深色/浅色主题背景全部丝滑零锯齿，支持 4K/HiDPI 自动缩放清晰气泡与浮动粒子。
- **🎬 全端 60fps 弹簧物理动画 & 丝滑自主巡游模式**：
  - 桌面悬浮宠、Antigravity 内嵌卡片、DSH 伴生挂件全部升级二阶弹簧物理与平滑转身插值（`visualFacing`）+ 平滑高度过渡；
  - Windows 桌面宠升级 **16ms (~60fps)** 预缩放预合成 GDI+ 位图渲染 + 单次 `UpdateLayeredWindow` 原子位移，DSH 挂件改用纯 GPU 合成 `transform: translate3d(...)` 驱动位移；
  - 自主巡游状态机支持柔和 Q 版漫步（`walk`）、欢快小跳步（`hop_skip`）、停步好奇张望（`look_around`）与开心小跳撒星（`happy_hop`），支持 `composer` 与 `free` 双模式巡游。
- **🎮 趣味互动与游乐场大扩充**：
  - 新增接星糖大作战、剪刀石头布（三拍蓄力揭晓）、星光变魔术（蓄力爆发随机掉星币/零食/彩虹星尘）、唱歌打 call（踩点热舞 + 音符飘飞）、每日委托与多部位互动（摸狐耳、rua 尾巴彩蛋、戳脸颊），DSH 悬停快捷栏支持一键 `🎀面板 / ✊猜拳 / 🪄魔术 / 🎤唱歌 / 🚶巡游 / 👾体素`。
- **💬 原生 Edge `--app=` 独立快捷对话窗**：
  - 桌面悬浮宠双击或右键打开基于 Chromium `--app=` 的原生快捷对话窗口，完美支持 Windows 中文输入法（IME）、Markdown 渲染、一键切环境变量/全模型、额度计费条与快捷互动按钮。
- **🧩 DeepSeek Harness (DSH) 原生集成升级**：
  - 新增会话顶栏常驻 `🦊 Gemini娘 Lv.X` 快捷按钮（`conversation.session.header.utilities`）、`/gemini-pet` 对话内嵌卡片（`conversation.chat.commandview`）、`tool.call.toolview`、`conversation.chat.turnTail` 及 `ReactDOM.createPortal` 顶层弹窗，支持贴合对话框上方与自由拖拽双模式。

### Fixed
- **修复巡游模式抽搐、狂跳发癫与移动弹回原位**：
  - 彻底修复 DSH 巡游期间因 `1.2s` 轮询/粒子/气泡触发 React 重渲染覆写坐标 Ref 导致的「移动弹回原位」；
  - 移除原高频 10Hz 镜像翻转 `twirl` 与过快步频，彻底消除双端巡游狂跳抽搐；
  - 桌面悬浮宠统一 `current_bob` 消除冒泡/换表情 1 帧下坠闪烁，按屏幕可视边界动态巡逻不再撞右墙。
- **修复「DSH 点了体素过一分钟变回原版」与「拖拽桌面悬浮宠被拉回原位置」**：
  - 引入 `fieldTimestamps`（`spriteStyle` / `outfit` / `floating`）字段级时间戳防冲突合并与 `_passive: true` 被动写入保护；桌面宠拖拽起手自动吸收巡游偏移并在松手时盖章落盘。
- **修复切换对话偶发消失**：增加 `allowDisableFloating` 防护、1.5s 焦点防抖、跳过置顶兄弟窗口防止沉底、移除 DSH 瞬时 404 永久隐藏逻辑。
- **修复 4K/HiDPI 下快捷对话窗跑到屏幕外**：按显示器 `rcWork` 物理工作区与 DPI 比例换算 DIP 坐标，并在启动后通过 Win32 `SetWindowPos` 强制拉回当前显示器可视区内。
- **修复 `Lv.12 undefined` 称号显示 & 清理界面文案**：扩充 `LEVEL_TITLES` 至 Lv.12 并安全钳位；将「图2/图3/图4」全部替换为清晰的「切换显示位置 / 窗口右下角 / 输入框上方 / 对话内嵌」。

## [5.1.0] - 2026-12-22

### Added
- **🐳 DeepSeek Harness (`dsh`) 原生插件支持**：新增 `package.json`（`dsh-starlight-gemini-pet`）、`cordis.patch.yml`、`dsh/index.mjs` 与 `dsh/client.js`，无需修改原插件即可直接安装进 DSH Desktop / Web：
  - `shell.overlay` 原生可拖拽 Gemini 娘伴生挂件（同步 8 套换装，实时响应 DSH `session/event` 思考、工具调用、审批提醒、任务完成与报错，支持尺寸切换、收起角落胶囊与右键菜单）；
  - 内置 `/gemini-pet/app` HTTP 桥接弹窗，双击或输入 `/gemini-pet` 直接在 DSH 内打开完整的养成/商店/打工/多环境变量 API 聊天/观测台卡片，与 Antigravity 实时共享同一份全局存档；
  - 注册 DSH 斜杠命令 `/gemini-pet`、Agent 工具 `gemini_pet_say` / `gemini_pet_open` 及内置 Skill。

## [5.0.0] - 2026-12-22

### Added
- **📊 观测台（Antigravity 额度 + API 费用）**：新增双页签观测台（`📡 额度与费用` / `🏆 成长成就`），实时读取 Antigravity 套餐积分、Gemini 与 Claude/GPT 模型组 5h/周剩余比例与倒计时；自动统计本对话及累计各模型真实 Token（含缓存命中与推理 Token）并估算美元/人民币（`$ / ¥`）费用，支持按模型分项账单与一键清零。
- **🔎 全模型动态拉取 & 11 家主流预设**：内置 DeepSeek、Gemini、OpenAI/中转站、硅基流动、Kimi、通义千问、智谱 GLM、OpenRouter、Groq、xAI Grok、Ollama 共 11 家预设；新增 `fetch_provider_models` 一键拉取接口全部模型，并支持搜索过滤与快速切换。
- **💢 主动搭话与「生小气」情绪机制**：悬浮小窗与内嵌卡片会定时主动冒气泡搭话（撒娇、提醒饥饿/疲惫或播报额度），38 秒未回应会进入 `💢 生小气中` 状态并缓慢掉心情，摸头、喂食或聊天即可哄好。
- **💬 悬浮桌宠独立原生快捷对话窗**：拆分为独立的标准 Windows 原生窗口进程（`floating-pet.pyw --quick-chat`），自带单实例锁、顶部环境变量切换与全部模型下拉框。

### Fixed
- 修复 Windows 无边框悬浮窗口派生的 `Toplevel` 快捷对话弹窗无法获取键盘焦点与中文输入法（IME）失效的问题。
- 修复精力值/饱食度归零后仍可继续玩玩具和打工的问题，补齐真实体力/饱食度消耗与饥饿/疲惫/狂戳脸掉心情逻辑。
- 修复 `updateUI()` 中状态胶囊变量引用错误导致内嵌 MCP App 初始化中断的问题。
- 修复本地代理地址被误判为免费或清空环境变量 Key 的边界问题。

## [4.1.0] - 2026-12-22

### Added
- 自动扫描本机 13+ 常见大模型环境变量及自定义 `*_API_KEY`，支持聊天顶栏一键秒切并按渠道记忆模型与 Base URL，环境变量明文绝不落盘或暴露给前端。

## [4.0.0] - 2026-12-22

### Added
- 内置多 API 聊天室与滑动上下文 / 多会话记忆，支持狐耳娘化、专业助手、自定义人设切换，聊天回复联动宠物表情与星币奖励。

## [3.1.0] - 2026-12-22

### Added
- 支持三位置自由切换（窗口右下角、聊天输入框正上方、对话内嵌/侧边栏），Windows 透明悬浮桌宠自动跟随 Antigravity 窗口置顶并同步 8 套换装。

## [3.0.0] - 2026-12-22

### Added
- 跨工作区全局原子存档（防回退合并，切换项目永不掉级）、星币赚钱打工、市场商店、8 套换装、8 种美食、3 种互动玩具与番茄钟陪写。
