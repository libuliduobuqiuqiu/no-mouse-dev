# Antigravity 增强插件与主题配置记录（Agy Powertools + Obsidian Prism）

2026 年 12 月 1 日至 2 日，记录在 **Windows 桌面客户端 + WSL2 Ubuntu 后端** 环境下，为 Antigravity 安装与调优以下组件的过程、踩坑排查及配置文件备份：

- **Agy Powertools**（[WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools)）：原生功能增强插件（上下文/速度/额度统计、用量看板、会话分支、原位编辑、全文检索、自定义 CSS 等）
- **Obsidian Prism**（[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)，中文文档见 [docs/README.zh-CN.md](https://github.com/RMvdesi/obsidian-prism/blob/main/docs/README.zh-CN.md)）：视觉主题与光学交互套件（四套配色、动效、元素周期表模型选择器、推理滑块、像素伙伴、壁纸等）
- **自定义样式备份**：[custom.css](custom.css)（对话区加宽至 `80%` 及表格防左偏样式）
- **Windows + WSL2 直连代理启动脚本**：[launch-antigravity-proxy.mjs](launch-antigravity-proxy.mjs)（动态读取 `vEthernet (WSL)` IP 与 Powertools 配置，一步带代理冷启动且不被客户端升级覆盖）

> 说明：文中的 `/root`、`C:\Users\Administrator\...` 为当时本机的实际路径，在其他机器复现时请按实际用户目录调整。

---

## 一、安装 Agy Powertools（WSL2 侧）

### 1. 前置要求与安装步骤

依据仓库 `README.md` 与 `docs/INSTALL_AGENT.md`：

- 系统需已安装并至少启动过一次 Antigravity。
- 运行时优先使用本机 `Node.js >= 22.13`，否则回退到 Antigravity 内置的 `agy-node`；发行包已含预编译组件，不需要 `npm install`。
- 覆盖安装保留已有设置、多账号与聊天记录，**不要在安装过程中强制关闭正在承载当前会话的客户端**。

本次通过官方 Release `v2.19.5`（`agy-powertools-v2.19.5.zip`，SHA-256 `b44aa9400bfa0a51cbdafe1ed8bddcbbfcffae54ae33c8ed35f07a8dbe8ff7a2`）解压后执行统一安装脚本：

```sh
# 若系统默认 node < 22.13，可在执行安装器时临时前置新版 Node 路径
PATH=/root/.nvm/versions/node/v24.14.1/bin:$PATH sh ./install.sh
```

安装完成后核对清单文件：

- 插件安装目录：`~/.gemini/config/plugins/agy-powertools/`
- 安装清单：`~/.gemini/config/plugins/agy-powertools/.agy-install.json`（确认 `"id": "agy-powertools"`, `"version": "2.19.5"`）
- 插件数据目录：`~/.gemini/antigravity/plugin_data/agy-powertools/`

### 2. 踩坑排查：重启后左侧栏不显示 Powertools

**现象**：安装脚本成功退出且后台 Sidecar 写出了 `runtime/*.json`，但重启 Antigravity 后左侧栏仍未出现 **Powertools** 入口。

**根因**：

1. **WSL2 非登录 Shell 命中旧版全局 Node**：本机 WSL2 同时存在三套 Node（`/usr/bin/node` `v18.19.1`、`/usr/local/bin/node` `v20.16.0`、`nvm` 下的 `v24.14.1`）。交互终端加载了 `nvm`，但 Antigravity 启动 WSL2 插件 Sidecar 时走的是非登录 Shell，直接命中 `/usr/local/bin/node`（`v20.16.0`）。
2. 实测 `v20.16.0` 下原生 `globalThis.WebSocket` 为 `undefined`，且不支持内置 `node:sqlite`。由于 `lib/database.mjs` 捕获了 `node:sqlite` 缺失异常，Sidecar 进程表面上仍能启动，但 `lib/native-host.mjs` 调 `new WebSocket(url)` 连接调试端口失败，导致无法挂载界面。

**解决方式（直接升级全局 `/usr/local/bin/node`）**：

相比只给 `/usr/local/bin/node` 建指向 `nvm` 目录的软链（会导致 `node` 与旧版 `/usr/local/bin/npm` 错配，且卸载 `nvm` 版本时断链），本机 `/usr/local/bin/node` 原先就是用 `n` 安装的，因此直接使用 `n lts` 整套升级（需具有写入 `/usr/local` 的权限，非 root 用户前加 `sudo`）：

```sh
/usr/local/bin/n lts
```

升级后实测核对结果：

```sh
which node   # /usr/local/bin/node
node -v      # v26.14.0
npm -v       # 11.21.3
node -e "const sqlite = process.getBuiltinModule('node:sqlite'); console.log('WebSocket:', typeof globalThis.WebSocket, 'DatabaseSync:', typeof sqlite?.DatabaseSync)"
# 输出：WebSocket: function DatabaseSync: function
```

旧版本 `20.16.0` 仍保留在 `/usr/local/n/versions/node/20.16.0`，如需回退可执行 `n 20.16.0`。

**Windows 重启生效注意事项**：

安装器会自动为桌面与开始菜单快捷方式注入 `--remote-debugging-port=0`（记录在 `~/.gemini/antigravity/plugin_data/agy-powertools/launcher-state.json`）：

- `C:\Users\Administrator\Desktop\Antigravity.lnk`
- `C:\Users\Administrator\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Antigravity.lnk`

重启时需**彻底退出客户端（包括托盘和后台进程）**，再从桌面或开始菜单快捷方式打开，避免从任务栏旧固定图标裸启导致缺少调试端口参数。

### 3. 踩坑排查（2026-12-02）：重开后 Powertools 突然消失（`WSLInterop` 被 `systemd-binfmt` 清空）

**现象**：插件文件、`settings.json`（`enabled: true`）、`/usr/local/bin/node`（`v26.14.0`）以及 Windows 侧 `DevToolsActivePort` 均正常存在且为最新时间戳，但重新打开 Antigravity 后左侧栏不再显示 Powertools；按 `~/.gemini/antigravity/plugin_data/agy-powertools/runtime/*.json` 查询 `/health` 返回 `healthy: false`、`connected: false`、`windows: []`，同时 `launcher-state.json` 被触发重写。

**根因**：

1. 本机 `/etc/wsl.conf` 开启了 `[boot] systemd=true`。
2. 后台 `unattended-upgrade` / 软件包更新触发 `systemd-binfmt` 刷新 `/proc/sys/fs/binfmt_misc` 时，仅重新注册了 `/usr/lib/binfmt.d/python3.12.conf`；由于 `/etc/binfmt.d/` 中没有持久化 `WSLInterop.conf`，刷新过程将 WSL 启动时注册的 `/proc/sys/fs/binfmt_misc/WSLInterop` 清空。
3. `WSLInterop` 丢失后，WSL 内执行任何 Windows `.exe`（包括 `cmd.exe`、`node.exe`）都会直接报错 `cannot execute binary file: Exec format error`，导致 `agy-powertools` 的 WSL 桥接（`lib/wsl.mjs`）无法读取 Windows `%APPDATA%` 或连接 Windows 侧 `DevToolsActivePort`（依赖 Windows `node.exe` 的 Clawd hooks 也会同时失效）。

**解决方式（立即恢复 + 永久防复发）**：

在 WSL 内执行（当前本机默认用户为 `root`，非 `root` 用户前加 `sudo`）：

```sh
# 1. 立即恢复当前会话的 WSL Windows 互操作
echo ':WSLInterop:M::MZ::/init:PF' > /proc/sys/fs/binfmt_misc/register

# 2. 持久化写入 systemd binfmt 配置，防止后续 apt / unattended-upgrade 刷新再次清空
echo ':WSLInterop:M::MZ::/init:PF' > /etc/binfmt.d/WSLInterop.conf
```

**验证与在线恢复**：

1. 验证 `/proc/sys/fs/binfmt_misc/WSLInterop` 状态为 `enabled`，且 `cmd.exe /d /c echo ok` 与 `"/mnt/c/Program Files/nodejs/node.exe" -v` 可正常执行。
2. **清除 Sidecar 内存缓存**：`lib/wsl.mjs` 中的 `resolveWslWindowsAppData()` 会缓存首次探测结果。如果当前运行中的 Powertools Sidecar 在 `WSLInterop` 失效期间启动过，内存中可能已缓存空路径。可重启一次 Antigravity，或按 `~/.gemini/antigravity/plugin_data/agy-powertools/runtime/*.json` 里的 `<port>` 和 `<token>` 优雅停止 Sidecar，利用 `sidecar.json` 的 `restart_policy: "always"` 自动拉起新进程（无需关闭客户端）：

```sh
curl -sS -X POST -H "Authorization: Bearer <token>" http://127.0.0.1:<port>/stop
```

新拉起的 Sidecar 再次查询 `/health` 返回 `healthy: true`、`connected: true`、`mounted: 1`，左侧栏 Powertools 随即恢复显示。

### 4. 踩坑排查（2026-12-17）：Antigravity 升级后 Powertools 消失 & 独立代理失效

**现象**：

1. Antigravity 从 `v2.39.0` 自动升级到 `v2.41.1` 后，左侧栏与输入框中的 Powertools 界面完全消失；查询运行中的 Sidecar `/health`（`~/.gemini/antigravity/plugin_data/agy-powertools/runtime/*.json`）返回 `version: "2.20.0"`, `healthy: false`, `connected: false`, `pageTargets: []`，而 Windows 侧 `DevToolsActivePort` 实际正常监听（`4411`）且可通过 WSL CDP 桥接读取目标列表。
2. 每次升级 Antigravity 或偶尔重新打开桌面快捷方式时，独立代理未挂上，导致无法连接 Google 接口或拉取模型，只能临时开启代理客户端的 TUN 模式绕过。

**根因（两条独立链路叠加）**：

1. **客户端升级破坏旧版插件兼容（界面出不来）**：
   - 核对 Windows 侧 `%APPDATA%\Antigravity\logs\main.log`：升级前（`v2.39.0`）本地 Hub 窗口地址为 `https://127.0.0.1:<port>/`，升级到 **`v2.41.1`** 后新增 `--http_server_port 0`，窗口协议切换为 **`http://127.0.0.1:<port>/`**，同时 `2.41.x` 调整了部分悬浮提示与侧栏对话列表组件。
   - 本机安装的 `agy-powertools` 仍停留在 `v2.20.0`，其 `lib/native-host.mjs`（`isLoopbackHttpsPage`）与 `lib/native-cache.mjs`（`readLocalBundle`）均硬编码要求 `url.protocol === 'https:'`，导致 Sidecar 虽然连上调试端口，但匹配到的页面为 `0`，静默不注入。
   - 此外 `settings.json` 中 `autoInstallUpdates` 为 `false`，且旧版缺少 `v2.20.8+` 的不兼容自动自愈更新与 `v2.20.9` 的右下角回退更新卡片。
2. **启动链路与 WSL2 NAT 代理结构短板（独立代理挂不上 / 被迫开 TUN）**：
   - **普通快捷方式冷启动本身不带代理**：桌面与开始菜单的 `Antigravity.lnk` 仅含 `--remote-debugging-port=0`，无法携带 `HTTP_PROXY`/`WSLENV` 环境变量。平时独立代理生效依赖「先裸启动 -> WSL 侧 `language_server` 拉起 Powertools Sidecar -> `attemptBootProxy` 强杀 Antigravity 并二次带代理重启」（可在 `%TEMP%\agy-powertools-relaunch.log` 看到每次的 `graceful close -> force kill -> starting Antigravity`）。
   - **升级瞬间死锁**：Antigravity 自动升级拉起 `Antigravity-x64.exe --updated --force-run` 时既不带调试端口也不带代理，且会覆盖原快捷方式；紧接着首次启动会先联网从 `storage.googleapis.com` 下载新版 WSL `language_server-linux-x64`，此时 WSL 侧 Powertools Sidecar 尚未启动，无法介入重启挂代理，裸连失败从而被迫开 TUN。
   - **WSL2 NAT 网关 IP 漂移隐患**：`~/.gemini/antigravity/plugin_data/agy-powertools/settings.json` 中写死了 `proxyUrl: "http://172.24.160.1:7890"`（Windows 侧代理监听 `0.0.0.0:7890`，本机 `C:\Users\Administrator\.wslconfig` 为默认 NAT 模式）。Windows 重启后 `vEthernet (WSL)` 网段 IP 若发生变化，写死的旧 IP 会导致代理探测失败（`proxy-unreachable`）。

**解决方式**：

1. **升级 `agy-powertools` 到 `v2.20.9` 并开启自动自愈更新**：
   - 通过插件内置带 SHA-256 校验与回滚保护的更新器升级至 `v2.20.9`（包含 `v2.20.7` 对 Antigravity `2.40`/`2.41.1` 的 `http://` Hub 与前端适配、`v2.20.8` 的不兼容自动自愈、`v2.20.9` 的右下角不兼容提示卡片）。升级过程不关闭客户端，完成后查询 `/health` 立即恢复为 `healthy: true`、`connected: true`、`clientVersion: "2.41.1"`、`mounted: 1`。
   - 将 `~/.gemini/antigravity/plugin_data/agy-powertools/settings.json` 中的 `"autoInstallUpdates"` 改为 `true`，确保后续客户端升级破坏兼容时后台可自动跟进适配版。
2. **部署不会被升级覆盖的 Windows 直连动态代理启动方式**：
   - 仓库内维护脚本 [launch-antigravity-proxy.mjs](launch-antigravity-proxy.mjs)，本机部署于 `C:\Users\Administrator\.agy-launcher\launch-antigravity-proxy.mjs`，并在桌面创建独立快捷方式 `C:\Users\Administrator\Desktop\Antigravity (Proxy).lnk`（`TargetPath` 为 `C:\Program Files\nodejs\node.exe`，`WindowStyle = 7` 最小化无残留黑窗，复用 Antigravity 官方图标；文件名与官方 `Antigravity.lnk` 不同，升级不会被覆盖）。
   - **与 Powertools 独立代理零冲突原理**：
     - 启动脚本以 WSL 中的 Powertools `settings.json` 为唯一配置源（`\\wsl.localhost\Ubuntu\root\.gemini\antigravity\plugin_data\agy-powertools\settings.json`），读取当前的 `proxyEnabled`、`proxyUrl`、`proxyBypass`、`proxyForceHttp1`（若在 Powertools 设置中关闭代理或改端口，脚本会自动同步遵循）。
     - 若检测到 `vEthernet (WSL)` 的当前 IPv4 与 `settings.json` 中旧的 `172.16.0.0/12` 网段 IP 不一致（例如重启电脑后漂移），脚本会自动替换为新 IP 并回写同步到 `settings.json`。
     - 启动 `Antigravity.exe` 时一次性传入 `--remote-debugging-port=0 --wsl-distro=Ubuntu --proxy-server=... --proxy-bypass-list=...`，并注入与 Powertools `relaunch-worker.mjs` 完全同格式的环境变量（`HTTP_PROXY` / `HTTPS_PROXY` / `ALL_PROXY` / `NO_PROXY` / `AGY_POWERTOOLS_PROXY_SPEC` 及 `WSLENV` `/u` 透传标记）。
     - Powertools Sidecar 启动后调用 `inspectProxyRuntime()` 比对 `AGY_POWERTOOLS_PROXY_SPEC === specKey`，直接判定为 `reason: "active"`, `mismatch: false`, `managedByPowertools: true`，不会再次强杀重启，与插件内设置完全兼容。

同步部署与预演验证命令（本机路径以实际 Windows 用户目录为准）：

```sh
# 1. 从仓库同步启动脚本到 Windows 宿主目录
mkdir -p /mnt/c/Users/Administrator/.agy-launcher
cp antigravity/launch-antigravity-proxy.mjs /mnt/c/Users/Administrator/.agy-launcher/launch-antigravity-proxy.mjs

# 2. 预演检查（仅输出解析出的启动参数与环境变量，不拉起客户端）
"/mnt/c/Program Files/nodejs/node.exe" "C:\Users\Administrator\.agy-launcher\launch-antigravity-proxy.mjs" --dry-run
```

> 可选进阶优化（仅限 Windows 11 22H2+）：可在 Windows 用户目录 `.wslconfig` 的 `[wsl2]` 下增加 `networkingMode=mirrored` 并执行 `wsl --shutdown` 生效，使 WSL2 与 Windows 共享 `127.0.0.1:7890`，进一步消除 NAT 虚拟网卡 IP 漂移。

---

## 二、安装 Obsidian Prism 主题（Windows 宿主侧）

### 1. 为什么必须装 Windows 版，而不是 Linux 版装在 WSL 里？

核对仓库源码 `src/utils/fs-safe.cjs` 与 `src/cdp/transport.cjs`：

1. **渲染窗口与调试端口都在 Windows 端**：Antigravity 连接 WSL2 时，前端 Electron 窗口和 `DevToolsActivePort` 都在 Windows 的 `%APPDATA%\Antigravity\` 下。
2. **Obsidian Prism 没有 WSL 跨系统 CDP 桥接**：其 Linux 分支直接读取 `~/.config/Antigravity/DevToolsActivePort` 并只维护 Linux 桌面入口，在 WSL2 中安装无法连上 Windows 客户端。
3. **装在 Windows 侧同样覆盖 WSL 窗口**：`isEligibleTarget` 会匹配标题包含 `Antigravity` 的本地窗口，因此在 Windows 端安装后，打开 WSL2 远程窗口同样能加载全套配色与前端界面设置。

### 2. 安装方式与注意事项

官方 README 明确要求**由用户本人在 Windows 上直接安装，不要让 Antigravity 宿主内的 AI 代理代装或重启客户端**：

- **方式一（图形安装包）**：从 [GitHub Releases](https://github.com/RMvdesi/obsidian-prism/releases) 下载 `obsidian-prism-installer.exe` 双击安装（自动复用内置运行时；再次运行可一键卸载还原）。
- **方式二（纯 Node CLI，适合严格杀软环境）**：需 Windows 侧已安装 `Node.js >= 22`，在外部 PowerShell / 终端执行：
  ```powershell
  git clone https://github.com/RMvdesi/obsidian-prism.git
  cd obsidian-prism
  npm run install:plugin
  node tools/install-plugin.cjs --status
  ```
  不要仅运行 `npm run inject`（那是单次临时注入，重启即失效）。

### 3. 在 WSL 窗口下的生效范围

- **完全生效**：配色方案、强调色、圆角、字体、动效、2D/3D 元素周期表模型选择器、推理等级滑块、像素伙伴、壁纸、思考翻译、代码块折叠、会话导轨大纲等。
- **受限于 Windows 路径的功能**：
  - 上下文试管与用量遥测（`telemetryModule`）：Windows 端只读 Windows 本机 `~/.gemini/antigravity/`，读不到 WSL 内的对话数据库。
  - Omni 本地文件流式预览 / 行内 Git Diff：Windows 端无法直接访问 WSL 内部 Linux 路径（且出于安全策略拦截 `\\wsl$\` 等 UNC 路径）。

---

## 三、Agy Powertools 与 Obsidian Prism 共存分工

两者均通过本地 CDP 向 Antigravity 前端注入 UI，在 Windows + WSL2 场景下建议按各自优势明确分工，避免重叠项互相争夺 DOM 或叠加 GPU 占用：

### 1. Obsidian Prism（`设置 -> 外观 -> Obsidian Prism`）负责视觉外观

| 设置项 | 建议配置 | 说明 |
| :--- | :--- | :--- |
| 配色主题 / 强调色 / 圆角 / 动效 / 壁纸 / 像素伙伴 | 开启（按喜好调整） | Prism 核心视觉功能 |
| 元素周期表模型选择器 / 推理等级滑块 | 开启 | 独有交互，与 Powertools 不冲突 |
| 字体设置（`chatFont` / `codeFont`） | 仅在一边设置 | 避免两边 CSS 互相覆盖 |
| 上下文与配额遥测（`telemetryModule`） | 关闭（`off`） | 避免输入框旁控件重复，且 Windows 端读不全 WSL 对话库 |
| 宿主界面汉化（`hostLocalization`） | 关闭（`off`） | 与 Powertools 汉化二选一，避免 DOM 反复改写 |
| 思考过程翻译 / 标题翻译（`thoughtTranslate`） | 关闭（`off`） | 如需使用，两边只开一边 |
| 侧栏重构 / 紧凑侧栏 / 项目分区 | 先保持默认关闭 | 确认共存稳定后再按需开启 |

### 2. Agy Powertools（左侧栏 `Powertools -> 设置`）负责 WSL 数据与工程增强

| 设置项 | 建议配置 | 说明 |
| :--- | :--- | :--- |
| 上下文圆环 / 速度码表 / 额度指示器 / 用量看板 | 开启 | 直接运行在 WSL 中，读取 WSL 对话数据库准确 |
| 会话分支 / 原位编辑 / 全文检索 / 右侧任务进度 | 开启 | 与 Prism 互补 |
| 界面语言（汉化） | 保留在这里开启 | 若偏好 Prism 词库，则此处切回默认并改开 Prism 汉化 |
| 本地字体与字重 / 紧凑排版 / 用户气泡着色 | 保持默认或按需微调 | 尽量与 Prism 外观配置解耦；需要调粗字重（如 `500`）时可关闭 Prism 字体改由 Powertools 控制 |
| 输入框流光 / 侧栏流光 | 建议关闭 | Prism 自带极光与边缘高光，避免双重 WebGL 叠加 |
| 思考过程翻译 / 新会话标题翻译 | 两边最多只开一边 | 避免重复发起翻译请求 |

---

## 四、聊天字体调整与自定义 CSS（对话区加宽）

### 1. 聊天字体与字重

- **切换等宽字体（Obsidian Prism）**：在 `设置 -> 外观 -> Obsidian Prism -> 聊天字体` 选「自定义」，填入 Windows 已安装的等宽字体，如 `Cascadia Mono, "Microsoft YaHei"`、`Consolas, "Microsoft YaHei"` 或中英等宽字体 `Sarasa Mono SC` / `Maple Mono NF CN`。
- **调整笔画字重（Agy Powertools）**：若需要直接加粗字重（`300` / `400` / `500` / `600` / `700`），需先将 Prism 聊天字体保持默认，再在 `Powertools -> 设置 -> 常规与外观 -> 本地字体与字重` 中搜索字体并将字重设为 `500`（Medium）。

### 2. 对话区宽度扩展（`custom.css`）

Antigravity 原生通过 `--max-conversation-width`（默认 `48rem`，约 `768px`）限制正文宽度，宽屏下文字集中在中间窄列。可通过 Agy Powertools 的热重载自定义样式覆盖该变量：

- **本机生效路径（WSL）**：`~/.gemini/antigravity/plugin_data/agy-powertools/custom.css`（本机为 `/root/.gemini/antigravity/plugin_data/agy-powertools/custom.css`）
- **仓库备份文件**：[custom.css](custom.css)
- **开启方式**：在 `Powertools -> 设置 -> 常规与外观` 打开 **自定义样式 (CSS)** 开关；修改并保存文件后约 4 秒热重载生效，无需重启，且后续升级插件不会覆盖。

快速同步本机命令（仓库根目录执行）：

```sh
cp antigravity/custom.css ~/.gemini/antigravity/plugin_data/agy-powertools/custom.css
```

### 3. 当前 `custom.css` 调整说明与已知待排查项

- **已生效部分**：将 `--max-conversation-width` 从最初尝试的 `96%` 回调为 `80%`（配合 `min(100%, var(--max-conversation-width))`），对话正文与底部输入框宽度观感正常。
- **已知待继续排查项**：当右侧打开终端、命令行或浏览器等辅助分栏挤压中间区域时，Markdown 宽表格仍可能出现向左偏移并被左侧栏遮挡的现象。当前 [custom.css](custom.css) 已对 `.bleed-contain`、`.md-table-host`、`.md-table-frame`、`.agy-md-table`、`.md-table-scroll` 及 `[data-markdown-root]` 内包裹表格的容器链做了负外边距、`transform`/`translate` 与 `overflow-x: auto` 重置，但实际分栏挤压下的表格左偏表现仍待结合实时 DOM 审查进一步确认。
