---
name: starlight-gemini-pet
description: 打开并控制星芒异瞳狐耳 Gemini 娘 AI 电子宠物 v5.0（自动扫描本机多套环境变量如 DEEPSEEK_API_KEY / GEMINI_API_KEY 等并支持聊天内一键秒切与动态拉取接口全部模型、Key 不落盘；内置 11 家主流 API 与 Ollama 对话、多会话上下文记忆与人设切换；含反重力额度余额 + 本对话/累计 API Token 与美元/人民币计价观测台；真实精力/饱食度物理校验、主动冒话与不理会生小气机制；跨工作区全局存档永不掉级；支持窗口右下角、输入框上方、对话内嵌与侧边栏；含商店、8 套换装、8 种美食、打工赚星币与玩具）。当用户在任意窗口/工作区提到打开小宠物、召唤 Gemini 娘、和宠物聊天、配置 DeepSeek/Gemini API、查看额度/费用、切换位置或逛商店时触发。
---

# Starlight Gemini Pet v5.0

星芒异瞳狐耳 Gemini 娘 AI 电子宠物插件（零第三方 Node 运行时依赖，全局存档目录：`~/.gemini/config/starlight-gemini-pet-data/`，含 `pet_state.json`、`api_config.json`、`chat_history.json`、`api_usage.json`，切换任意工作区/窗口永不掉级）。

## 重要调用规则（跨窗口 / 新对话必遵守）

1. **默认直接内嵌到当前对话（图4位置）**：只要用户在对话中说「打开小宠物 / 召唤 Gemini 娘 / 内嵌宠物 / 和小宠物聊天 / 看额度」，**必须优先调用 `open_pet_inline`**，把完整双栏面板（含「💬 聊天」多 API 对话与「📊 观测台」）直接内嵌到当前对话流里。
2. **仅当用户明确要求打开侧边栏时**：才调用 `open_pet`（侧边伴生面板 / 左侧全局栏）。
3. **窗口右下角透明悬浮挂件（图2位置）**：调用 `launch_floating_pet`（`anchor: "corner_br", enabled: true`），双击或右键支持原生独立窗口 AI 快捷对话与额度播报。
4. **聊天输入框正上方悬浮挂件（图3位置）**：调用 `launch_floating_pet`（`anchor: "composer_top", enabled: true`）。
5. **隐藏悬浮挂件（仅保留对话内嵌）**：调用 `launch_floating_pet`（`enabled: false`）。
6. **查看全局宠物状态**：调用 `get_pet_summary`（绝不暴露用户私有 API Key）。
