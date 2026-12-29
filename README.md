<div align="center">

<img src="assets/logo.png" alt="Starlight Gemini Pet Logo" width="128" height="128" />

# ✨ Starlight Gemini Pet v6.0

**星芒异瞳狐耳 Gemini 娘 · Antigravity & DeepSeek Harness (DSH) 双平台原生全感官音乐 AI 电子宠物插件**

[![Version](https://img.shields.io/badge/version-6.0.0-7c3aed?style=flat-square)](CHANGELOG.md)
[![Antigravity](https://img.shields.io/badge/Antigravity-MCP%20App%20(SEP--1865)-2563eb?style=flat-square)](#安装方式)
[![DeepSeek Harness](https://img.shields.io/badge/DeepSeek%20Harness-Native%20DSH%20Plugin-0ea5e9?style=flat-square)](#方式三在-deepseek-harness-dsh-中原生安装使用)
[![Zero Deps](https://img.shields.io/badge/Node.js-Zero%20Dependencies-16a34a?style=flat-square)](#技术架构与目录结构)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square)](LICENSE)

*接入电脑系统音乐实时节拍律动（CoreAudio + SMTC + 本地点唱机 + 放松氛围音 + 头顶矢量切歌胶囊） · 15 套双画风动作 × 8 套丝滑听歌舞步 × 12 套换装 · 启动自动恢复上次状态 · Lv.30 / 音游 / 扭蛋 / 成就 · 多环境变量 API 聊天与反重力额度观测台 · v5→v6 跨工作区零掉档无缝升级*

<br />

<img src="docs/preview.png" alt="Starlight Gemini Pet 预览" width="760" />

</div>

---

## 🌟 核心亮点

| 模块 | 能力说明 |
| :--- | :--- |
| **🎵 电脑音乐实时律动 & 头顶直接切歌** | 原生接入 Windows **CoreAudio WASAPI** 实时系统音频电平与 **SMTC** 正在播放曲目感知，支持网易云 / QQ 音乐 / Spotify / 网页音乐自动踩点跳舞（**8 套能量感知丝滑舞步**，单调相位零发抖）；悬停桌面悬浮宠即可在头顶矢量控制胶囊中直接切歌、选曲、开关 3 种放松氛围音（星光八音盒 / 窗边微雨 / 温暖篝火）或添加本地音乐文件夹；DSH 端关窗不断播。 |
| **🎨 15 套双画风超清立绘 & 12 套换装** | 支持 **768×768 零白边 2K 高清原版** 与 **128×128 → 768×768（6× 整数预放大）无闪烁高清像素体素风** 一键秒切，含 4 套专属听歌舞姿与 12 套同步换装（新增星夜女仆发带 / 星空贝雷帽 / 樱雪星花环 / 星羽小翼）；Windows 悬浮桌宠采用原生 **Win32 GDI+ 32-bit `UpdateLayeredWindow`** 真抗锯齿渲染。 |
| **🌐 全感官本地状态感知 & 自主待机** | 12 种自主待机微动作 + 实时联动 AI 协作状态（思考/敲代码/待审批/完成/报错）、电脑音乐、纯内存本地场景分类（写代码/看视频/打游戏/阅读，窗口标题绝不落盘上传）、AFK 打盹与护眼催睡；新增 **启动自动恢复**（`hooks.json` + MCP `initialize`）与 **右键菜单顶层防遮挡**。 |
| **🎮 Lv.30 成长、音游、扭蛋与成就** | 等级上限扩容至 **Lv.30**（30 个专属称号），游乐场新增 **🎵 星光节拍拍（D/F/J/K）**、**✨ 记忆星图**、接星糖、剪刀石头布、变魔术、唱歌打 call，并加入 **🎰 扭蛋机 & 16 件纪念物图鉴**、**🏆 18 项可领奖成就**、**🎁 7 日连签** 与随机舞台奇遇。 |
| **💬 多 API 聊天室 & 环境变量秒切** | 自动扫描本机已配置的环境变量（如 `DEEPSEEK_API_KEY`、`GEMINI_API_KEY`、`OPENAI_API_KEY` 等 13+ 常见 Key 及自定义 `*_API_KEY`），无需手动粘贴即可开聊；聊天顶栏支持**一键秒切不同 API 渠道**并自动记忆各自模型与 Base URL，**环境变量明文绝不落盘、绝不暴露给前端或主对话模型**。 |
| **🔎 全模型实时拉取（11 家预设）** | 内置 DeepSeek、Gemini 官方、OpenAI / 中转站、硅基流动、Kimi (Moonshot)、通义千问 (DashScope)、智谱 GLM、OpenRouter、Groq、xAI Grok、本地 Ollama 共 **11 家预设**；点击 `🔄 拉取接口全部模型` 可直接向 `/models`（或 Gemini `/v1beta/models`、Ollama `/api/tags`）拉取账号下全部可用模型并支持关键词搜索筛选。 |
| **📊 观测台（反重力额度 + API 计价）** | 点击顶栏 **📊** 即可查看：1）**Antigravity 套餐与剩余额度**（Prompt / Flow 积分、Gemini 与 Claude/GPT 模型组 5h/周剩余比例与精确重置倒计时）；2）**本对话与累计 API Token 用量及美元/人民币（`$ / ¥`）费用估算**（自动读取真实 `usage` 含缓存命中折扣与推理 Token，支持按模型分项账单与一键清零）。 |
| **🎀 真实养成逻辑 & 主动搭话生小气** | 精力或饱食度 `< 15%` 不能硬玩玩具，`< 20%` 不能空腹/零精力打工；饥饿、疲惫、打工、狂戳脸或长时间不互动都会真实降低心情；悬浮小窗与内嵌卡片每隔数十秒会**主动冒气泡找你说话**，超过 38 秒不回应会进入 **`💢 生小气中`** 状态，摸头、投喂或聊一句立刻哄好 ♡。 |
| **📍 三位置自由切换（可同时共存）** | 支持 **① 对话内直接内嵌（默认）**、**② Antigravity 窗口右下角透明悬浮挂件**、**③ 聊天输入框正上方悬浮挂件**，以及右侧辅助面板 / 左侧全局栏；原生独立窗口支持中文输入法正常打字与快捷 AI 对话。 |
| **💾 跨工作区全局存档永不掉级** | 所有等级、经验、星币、背包美食、12 套换装、扭蛋图鉴、成就、歌单偏好、聊天历史与 API 用量统一原子写入 `~/.gemini/config/starlight-gemini-pet-data/`，支持 `schemaVersion 3 → 4` 无损自动迁移，切换任意项目/工作区或从 v5.x 升级到 v6.0 绝不掉级。 |

---

## 📦 安装方式

### 方式一：通过 Antigravity「GitHub 插件市场」一键安装（推荐）

1. 在 Antigravity 右侧辅助面板 `+` 菜单或左侧导航栏打开 **GitHub 插件市场**。
2. 搜索 `starlight-gemini-pet`，或切换到 **通过 URL 安装** 页签粘贴仓库地址：
   ```text
   https://github.com/dzhuo801-spec/starlight-gemini-pet
   ```
3. 预览 `plugin.json` 与 `README.md` 后点击 **一键安装**，完成后在对话中直接说 **「打开小宠物」** 即可。

### 方式二：Git 手动安装

将本仓库克隆到 Antigravity 全局插件目录即可（无需 `npm install`，零第三方 Node 依赖）：

**Windows (PowerShell)：**
```powershell
git clone https://github.com/dzhuo801-spec/starlight-gemini-pet.git "$env:USERPROFILE\.gemini\config\plugins\starlight-gemini-pet"
```

**macOS / Linux：**
```bash
git clone https://github.com/dzhuo801-spec/starlight-gemini-pet.git ~/.gemini/config/plugins/starlight-gemini-pet
```

### 方式三：在 DeepSeek Harness (`dsh`) 中原生安装使用

本仓库同时内置完整的 **DeepSeek Harness (`dsh`) Cordis 插件包**（`package.json` + `cordis.patch.yml` + `dsh/index.mjs` + `dsh/client.js`），与 Antigravity **实时共享同一份全局存档**（`~/.gemini/config/starlight-gemini-pet-data/`）：

- **DSH Web / 自定义 Profile 一键安装**：
  ```bash
  dsh plugin --profile web add github:dzhuo801-spec/starlight-gemini-pet
  ```
- **DSH Desktop 桌面版安装**（将仓库放到 `$DSH_HOME/local-plugins/dsh-starlight-gemini-pet` 后执行）：
  ```bash
  cd "$DSH_HOME/profiles/desktop"
  pnpm add "link:$DSH_HOME/local-plugins/dsh-starlight-gemini-pet"
  ```
  并在 `profiles/desktop/package.json` 的 `dsh.profile.bundles` 中加入 `"dsh-starlight-gemini-pet"`，重启 DeepSeek Harness Desktop 即可生效。
- **DSH 内原生能力**：
  - 界面内常驻可拖拽 **Gemini 娘悬浮挂件**（同步 8 套换装、实时响应 DSH 思考 / 跑工具 / 等审批 / 完成 / 报错事件，可与 `whale-on-desk` 和平共存）；
  - **单击摸头**（`+3🪙` 并同步存档），**双击 / 右键 / 顶栏 `🦊 Gemini娘` 按钮 / 输入 `/gemini-pet`** 直接在 DSH 内打开完整的 v6.0 互动卡片（音乐点唱机、动作轮盘、扭蛋图鉴、成就、商店、换装、多环境变量 API 聊天室与观测台），悬浮快捷栏一键 `🎀面板 / 🎭动作 / 🎵音乐 / 🚶巡游 / 👾体素`；
  - 内置 DSH 斜杠命令 `/gemini-pet [open|chat|float|status]` 与 Agent 工具 `gemini_pet_say`、`gemini_pet_open`。

> **运行环境要求：**
> - **对话内嵌 / 侧边栏 MCP App**：Node.js 18+（Antigravity 环境自带，零外部 npm 依赖）。
> - **透明悬浮桌宠挂件（Windows 可选）**：Python 3.10+（内置 `tkinter`，无需额外安装 pip 包；如已安装 Pillow 会自动启用更平滑缩放）。

---

## 🎮 快速上手与常用指令

安装后在任意 Antigravity 对话中直接输入以下自然语言即可触发：

| 你说的话 | 触发效果 |
| :--- | :--- |
| `打开小宠物` / `召唤 Gemini 娘` | 在当前对话流中直接内嵌展开双栏互动卡片（默认 `open_pet_inline`） |
| `把 Gemini 娘放到窗口右下角` | 启动透明悬浮桌宠并锁定到 Antigravity 窗口右下角（自动跟随窗口置顶） |
| `把 Gemini 娘放到聊天输入框上方` | 将透明悬浮桌宠移动到聊天输入框正上方 |
| `在侧边栏打开小宠物` | 在 Antigravity 右侧辅助面板或左侧全局栏打开 |
| `隐藏悬浮小宠物` | 仅关闭桌面透明悬浮挂件，不影响对话内嵌版与全局存档 |

### 悬浮桌宠快捷操作（Windows）
- **左键单击**：摸头（`+3🪙`） / 戳脸（`+2🪙`） / 哄好生小气
- **左键双击**：打开**原生独立 AI 快捷对话窗口**（完美支持中英文输入法、`Enter` 发送、`Shift+Enter` 换行、一键切换环境变量与全部模型）
- **左键拖拽**：自由微调停靠偏移或位置
- **鼠标滚轮**：无级缩放宠物大小（100px – 300px）
- **右键菜单**：查看实时状态/反重力额度/API 花费、切换停靠位置、一键投喂、哄睡、换装、播报额度气泡或退出
- 也可直接双击根目录脚本启动：[启动右下角悬浮桌宠.bat](启动右下角悬浮桌宠.bat) / [启动输入框上方桌宠.bat](启动输入框上方桌宠.bat) / [启动桌宠窗口.bat](启动桌宠窗口.bat)

---

## 🔑 多环境变量 API 自动识别与安全说明

打开宠物卡片中的 **💬 聊天 → ⚙️ 设置**，或直接查看聊天栏顶部：

1. **自动扫描环境变量**：自动识别 `DEEPSEEK_API_KEY`、`GEMINI_API_KEY`、`GOOGLE_API_KEY`、`OPENAI_API_KEY`、`SILICONFLOW_API_KEY`、`MOONSHOT_API_KEY`、`DASHSCOPE_API_KEY`、`ZHIPU_API_KEY`、`OPENROUTER_API_KEY`、`GROQ_API_KEY`、`XAI_API_KEY`、`ANTHROPIC_API_KEY` 以及任意符合 `*_API_KEY` 命名规则的中转站变量。
2. **多套 API 聊天内秒切**：若本机同时配置了多个环境变量（例如同时有 DeepSeek 与 Gemini），聊天顶栏会自动显示快捷切换胶囊，点击即可在**保留当前对话上下文**的前提下无缝切换服务商与模型。
3. **手动配置 & 本地 Ollama**：支持随时填入自定义 Base URL / API Key（覆盖环境变量），或切回环境变量模式；使用本地 Ollama 无需 API Key。
4. **隐私与安全承诺**：
   - 所有环境变量 Key 仅在本地 Node/Python 进程发起请求时即时读取，**绝不写入 `api_config.json`**，**绝不下发到前端 HTML/DOM**，也**绝不通过 `get_pet_summary` 暴露给主对话 AI**。
   - 代理支持：MCP 配置默认开启 `NODE_USE_ENV_PROXY=1`，兼容系统 HTTP/HTTPS 代理环境。

---

## 🛍️ 养成、打工与市场商店

- **赚钱系统**：摸头 `+3🪙`、戳脸 `+2🪙`、玩具连击 `+2~3🪙`、每日津贴 `+80🪙`、今日星运 `+15~35🪙`、番茄钟陪写每分钟 `+10🪙`、3 档打工兼职（捉 Bug `20s/+35🪙`、偶像直播 `40s/+75🪙`、女仆咖啡厅 `60s/+125🪙`）。
- **8 种美食**：香喷大米、星芒糖、小鱼干、草莓大福、星云奶茶、莓果千层、三文鱼寿司、银河星空圣代（+ 星能特调咖啡）。
- **12 套换装**（对话卡片、Windows 悬浮宠与 DSH 挂件三端实时同步）：经典星芒、莓果蝴蝶结、星河小皇冠、星空魔女帽、星云猫耳耳机、樱花狐面具、圣光星环、赛博护目镜、星夜女仆发带、星空贝雷帽、樱雪星花环、星羽小翼。
- **3 种互动玩具**：毛线球、逗猫棒、星光泡泡机（含物理弹跳、连击计数与体力/饱食度联动）。

---

## 🏗️ 技术架构与目录结构

```text
starlight-gemini-pet/
├── plugin.json                    # Antigravity 原生插件清单 (v6.0.0)
├── hooks.json                     # Antigravity SessionStart 自动恢复上次悬浮宠钩子
├── package.json                   # DeepSeek Harness (DSH) Cordis 插件清单 (v6.0.0)
├── cordis.patch.yml               # DSH 挂载补丁配置
├── mcp_config.json                # 零依赖 Node MCP App 服务配置
├── README.md                      # 项目文档
├── CHANGELOG.md                   # 版本更新记录
├── LICENSE                        # MIT 开源协议
├── app/
│   └── pet-mcp-app.html           # 单文件自包含 MCP App 交互界面 (SEP-1865)
├── bin/
│   ├── pet-mcp-server.mjs         # MCP 协议服务端（工具/资源/防回退状态管理）
│   ├── pet-state.mjs              # 双端共享原子存档、Lv.30/扭蛋/成就/签到引擎
│   ├── music-service.mjs          # 本地歌单安全扫描、流媒体鉴权与控制队列
│   ├── auto-restore-pet.mjs       # 启动自动恢复上次悬浮宠状态辅助器
│   ├── llm-chat.mjs               # 多 API 引擎、全模型拉取、Token 计价与反重力额度观测
│   ├── floating-pet.pyw           # Windows GDI+ 透明悬浮宠 + 头顶切歌胶囊 + 原生 AI 快捷窗
│   ├── win_media_core.py          # CoreAudio WASAPI + SMTC + 8 套音乐舞步 + 锚点定位引擎
│   └── win_sensor_daemon.pyw      # 轻量无头音乐与本地场景感知守护进程
├── dsh/
│   ├── index.mjs                  # DSH Cordis 后端服务与会话事件桥接
│   └── client.js                  # DSH 前端常驻挂件、音乐宿主与对话内嵌卡片
├── assets/
│   ├── logo.png                   # 插件图标
│   ├── sprites/ & sprites_pixel/  # 15 套双画风动作立绘（768×768 透明 PNG）
│   └── outfits/ & outfits_pixel/  # 12 套双画风换装图层（透明 PNG）
├── docs/
│   └── preview.png                # 界面预览截图
├── skills/
│   └── starlight-gemini-pet/
│       └── SKILL.md               # Antigravity Skill 触发与工具路由规则
├── 启动右下角悬浮桌宠.bat
├── 启动输入框上方桌宠.bat
└── 启动桌宠窗口.bat
```

### 全局数据存储位置
所有用户运行数据独立保存在用户配置目录，卸载或更新插件代码不会丢失进度：
`~/.gemini/config/starlight-gemini-pet-data/`
- `pet_state.json` — 等级、经验、星币、衣橱、背包、悬浮挂件位置偏好
- `api_config.json` — 非敏感 API 配置与各渠道模型记忆（不含环境变量密钥）
- `chat_history.json` — 多会话聊天记录与每条消息 Token/费用元数据
- `api_usage.json` — 累计各模型 Token 消耗与费用账单

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎 Star、Issue 与 PR！
