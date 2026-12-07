PROJECT_ROOT := $(dir $(abspath $(lastword $(MAKEFILE_LIST))))
PYTHON ?= python3
# 实际生效的配置：可在这里修改，也可通过 make 参数覆盖。
MD_PREVIEW_CONFIG ?= $(PROJECT_ROOT)configs/md-preview.json
# SERVICE 留空：所有操作针对全部服务。
# SERVICE=名称：指定单个服务；SERVICE=all：显式选择全部。
SERVICE ?=
MD_PREVIEW = $(PYTHON) "$(PROJECT_ROOT)tools/md-preview/md-preview" --config "$(MD_PREVIEW_CONFIG)" $(if $(filter all,$(SERVICE)),--all,$(if $(SERVICE),--service "$(SERVICE)"))

.DEFAULT_GOAL := help
.PHONY: help check update_lazyvim md-preview-config md-preview-list md-preview md-preview-bg md-preview-stop md-preview-status md-preview-logs

help:
	@printf '%s\n' \
	  '用法：make <目标> [SERVICE=名称或all] [MD_PREVIEW_CONFIG=/path/to/config.json]' \
	  '' \
	  '  help                查看帮助（默认目标）' \
	  '  check               运行测试、脚本语法检查与文档链接/索引校验' \
	  '  md-preview-config   从样例创建实际配置（已有文件不覆盖）' \
	  '  md-preview-list     列出服务及目录、配置地址' \
	  '  md-preview          前台启动全部服务，可用 SERVICE=名称 选择' \
	  '  md-preview-bg       后台启动全部服务，可用 SERVICE=名称 选择' \
	  '  md-preview-stop     停止全部服务，可用 SERVICE=名称 选择' \
	  '  md-preview-status   查看全部状态（任一未运行时返回非零退出码）' \
	  '  md-preview-logs     查看全部后台日志，可用 SERVICE=名称 选择' \
	  '  update_lazyvim      复制本机 LazyVim 配置到项目' \
	  '' \
	  '生效配置：$(MD_PREVIEW_CONFIG)'

define DOC_CHECK_SCRIPT
import pathlib, re, sys
root = pathlib.Path(sys.argv[1]).resolve()
errors = []
readme = root / "Readme.md"
readme_targets = set()
md_files = sorted(p for p in root.rglob("*.md") if ".git" not in p.parts)
for md in md_files:
    text = re.sub(r"(?ms)^```.*?^```", "", md.read_text(encoding="utf-8"))
    for target in re.findall(r"!?\[[^\]]*\]\(([^)]+)\)", text):
        target = target.strip().split()[0].split("#", 1)[0]
        if not target or re.match(r"^(?:https?|mailto):", target):
            continue
        resolved = (md.parent / target).resolve()
        if not resolved.exists():
            errors.append(f"断链 {md.relative_to(root)} -> {target}")
        elif md == readme:
            readme_targets.add(resolved)
for md in md_files:
    if md.name in {"Readme.md", "AGENTS.md"}:
        continue
    if md.resolve() not in readme_targets:
        errors.append(f"Readme.md 缺少文档入口: {md.relative_to(root)}")
if errors:
    print("\n".join(errors), file=sys.stderr)
    sys.exit(1)
print(f"Docs & links check OK ({len(md_files)} markdown files)")
endef
export DOC_CHECK_SCRIPT

check:
	$(PYTHON) -m unittest -v "$(PROJECT_ROOT)tools/md-preview/test_md_preview.py"
	sh -n "$(PROJECT_ROOT)linux-scripts/clash_for_linux.sh"
	sh -n "$(PROJECT_ROOT)linux-scripts/clash_for_mac.sh"
	bash -n "$(PROJECT_ROOT)linux-scripts/auto_connect_sql.sh"
	bash -n "$(PROJECT_ROOT)linux-scripts/ssh_company_server.sh"
	@$(PYTHON) -c "$$DOC_CHECK_SCRIPT" "$(PROJECT_ROOT)"

md-preview-config:
	@if [ -f "$(MD_PREVIEW_CONFIG)" ]; then \
	  printf '配置已存在，保留：%s\n' "$(MD_PREVIEW_CONFIG)"; \
	else \
	  mkdir -p "$$(dirname "$(MD_PREVIEW_CONFIG)")" && \
	  $(PYTHON) -c 'import pathlib, sys; pathlib.Path(sys.argv[2]).open("xb").write(pathlib.Path(sys.argv[1]).read_bytes())' "$(PROJECT_ROOT)configs/md-preview.example.json" "$(MD_PREVIEW_CONFIG)" && \
	  printf '已创建配置：%s\n' "$(MD_PREVIEW_CONFIG)"; \
	fi

NVIM_CONFIG_DIR ?= $(if $(XDG_CONFIG_HOME),$(XDG_CONFIG_HOME),$(HOME)/.config)/nvim

update_lazyvim:
	cp -r "$(NVIM_CONFIG_DIR)/lua/config" lazyvim-lua/.
	cp -r "$(NVIM_CONFIG_DIR)/lua/plugins" lazyvim-lua/.

md-preview:
	$(MD_PREVIEW) start

md-preview-list:
	$(MD_PREVIEW) list

md-preview-bg:
	$(MD_PREVIEW) start --background

md-preview-stop:
	$(MD_PREVIEW) stop

md-preview-status:
	$(MD_PREVIEW) status

md-preview-logs:
	$(MD_PREVIEW) logs
