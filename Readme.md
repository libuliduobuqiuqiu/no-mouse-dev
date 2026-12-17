# no-mouse-dev
![GitHub Created At](https://img.shields.io/github/created-at/libuliduobuqiuqiu/no-mouse-dev)
![GitHub last commit](https://img.shields.io/github/last-commit/libuliduobuqiuqiu/no-mouse-dev)
![GitHub commit activity](https://img.shields.io/github/commit-activity/m/libuliduobuqiuqiu/no-mouse-dev)


## 导语
> 纯键盘开发，又叫做mouseless programming，旨在通过减少鼠标操作，完全通过用键盘进行开发工作，提高开发效率。
> 自身真实体验下来完全代替暂时还有点难度，日常公司项目开发过程，普通的IDE（goland）会使用；neovim一般都是用到自己的项目。
> 另外我只能说neovim有无限可能，而且现在有lazyvim大大降低了使用的门槛，很多插件都基本都有了，代码提示目前LSP也很完善。但是缺点也是很明显，前期你可能会需要了解到很多命令，基础的vim操作，部分会话管理和终端的操作，这些在刚上手的时候都是有一定的门槛，很容易卡壳，所以我一般都是通过保存笔记到git上。(PS: lazyvim关于命令的导航做的很清晰，这部分前期可以参考）
> 这篇文章只是粗浅把我自己搜集的一些资料稍微整理一下，方便后期检索，有兴趣的也可以互相交流。

**个人维护的关于纯键盘开发编程笔记:**
> [https://github.com/libuliduobuqiuqiu/no-mouse-dev](https://github.com/libuliduobuqiuqiu/no-mouse-dev)

## 工具

**纯键盘开发使用到的插件或者工具：**

- WSL（Windows 的 Linux 子系统；WSL 1 与 WSL 2 的实现不同）
- WezTerm(终端工具)
- Neovim（文本编辑器）
- LazyVim（Neovim 配置）
- LSP（pyright, gopls）
- zsh（oh-my-zsh 配置）
- tmux（Unix 终端复用与会话管理工具）

**日常操作速查手册：**

- [Vim 速查手册](manual/vim_manual.md)
- [Neovim / LazyVim 手册](manual/neovim_manual.md)
- [tmux 使用记录](manual/tmux_manual.md)
- [WezTerm 使用记录](manual/wezterm_manual.md)
## 环境搭建
### Windows 的 Linux 子系统：WSL
> 由于本身是windows系统，抛弃传统的vmware的虚拟机环境，直接使用现在微软的wsl，更加方便快捷，兼容性又好。已经基本满足我的Linux开发环境的要求，但早期默认安装的发行版通常放在系统盘，强迫症发作一定要安装在D盘，这部分也折腾了一下。

#### 手动安装
当前版本可在 PowerShell 中通过 `wsl --install --distribution Ubuntu --location D:\WSL\Ubuntu` 指定安装位置，是否支持该参数以本机 `wsl --help` 为准。已有发行版也可通过导出、导入迁移。参见 [WSL 基本命令](https://learn.microsoft.com/en-us/windows/wsl/basic-commands)。

**早期手动安装指定位置的记录：**
> [https://www.cnblogs.com/xiaoliangyuu/p/15506352.html](https://www.cnblogs.com/xiaoliangyuu/p/15506352.html)

#### 解决异常
**启动Windows子系统报错：**
> [https://blog.csdn.net/inthat/article/details/117805383](https://blog.csdn.net/inthat/article/details/117805383)

**旧版WSL更新内核：**
> [https://learn.microsoft.com/zh-cn/windows/wsl/install-manual#step-4---download-the-linux-kernel-update-package](https://learn.microsoft.com/zh-cn/windows/wsl/install-manual#step-4---download-the-linux-kernel-update-package)

**设置默认 WSL 用户：**

通过发行版启动器安装的 Ubuntu，可在 PowerShell 中运行 `ubuntu.exe config --default-user <用户名>`，实际启动器名称以安装的发行版为准。通过 `wsl --import` 导入的发行版没有该启动器，应在发行版内的 `/etc/wsl.conf` 设置 `[user]` 下的 `default=<用户名>`。`root` 是可选账户，不是必须的默认用户。参见 [WSL 默认用户](https://learn.microsoft.com/en-us/windows/wsl/basic-commands#change-the-default-user-for-a-distribution)。

### 终端模拟器：WezTerm
> 关于终端有很多选择，自己喜欢用那个都行，这里选择wezterm主要是能通过lua脚本控制终端的设置，高度自定义，还是挺多东西可以整的。

仓库中维护的完整模块化配置见 [wezterm/wezterm.lua](wezterm/wezterm.lua)（含快捷键、多平台适配与背景图轮换，用法见 [WezTerm 使用记录](manual/wezterm_manual.md)）。下面保留一份早期的单文件最小示例：

**Windows 上启动 WSL 的 Lua 示例：（wezterm.lua）**
```lua
-- Pull in the wezterm API
local wezterm = require 'wezterm'

-- This table will hold the configuration.
local c = {}

-- In newer versions of wezterm, use the config_builder which will
-- help provide clearer error messages
if wezterm.config_builder then
  c = wezterm.config_builder()
end


-- 配色方案（主题）
local materia = wezterm.color.get_builtin_schemes()['Brogrammer']
materia.scrollbar_thumb = '#cccccc' -- 更明显的滚动条
c.colors = materia

-- 透明背景
-- c.window_background_opacity = 0.9

-- 设置文字单元格的背景不透明度
c.text_background_opacity  = 1

-- 设置图片
c.window_background_image = "D:\\Coding\\WezTerm\\WezTerm\\wallhaven-d66zrl.jpg"
c.window_background_image_hsb = {
  -- 将背景图片亮度降为原来的 10%
  brightness = 0.1,

  -- You can adjust the hue by scaling its value.
  -- a multiplier of 1.0 leaves the value unchanged.
  hue = 1.0,

  -- You can adjust the saturation also.
  saturation = 1.0,
}

-- 取消 Windows 原生标题栏
c.window_decorations = "INTEGRATED_BUTTONS|RESIZE"

-- 滚动条尺寸为 15 ，其他方向不需要 pad
c.window_padding = { left = 0, right = 15, top = 0, bottom = 0 }

-- 启用滚动条
c.enable_scroll_bar = true

-- 进入窗口启动命令
c.default_prog = {"wsl.exe", "--cd", "~"}

-- and finally, return the configuration to wezterm
return c
```
**终端配置详解：**
> [https://wezterm.org/config/files.html](https://wezterm.org/config/files.html)

**终端默认按键定义：**
> [https://wezterm.org/config/default-keys.html](https://wezterm.org/config/default-keys.html)

### 文本编辑器：Neovim
入门配置：**LazyVim**。仓库中备份的实际配置位于 [lazyvim-lua/](lazyvim-lua/config/lazy.lua)（可通过根目录 `make update_lazyvim` 将本机配置同步到仓库），常用键位与插件说明见 [Neovim / LazyVim 手册](manual/neovim_manual.md)。

设置自定义快捷键示例（仓库实际在 [keymaps.lua](lazyvim-lua/config/keymaps.lua) 中映射为 `jk`）：
```lua
vim.keymap.set('i', 'jj', '<esc>')
```
**LazyVim按键绑定：**
> [https://www.lazyvim.org/keymaps](https://www.lazyvim.org/keymaps)

**LazyVim Keymaps：**
> [https://github.com/LazyVim/LazyVim/blob/main/lua/lazyvim/config/keymaps.lua](https://github.com/LazyVim/LazyVim/blob/main/lua/lazyvim/config/keymaps.lua)

### Python LSP插件：pyright
pyright虚拟环境库设置：(pyrightconfig.json)
```json
{
  "venvPath": "/data/PythonDemo/",
  "venv": "venv"
}
```
参考官方解决方案：
> [https://microsoft.github.io/pyright/#/import-resolution?id=configuring-your-python-environment](https://microsoft.github.io/pyright/#/import-resolution?id=configuring-your-python-environment)

### Python 虚拟环境工具：Virtualenv
下面是进入项目后自动激活当前目录 `venv/` 的简单写法，可放在 `~/.bashrc` 或 `~/.zshrc` 中。`builtin cd "$@"` 保留无参数、多个选项和带空格路径的语义；切换失败时不执行激活。此示例不会在离开目录时自动退出虚拟环境，需要手动执行 `deactivate`。

```bash
cd() {
    builtin cd "$@" || return
    if [ -f "venv/bin/activate" ]; then
        source venv/bin/activate
    fi
}
```
### Unix shell：zsh && oh-my-zsh
> zsh 是独立的 Shell，吸收了 Bash、ksh、tcsh 的一些特性，并提供自己的交互和脚本功能，不是 Bash 的扩展包。Oh My Zsh 是管理 zsh 配置、插件和主题的框架；语法高亮等功能可由相应插件提供。参见 [Zsh 官方介绍](https://zsh.sourceforge.io/Intro/intro_1.html)。

```bash
sudo apt install zsh -y
```
oh-my-zsh参考链接：
> [https://ohmyz.sh/](https://ohmyz.sh/)

oh-my-zsh主题：（powerlevel10k）
> [https://github.com/romkatv/powerlevel10k](https://github.com/romkatv/powerlevel10k)

### 会话管理工具：tmux
> tmux 是终端复用器：一个会话（session）可以包含多个窗口（window），窗口可以分成多个窗格（pane）。例如同时看日志、系统负载和连接数，可以把一个窗口分成多个窗格；离开会话后，后台程序仍可继续运行。

```bash
sudo apt install tmux
```
**加载标准个性化tmux配置：**
```shell
$ cd

$ git clone https://github.com/gpakosz/.tmux.git
$ ln -s -f .tmux/.tmux.conf
$ cp .tmux/.tmux.conf.local .
```
**tmux命令：**
> [https://github.com/gpakosz/.tmux](https://github.com/gpakosz/.tmux)

**参考教程：**
> [https://www.ruanyifeng.com/blog/2019/10/tmux.html](https://www.ruanyifeng.com/blog/2019/10/tmux.html)

## 备注
### 关于代理
代理变量需要通过 `source` 设置到当前 Shell。Linux、WSL 和 macOS 的代理地址取决于代理实际运行的位置，不能一律把 `/etc/resolv.conf` 的 DNS 地址当成代理主机。

- 代理运行在当前 Linux 或 macOS 上：使用 `127.0.0.1`。
- WSL 2 NAT 模式访问 Windows 代理：可用 `ip route show default` 中的默认网关地址作为 Windows 主机地址，代理需允许该接口连接。
- WSL 镜像网络模式：可通过 `127.0.0.1` 访问 Windows 服务。

参见 [微软 WSL 网络说明](https://learn.microsoft.com/en-us/windows/wsl/networking)。仓库提供 [clash_for_linux.sh](linux-scripts/clash_for_linux.sh) 与 [clash_for_mac.sh](linux-scripts/clash_for_mac.sh)，以下命令在项目根目录执行，端口和地址按实际情况填写：

```sh
# Linux 本机代理；WSL 访问 Windows 时改为实际可达的 Windows 地址。
export CLASH_HOST=127.0.0.1
export CLASH_PORT=7890
source ./linux-scripts/clash_for_linux.sh set
source ./linux-scripts/clash_for_linux.sh unset
# macOS 使用 ./linux-scripts/clash_for_mac.sh，默认主机同为 127.0.0.1。
```

脚本设置 `ALL_PROXY`、`http_proxy`、`https_proxy`、`HTTP_PROXY`、`HTTPS_PROXY`，使用 HTTP 代理地址；`https_proxy` / `HTTPS_PROXY` 表示 HTTPS 请求使用的代理，其代理协议仍可为 HTTP。是否读取这些变量由各应用决定。脚本不会修改 `NO_PROXY` 等其他变量。

需要快捷命令时，将下列示例中的项目路径换成自己的绝对路径：

```sh
alias clash='source /path/to/no-mouse-dev/linux-scripts/clash_for_linux.sh set'
alias unclash='source /path/to/no-mouse-dev/linux-scripts/clash_for_linux.sh unset'
```

### 关于反人类的大写键
> 如果纯键盘开发，会发现大写键基本没什么用，但是却是占在最关键的位置，很多时候每次手指去按左ctrl的时候都会受不了，所以建议把这两个键互换，大写可以用shift按住，减少使用大写键；

**windows系统上capsLock 和 ctrl键互换：**

1. 通过win+r，regedit打开注册表；
2. 找到路径（计算机\HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\Keyboard Layout）
3. 新建一个二进制值，重命名Scancode Map;
4. 编辑二进制值（保存后需**注销或重启系统**生效）
```
0000 00 00 00 00 00 00 00 00
0008 03 00 00 00 1D 00 3A 00
0010 3A 00 1D 00 00 00 00 00
0018
```
### 本地 Markdown 文档预览服务
仓库里的笔记和日常文档较多时，可以通过根目录 `Makefile` 一键管理多个 `mdserve` 预览服务（需要已安装 `mdserve` 和 Python 3.8+）。配置模板见 [configs/md-preview.example.json](configs/md-preview.example.json)：

```sh
make md-preview-config              # 首次生成本机配置 configs/md-preview.json
make md-preview-bg                  # 后台启动全部文档服务
make md-preview-status              # 查看服务状态
make md-preview-stop                # 停止全部服务
```

支持按 `SERVICE=名称` 单独启停或查看日志，完整配置说明与运行细节见 [tools/md-preview/README.md](tools/md-preview/README.md)。

### 多主机 SSH / MySQL 快捷连接脚本
`linux-scripts/` 提供了配置驱动的连接脚本 [auto_connect_sql.sh](linux-scripts/auto_connect_sql.sh)（需 `mycli`）与 [ssh_company_server.sh](linux-scripts/ssh_company_server.sh)（需 `ssh` / `sshpass`），配置模板见 [configs/sql_hosts.example.conf](configs/sql_hosts.example.conf) 与 [configs/ssh_hosts.example.conf](configs/ssh_hosts.example.conf)（本机真实配置已加入 `.gitignore`）：

```sh
cp configs/sql_hosts.example.conf configs/sql_hosts.conf && chmod 600 configs/sql_hosts.conf
cp configs/ssh_hosts.example.conf configs/ssh_hosts.conf && chmod 600 configs/ssh_hosts.conf
./linux-scripts/auto_connect_sql.sh -l
./linux-scripts/ssh_company_server.sh -l
```

支持多别名、`DEFAULT` 默认凭据继承、`-l` 列表查看与 `-n` 预演校验，详细用法与配置格式见 [linux-scripts/README.md](linux-scripts/README.md)。

### 其他折腾记录
Windows 桌宠 Clawd on Desk 与 WSL 中 AI 编程工具 hooks 的联动排查与回滚记录：

- Codex：[Codex hooks 修复记录](clawd/clawd-hooks.md)
- Antigravity CLI：[Antigravity CLI hooks 修复记录](clawd/antigravity-hooks.md)

Antigravity（Windows + WSL2）插件、主题与自定义样式配置记录：

- [Agy Powertools + Obsidian Prism 安装与自定义样式记录](antigravity/powertools-and-obsidian-prism.md)（样式文件见 [antigravity/custom.css](antigravity/custom.css)，直连动态代理启动脚本见 [antigravity/launch-antigravity-proxy.mjs](antigravity/launch-antigravity-proxy.mjs)）

### 关于最后
> 其实关于这种模式的开发，相对于传统的开发模式没有孰优孰劣之分，不要为了纯键盘而纯键盘，自己最顺手最重要，因为毕竟这些都是工具，不能真正的解决实际的业务工作。对于我来说，认为这些东西有趣，有时候折腾一下，还是蛮有成就感的就足够了，没必要完全陷入工具焦虑的误区。

