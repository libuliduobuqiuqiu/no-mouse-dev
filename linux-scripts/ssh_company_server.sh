#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CONFIG_FILE="${SSH_HOSTS_CONF:-${REPO_ROOT}/configs/ssh_hosts.conf}"

ENV=""
LIST_ONLY="false"
DRY_RUN="false"
EXTRA_ARGS=()

trim() {
  local s="$1"
  s="${s#"${s%%[![:space:]]*}"}"
  s="${s%"${s##*[![:space:]]}"}"
  printf '%s' "$s"
}

list_hosts() {
  local def_port="" def_user="" def_pass=""
  local line raw_alias raw_host raw_port raw_user raw_pass raw_desc
  local alias host port user pass auth desc

  printf "%-16s %-18s %-6s %-12s %-6s %s\n" "ALIAS" "HOST" "PORT" "USER" "AUTH" "REMARK"
  printf "%-16s %-18s %-6s %-12s %-6s %s\n" "-----" "----" "----" "----" "----" "------"

  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    local stripped
    stripped="$(trim "$line")"
    [[ -z "$stripped" || "$stripped" == \#* ]] && continue

    IFS='|' read -r raw_alias raw_host raw_port raw_user raw_pass raw_desc <<< "$line"
    alias="$(trim "${raw_alias:-}")"
    host="$(trim "${raw_host:-}")"
    port="$(trim "${raw_port:-}")"
    user="$(trim "${raw_user:-}")"
    pass="$(trim "${raw_pass:-}")"
    desc="$(trim "${raw_desc:-}")"

    if [[ "$alias" == "DEFAULT" ]]; then
      [[ -n "$port" && "$port" != "-" ]] && def_port="$port"
      [[ -n "$user" && "$user" != "-" ]] && def_user="$user"
      if [[ "$pass" == "-" ]]; then
        def_pass=""
      elif [[ -n "$pass" ]]; then
        def_pass="$pass"
      fi
      continue
    fi

    port="${port:-$def_port}"
    user="${user:-$def_user}"
    if [[ "$pass" == "-" ]]; then
      auth="key"
    elif [[ -n "${pass:-$def_pass}" ]]; then
      auth="pass"
    else
      auth="key"
    fi
    printf "%-16s %-18s %-6s %-12s %-6s %s\n" "$alias" "$host" "${port:-22}" "${user:-root}" "$auth" "$desc"
  done < "$CONFIG_FILE"
}

usage() {
  cat <<EOF
用法:
  $(basename "$0") <别名> [远程命令或 ssh 参数...]
  $(basename "$0") -e <别名> [-c <配置文件>] [-- 远程命令或 ssh 参数...]
  $(basename "$0") -l

选项:
  -e <别名>         指定要连接的主机别名（兼容旧用法，也可直接写位置参数）
  -l, --list        列出所有已配置的 SSH 主机
  -c <文件>         指定自定义配置文件（默认: ${CONFIG_FILE}）
  -n, --dry-run     仅输出解析后的连接信息，不实际发起连接
  -h, --help        显示帮助与可用主机列表

示例:
  $(basename "$0") 101
  $(basename "$0") -e dev
  $(basename "$0") dev -- "df -h"
  $(basename "$0") -l
EOF
  if [[ -f "$CONFIG_FILE" ]]; then
    echo ""
    echo "当前已配置的 SSH 主机 (${CONFIG_FILE}):"
    list_hosts
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -e|--env)
      [[ $# -lt 2 ]] && { echo "错误: $1 需要参数" >&2; exit 1; }
      ENV="$2"; shift 2 ;;
    -c|--config)
      [[ $# -lt 2 ]] && { echo "错误: $1 需要参数" >&2; exit 1; }
      CONFIG_FILE="$2"; shift 2 ;;
    -l|--list)
      LIST_ONLY="true"; shift ;;
    -n|--dry-run)
      DRY_RUN="true"; shift ;;
    -h|--help)
      usage; exit 0 ;;
    --)
      shift
      EXTRA_ARGS+=("$@")
      break ;;
    -*)
      if [[ -z "$ENV" ]]; then
        echo "错误: 未知选项 $1（如需透传 ssh 选项请放在 -- 之后）" >&2
        exit 1
      fi
      EXTRA_ARGS+=("$1"); shift ;;
    *)
      if [[ -z "$ENV" ]]; then
        ENV="$1"
      else
        EXTRA_ARGS+=("$1")
      fi
      shift ;;
  esac
