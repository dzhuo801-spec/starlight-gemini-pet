---
name: starlight-gemini-pet
description: 打开并控制星芒异瞳狐耳 Gemini 娘 AI 电子宠物 v6.0（Antigravity + DeepSeek Harness 双平台互通；接入电脑系统音乐实时节拍律动 CoreAudio + SMTC 歌名遥控 + 星光点唱机本地音乐与 3 种放松氛围音 + 悬浮宠头顶矢量切歌胶囊；15 套双画风动作 + 8 套音乐舞步 + 12 套换装 + 12 种自主待机微动作 + 全感官本地场景与 AI 状态感知；启动自动恢复上次位置与菜单顶层防遮挡；Lv.30 养成、星光节拍拍/记忆星图小游戏、16 件扭蛋图鉴、18 项可领奖成就、7 日连签与舞台奇遇；多环境变量 API 聊天与额度观测台；跨工作区全局存档无缝升级永不掉级）。当用户在任意窗口/工作区提到打开小宠物、召唤 Gemini 娘、听歌放松、和宠物聊天、配置 DeepSeek/Gemini API、查看额度/费用、切换位置或逛商店时触发。
---

# Starlight Gemini Pet v6.0

星芒异瞳狐耳 Gemini 娘 AI 电子宠物插件（零第三方 Node 运行时依赖，全局存档目录：`~/.gemini/config/starlight-gemini-pet-data/`，含 `pet_state.json`、`api_config.json`、`chat_history.json`、`api_usage.json`，切换任意工作区/窗口永不掉级）。

## 重要调用规则（跨窗口 / 新对话必遵守）

1. **默认直接内嵌到当前对话**：只要用户在对话中说「打开小宠物 / 召唤 Gemini 娘 / 内嵌宠物 / 和小宠物聊天 / 看额度」，**必须优先调用 `open_pet_inline`**，把完整双栏面板（含「💬 聊天」多 API 对话与「📊 观测台」）直接内嵌到当前对话流里。
2. **仅当用户明确要求打开侧边栏时**：才调用 `open_pet`（侧边伴生面板 / 左侧全局栏）。
3. **窗口右下角透明悬浮挂件**：调用 `launch_floating_pet`（`anchor: "corner_br", enabled: true`），双击或右键支持原生独立窗口 AI 快捷对话与额度播报。
4. **聊天输入框正上方悬浮挂件**：调用 `launch_floating_pet`（`anchor: "composer_top", enabled: true`）。
5. **隐藏悬浮挂件（仅保留对话内嵌）**：调用 `launch_floating_pet`（`enabled: false`）。
6. **查看全局宠物状态**：调用 `get_pet_summary`（绝不暴露用户私有 API Key）。
