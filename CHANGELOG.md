# Changelog

All notable changes to **Starlight Gemini Pet** are documented in this file.

## [5.5.1] - 2026-12-23

### Fixed (Antigravity + DeepSeek Harness 双端巡游模式彻底修复)
- **🔧 彻底修复 DSH 巡游模式「抽搐、移动弹回原位、移动弹回原位」**：
  - 根因定位：DSH 伴生挂件在巡游期间，每次 `1.2s` 轮询 `setData` 或粒子/气泡/悬停触发 React 重渲染时，渲染体把 `composerOffRef.current = composerOffsetX` / `posRef.current = pos` 重新覆盖回了巡游前的旧坐标，导致每隔半秒到一秒就被弹回起点！
  - 修复：巡游期间严格保护实时坐标 Ref 不被旧 React state 覆盖，同时拖拽松手持久化直接读取最新 Ref 坐标，巡游移动全程丝滑连续、绝不回弹。
- **🎬 彻底消除双端巡游「狂跳发癫 / 抽搐」**：
  - 移除原先每秒 9–10 次瞬间左右镜像闪烁的 `twirl` 状态（`Math.floor(t * 10) % 2` + `sin(t * 18) * 12°`），改为柔和自然的单次开心小跳（`happy_hop`）；
  - 将 `walk` 与 `hop_skip` 步频下调为舒适治愈的 Q 版步态（`5.2` / `6.8 rad/s`，柔和起伏 `5.5px` / `10.5px`，自然摆角 `±4°` / `±5.8°`），并加入平滑转身插值（`visualFacing`）与平滑高度过渡（`current_bob` / `bob`）；
  - `look_around` 改为停步后自然转头一次，不再高频左右抖动。
- **🪟 修复 Antigravity 桌面悬浮宠巡游时的边缘撞墙与微抽搐**：
  - 统一 `self.current_bob` 到 `render_gdip_frame()` 中，彻底消除冒泡/换表情瞬间少算起伏高度导致的 1 帧下坠闪烁；
  - 巡游范围按当前显示器实际可视边界 `[min_off, max_off]` 动态计算，靠右侧停靠时开局直接向左巡逻，不再对着屏幕右边界撞墙卡住；
  - 巡游期间 `reposition_for_anchor` 仅吸收 Antigravity 窗口真实大位移（`>=4px`）且节流至 800ms，绝不中途抢夺或拉扯 `win_x`。

## [5.5.0] - 2026-12-23

### Fixed & Improved (Antigravity + DeepSeek Harness 双端同步)
- **🎨 原版与体素双画风清晰度全面升级（Antigravity 内嵌/悬浮宠 + DSH 全部生效）**：
  - 原版立绘升级为 **768×768** 边缘保真去噪 + 线条加深锐化母版（HTML 内嵌 640×640 q95 WebP），修复欢呼姿势裙摆蕾丝微小误抠点，即使放大至 `420px` 仍锐利通透；
  - 像素体素风重制为 **128×128 规整调色板点阵 → 6× 整数预放大 768×768 母版**（HTML 内嵌 512×512 无损 WebP），取消非整数倍率下的 `NearestNeighbor / pixelated` 扭曲条纹，任意缩放倍率与 4K DPI 下像素块都方正均匀无闪烁。
- **🚀 巡游模式彻底告别掉帧（全端真 60 FPS）**：
  - Windows 桌面悬浮宠帧率由 32ms（~30fps）提至 **16ms（~60fps）**，按目标尺寸预缩放 GDI+ 位图，巡游移动期完全跳过 `EnumWindows` / `Tk geometry` 重排与双倍重绘，直接由单次 `UpdateLayeredWindow` 原子平滑位移；
  - DSH 伴生挂件改用纯 GPU 合成 `transform: translate3d(...)` 驱动位移，移除巡游中每 0.35s 的 React `setState` 强制重渲染，丝滑无卡顿。
- **🔒 修复「DSH 点了体素一分钟变回原版」与「拖拽桌面悬浮宠被拉回原位置」**：
  - 引入 `fieldTimestamps`（`spriteStyle` / `outfit` / `floating`）字段级时间戳保护与被动同步标记 `_passive: true`；Antigravity 内嵌卡片后台状态衰减改为每 15s 被动写入，绝不覆盖 DSH 刚切换的体素画风或桌面悬浮宠刚拖放的新坐标；
  - 桌面悬浮宠拖拽起手自动吸收巡游偏移并在松手时立刻盖章持久化，彻底根除拖拽回弹。
- **🏷️ 清理历史界面文案**：将所有界面、菜单、气泡与工具文案中的「图2 / 图3 / 图4」统一改为清晰直观的「切换显示位置」「窗口右下角」「输入框上方」「对话内嵌」。

## [5.4.0] - 2026-12-23

### Added & Improved
- **✨ Windows 桌面悬浮宠彻底消除锯齿（Win32 GDI+ `UpdateLayeredWindow` 32-bit 真抗锯齿）**：
  - 告别 Tkinter `-transparentcolor` 1-bit 锯齿，改用 Windows 原生 `gdiplus.dll` + `PixelFormat32bppPARGB` 每像素 8-bit 半透明合成；深色/浅色主题背景全部丝滑零锯齿，支持 4K/HiDPI 自动缩放清晰气泡与浮动粒子。