done

if [[ ! -f "$CONFIG_FILE" ]]; then
  echo "错误: 配置文件不存在: $CONFIG_FILE" >&2
  echo "提示: 可先从模板复制并按实际环境修改:" >&2
  echo "  cp \"${REPO_ROOT}/configs/ssh_hosts.example.conf\" \"${CONFIG_FILE}\" && chmod 600 \"${CONFIG_FILE}\"" >&2
  exit 1
fi

if [[ "$LIST_ONLY" == "true" ]]; then
  list_hosts
  exit 0
fi

if [[ -z "$ENV" ]]; then
  echo "错误: 请指定要连接的主机别名" >&2
  echo ""
  usage >&2
  exit 1
fi

# 从配置文件解析目标主机
DEF_PORT="22"
DEF_USER="root"
DEF_PASS=""

MATCHED="false"
HOST=""
PORT=""
USER=""
PASS=""
DESC=""

while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  stripped="$(trim "$line")"
  [[ -z "$stripped" || "$stripped" == \#* ]] && continue

  IFS='|' read -r raw_alias raw_host raw_port raw_user raw_pass raw_desc <<< "$line"
  alias_field="$(trim "${raw_alias:-}")"
  f_host="$(trim "${raw_host:-}")"
  f_port="$(trim "${raw_port:-}")"
  f_user="$(trim "${raw_user:-}")"
  f_pass="$(trim "${raw_pass:-}")"
  f_desc="$(trim "${raw_desc:-}")"

  if [[ "$alias_field" == "DEFAULT" ]]; then
    [[ -n "$f_port" && "$f_port" != "-" ]] && DEF_PORT="$f_port"
    [[ -n "$f_user" && "$f_user" != "-" ]] && DEF_USER="$f_user"
    if [[ "$f_pass" == "-" ]]; then
      DEF_PASS=""
    elif [[ -n "$f_pass" ]]; then
      DEF_PASS="$f_pass"
    fi
    continue
  fi

  IFS=',' read -ra alias_list <<< "$alias_field"
  for a in "${alias_list[@]}"; do
    a="$(trim "$a")"
    if [[ "$a" == "$ENV" ]]; then
      HOST="$f_host"
      PORT="${f_port:-$DEF_PORT}"
      USER="${f_user:-$DEF_USER}"
      if [[ "$f_pass" == "-" ]]; then
        PASS=""
      else
        PASS="${f_pass:-$DEF_PASS}"
      fi
      DESC="$f_desc"
      MATCHED="true"
      break 2
    fi
  done
done < "$CONFIG_FILE"

if [[ "$MATCHED" != "true" || -z "$HOST" ]]; then
  echo "错误: 未找到配置别名 '$ENV'（配置文件: ${CONFIG_FILE}）" >&2
  echo "" >&2
  list_hosts >&2
  exit 1
fi

SSH_CMD=(ssh -p "$PORT" "${USER}@${HOST}")
if [[ ${#EXTRA_ARGS[@]} -gt 0 ]]; then
  SSH_CMD+=("${EXTRA_ARGS[@]}")
fi

echo "SSH Connect [${ENV}] ${USER}@${HOST}:${PORT}${DESC:+ ($DESC)}..."
if [[ "$DRY_RUN" == "true" ]]; then
  if [[ -n "$PASS" ]]; then
    echo "[dry-run] sshpass -p \"***\" ssh -p \"${PORT}\" \"${USER}@${HOST}\"${EXTRA_ARGS[*]:+ ${EXTRA_ARGS[*]}}"
  else
    echo "[dry-run] ssh -p \"${PORT}\" \"${USER}@${HOST}\"${EXTRA_ARGS[*]:+ ${EXTRA_ARGS[*]}}"
  fi
  exit 0
fi

if [[ -n "$PASS" ]]; then
  exec sshpass -p "$PASS" "${SSH_CMD[@]}"
else
  exec "${SSH_CMD[@]}"
fi
