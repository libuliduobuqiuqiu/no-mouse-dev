# md-preview：一键管理多个 Markdown 文档服务

通过根目录的 `Makefile`（或直接调用 `tools/md-preview/md-preview`）管理已安装的 `mdserve`，同时为多个本地文档目录提供预览服务。

- 环境要求：Python 3.8+，支持 Linux、WSL 和 macOS，无第三方 Python 依赖。
- 依赖外部工具：需预先安装 `mdserve` 并加入 `PATH`。
- 查看帮助：在仓库根目录执行 `make` 或 `make help`。

## 配置文件

配置放在仓库根目录 `configs/` 下：

- `configs/md-preview.example.json`：提交到仓库的样例配置。
- `configs/md-preview.json`：实际生效的本机配置，已加入 `.gitignore`。

首次使用执行：

```sh
make md-preview-config
```

该命令会从样例创建 `configs/md-preview.json`（已有文件不会覆盖）。`Makefile` 顶部的 `MD_PREVIEW_CONFIG` 指定实际配置路径，也可在命令行中覆盖。

同一份配置可以定义多个服务，每个服务有独立的目录、监听地址和端口：

```json
{
  "default_service": "project",
  "services": {
    "project": {
      "directory": "..",
      "host": "127.0.0.1",
      "port": 8080,
      "open_browser": false,
      "default_doc": "Readme.md"
    },
    "manual": {
      "directory": "../manual",
      "host": "127.0.0.1",
      "port": 8081,
      "open_browser": false,
      "default_doc": "vim_manual.md"
    }
  }
}
```

字段说明：

- `services`：以服务名称为键（`all` 为批量操作保留名称，不能用作服务名）。可自由增删目录，如 `notes`、`work`。
- `directory`：支持 `~`、环境变量，以及相对于**配置文件所在目录**的路径（上例分别对应项目根目录与 `manual/`）。
- `host` / `port`：监听地址和端口，默认 `127.0.0.1:8080`。
- `default_doc`：首页文档，注意文件名大小写，默认 `README.md`。
- `open_browser`：是否自动打开浏览器，默认 `false`。
- `default_service`：可选，用于兼容旧配置并标记默认服务；前台和后台启动默认均选择全部服务。

## 常用命令

```sh
make md-preview-list                    # 列出配置的服务（支持 SERVICE=名称 过滤）
make md-preview-bg                      # 同时后台启动全部服务
make md-preview-bg SERVICE=manual       # 只后台启动 manual
make md-preview SERVICE=project         # 只前台启动 project，Ctrl+C 停止
make md-preview                         # 同时前台启动全部服务，Ctrl+C 一并停止
make md-preview-status                  # 查看全部服务状态
make md-preview-logs SERVICE=manual     # 只查看 manual 日志
make md-preview-stop SERVICE=manual     # 只停止 manual，其他服务继续运行
make md-preview-stop                    # 停止全部服务
```

其他调用方式：

- 从其他目录调用：`make -C /path/to/no-mouse-dev md-preview-bg`
- 指定其他配置文件：`make md-preview-bg MD_PREVIEW_CONFIG=/path/to/notes.json`（后续管理命令需传入相同配置路径）
- 直接调用脚本：`python3 tools/md-preview/md-preview start -b --all`（默认读取 `configs/md-preview.json`，`--service manual` 指定单个服务，`-c` 指定配置文件）

## 运行行为与状态管理

- **批量操作**：启动、停止、状态、日志命令省略 `SERVICE`（或传 `SERVICE=all`）时作用于全部服务。启动前会校验所有选中配置，同一批次存在完全相同的监听地址时会报错；单服务失败时批量操作会继续处理其余服务并返回非零退出码。
- **前台模式**：先启动所有选中服务再统一等待；`Ctrl+C` 或 `SIGTERM` 只停止本次启动的服务并清理对应状态文件，不影响原本已在后台运行的服务。
- **后台模式与安全停止**：每个服务在 `${XDG_STATE_HOME:-~/.local/state}/md-preview/<hash>/` 下独立维护 `state.json` 和追加写入的 `service.log`。停止时先校验进程启动身份，发送 `SIGTERM` 等待最多 5 秒，仍未退出时再次校验后发送 `SIGKILL`，确认退出后删除记录。
  - Linux 使用内核进程启动时间（`/proc/<pid>/stat`）与 `boot_id` 校验，避免系统改时、终端宽度变化或 PID 复用导致误杀。
  - 兼容旧版 `ps` 状态记录并在启停时自动升级；若身份无法匹配会明确报错并保留记录供排查。
  - 启停命令需使用相同用户、配置文件路径及 `XDG_STATE_HOME`。
- **注意事项**：
  - 上例配置访问地址为 `http://127.0.0.1:8080` 和 `http://127.0.0.1:8081`；端口占用时 `mdserve` 会自动换端口，实际地址以前台输出或对应日志为准。
  - 后台启动成功仅表示进程已运行，不做 HTTP 就绪检查；后台服务不会开机自启。
  - 服务身份由配置文件路径与服务名共同决定；修改目录/端口或删除/重命名服务前，请先停止旧服务。

## 运行测试

```sh
python3 -m unittest -v tools/md-preview/test_md_preview.py
```