- **🎬 全端弹簧物理动画 & 自主巡游状态机（彻底告别生硬动作与平移）**：
  - 桌面悬浮宠、Antigravity 内嵌卡片、DSH 伴生挂件全部升级二阶弹簧物理（真实 Q 弹回弹压扁/拉伸/倾斜）；
  - 巡游模式升级为真实自主行为状态机（`walk` 弹跳步态+左右朝向翻转+迈步倾角+星光脚印 / `hop_skip` 开心双连跳冲刺 / `look_around` 停步左右张望冒泡 / `twirl` 转圈撒星）；
  - 趣味互动全面加戏：猜拳三拍蓄力颠簸再揭晓胜负、星光变魔术旋转蓄力爆发环形星尘、唱歌打 call 多段左右踩点热舞+音符飘飞、摸狐耳/rua 尾巴/戳脸颊/投喂各有专属弹性反馈。
- **🧩 DSH 彻底解决「打不开完整互动面板」与「巡游无反应」**：
  - 注册官方 `tool.call.toolview` (`gemini_pet_open`) + `conversation.chat.turnTail`（即使 DSH 折叠工具行，完整 2 栏互动卡片仍直接展示在 AI 回复正下方！）+ `ReactDOM.createPortal` 顶层弹窗；
  - 修复 DSH 巡游模式仅限 `composer` 模式且未命中输入框时静默失效的问题，现在 `composer` 与 `free` 模式下均可一键流畅巡游，并新增悬浮快捷栏 `🎤唱歌` / `🚶巡游`。

### Fixed
- **修复 4K/HiDPI 下快捷对话窗跑到屏幕外**：按显示器 `rcWork` 物理工作区与 DPI 缩放比换算 DIP 传参，清理 Chromium 旧坐标缓存，并在启动后通过 Win32 `SetWindowPos` 二次校验拉回当前显示器可视区内。
- **修复 `Lv.12 undefined` 称号显示**：扩充 `LEVEL_TITLES` 至 Lv.12（`星穹守护者` / `星海永恒之约`）并全处安全钳位。

## [5.3.0] - 2026-12-23

### Added & Fixed
- **2K 零白边精细抠图 + 192×192 HD 像素体素风**：清理发丝夹缝封闭白块与暗底浅色白边，像素体素网格升至 192×192。
- **原生 Edge `--app=` 快捷对话窗**：彻底解决 Tkinter 中文输入法与底部输入框被裁切问题。
- **新增游乐场玩法**：接星糖大作战、剪刀石头布、唱歌打 call、星光变魔术、每日委托、多部位互动与 DSH 高清无模糊渲染。

## [5.2.0] - 2026-12-23

### Added
- **🎨 双画风一键切换（2K 高清原版 / 👾 16-bit 像素体素风）**：
  - 原版立绘由 2K 锐化精灵表重新提取为 **560×560 高清母版**，悬浮桌宠扩展至 `420px` 多档尺寸，高分屏（2K/4K/HiDPI）下彻底告别模糊；
  - 全新绘制 6 姿态 **16-bit 像素体素风** 精灵与配套像素换装，采用整数倍最近邻缩放与 `image-rendering: pixelated`，任何分辨率下都保持清晰方块点阵质感；
  - 画风选择全局同步于 Antigravity 内嵌卡片、Windows 悬浮桌宠右键菜单及 DSH 桌面端。
- **💬 DSH 原生对话内嵌 & 贴合对话框上方**：
  - 注册官方 `conversation.chat.commandview` 槽位：在 DSH 聊天输入 `/gemini-pet` 直接将完整可互动宠物卡片**内嵌到当前对话流中**；
  - 伴生挂件默认自动贴合在 DSH 聊天输入框正上方（`[data-composer-card]`），支持沿输入框横向微调或切换自由悬浮模式。

### Fixed
- **修复切换对话偶发消失**：
  - 在 `pet-mcp-server.mjs` / `dsh/index.mjs` 增加 `allowDisableFloating` 防护，防止旧对话卡片刷新时误把 `floating.enabled` 覆盖为 `false` 导致悬浮桌宠退出；
  - 升级 `floating-pet.pyw` 窗口追踪：过滤 DWM 隐身窗口与工具窗口、增加 1.5s 切焦点防抖、跳过置顶兄弟窗口防止沉到 Antigravity 背后，并改为 Windows 虚拟多屏边界裁剪；
  - 移除 `dsh/client.js` 遇到瞬时 404 即永久隐藏（`setDead`）的逻辑。
- **修复快捷对话无法打字**：
  - `floating-pet.pyw` 在打开独立快捷对话前调用 `AllowSetForegroundWindow(-1)`，子窗口采用 `AttachThreadInput + SetForegroundWindow + SetActiveWindow + SetFocus` 强制获取 Win32 键盘与中文输入法焦点，且默认不锁死 `-topmost`；
  - 修复内嵌/DSH 聊天框中文输入法回车上屏误发送问题（增加 `e.isComposing` 判定）。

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
