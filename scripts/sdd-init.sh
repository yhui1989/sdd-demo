#!/usr/bin/env bash
# SDD 工作区初始化脚本
# 用法: bash scripts/sdd-init.sh [--repo <git远程地址>] [--name <需求名>]
# 作用: 校验 Git 身份 -> 按需 git init -> 关联 remote -> 建初始提交结构
# 安全: 不删除任何文件；remote 已存在时不覆盖；全程需人工在 WorkBuddy 确认后执行

set -euo pipefail

REPO=""
NAME=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --name) NAME="$2"; shift 2 ;;
    *) echo "未知参数: $1"; echo "用法: bash scripts/sdd-init.sh [--repo <地址>] [--name <需求名>]"; exit 1 ;;
  esac
done

echo "==> [1/5] 检查 Git 身份配置"
GIT_USER="$(git config --global user.name || true)"
GIT_EMAIL="$(git config --global user.email || true)"
if [[ -z "$GIT_USER" || -z "$GIT_EMAIL" ]]; then
  echo "!! Git 身份未配置。请先执行（替换为你的信息）:"
  echo "   git config --global user.name \"杨辉\""
  echo "   git config --global user.email \"your@email.com\""
  echo "未配置身份无法提交，已停止。"
  exit 1
fi
echo "    身份: $GIT_USER <$GIT_EMAIL>"

echo "==> [2/5] 检查/初始化 Git 仓库"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "    已存在 Git 仓库，跳过 init"
else
  git init
  echo "    已初始化新仓库"
fi

echo "==> [3/5] 关联远程仓库"
if [[ -n "$REPO" ]]; then
  if git remote get-url origin >/dev/null 2>&1; then
    echo "    origin 已存在: $(git remote get-url origin)（未覆盖）"
  else
    git remote add origin "$REPO"
    echo "    已添加 origin: $REPO"
  fi
else
  echo "    未提供 --repo，跳过（可稍后手动 git remote add origin <地址>）"
fi

echo "==> [4/5] 检查占位文件"
for d in specs docs src tests scripts .codebuddy .specify; do
  if [[ ! -d "$d" ]]; then
    echo "!! 缺少目录: $d，请确认在脚手架根目录执行"
    exit 1
  fi
done
echo "    目录结构完整"

echo "==> [5/5] 预览待提交文件（git status）"
git status --short

echo ""
echo "初始化准备完成。下一步（在 WorkBuddy 里对话确认后执行）:"
echo "  1) 用 /sdd.init <需求名> 建需求目录和分支"
echo "  2) 走完规格流程后，用 /sdd.ship <NNN> 提交推送"
echo "  3) 或执行: bash scripts/sdd-ship.sh <NNN> \"<阶段>\""
echo ""
echo "提示: .codebuddy/ 和 .specify/ 建议一并提交，团队共享同一套规则。"
