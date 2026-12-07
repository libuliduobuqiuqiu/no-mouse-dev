# Linux 快捷连接脚本说明

本目录包含配置驱动的多主机快捷连接脚本，将主机清单与脚本逻辑解耦，新增主机只需在配置文件中追加一行，无需修改脚本。

## 文件与配置模板

- MySQL 快捷连接：[auto_connect_sql.sh](auto_connect_sql.sh)（依赖 `mycli`）
  - 模板配置：[../configs/sql_hosts.example.conf](../configs/sql_hosts.example.conf)
  - 默认读取：`configs/sql_hosts.conf`（已加入 `.gitignore`，避免提交真实凭据）
- SSH 快捷连接：[ssh_company_server.sh](ssh_company_server.sh)（依赖 `ssh`，密码登录时依赖 `sshpass`）
  - 模板配置：[../configs/ssh_hosts.example.conf](../configs/ssh_hosts.example.conf)
  - 默认读取：`configs/ssh_hosts.conf`（已加入 `.gitignore`）

## 初始化本机配置

在仓库根目录执行：

```sh
cp configs/sql_hosts.example.conf configs/sql_hosts.conf && chmod 600 configs/sql_hosts.conf
cp configs/ssh_hosts.example.conf configs/ssh_hosts.conf && chmod 600 configs/ssh_hosts.conf
```

## 配置文件格式

两个配置文件采用统一的 `|` 分隔格式：

```conf
# 格式: 别名(多个别名用逗号分隔) | 主机IP | 端口 | 用户名 | 密码 | 备注(可选)
DEFAULT  | -             | 22   | root | your_default_password | 默认SSH凭据
101,dev  | 192.168.1.101 |      |      |                       | 开发服务器（继承默认端口/用户/密码）
jump     | 10.0.0.10     | 2222 | ops  | -                     | 跳板机（密码填 - 表示密钥免密或无密码）
```

- `DEFAULT` 行定义默认端口、用户名、密码；后续主机行对应列留空即自动继承，填写具体值则覆盖默认项。
- 密码列填 `-` 表示显式不使用密码（SSH 走密钥登录，MySQL 省略 `-p`）。
- 同一台主机可写多个逗号分隔的别名（如 `101,dev`），传入任意一个均可匹配。

## 常用命令

```sh
# 查看已配置主机（隐藏明文密码）
./linux-scripts/auto_connect_sql.sh -l
./linux-scripts/ssh_company_server.sh -l

# 连接数据库（同时支持位置参数与旧版 -e 参数）
./linux-scripts/auto_connect_sql.sh dev
./linux-scripts/auto_connect_sql.sh -e prod -D mydb
./linux-scripts/auto_connect_sql.sh -n dev                 # dry-run 预演解析结果

# 连接 SSH 主机（支持透传远程命令）
./linux-scripts/ssh_company_server.sh 101
./linux-scripts/ssh_company_server.sh -e dev
./linux-scripts/ssh_company_server.sh dev -- "df -h"
./linux-scripts/ssh_company_server.sh -n jump              # dry-run 预演解析结果
```

如需指定其他路径的配置文件，可通过 `-c <路径>` 参数或环境变量 `SQL_HOSTS_CONF` / `SSH_HOSTS_CONF` 覆盖默认路径。
