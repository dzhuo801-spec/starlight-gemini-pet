# Changelog

All notable changes to **Starlight Gemini Pet** are documented in this file.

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
