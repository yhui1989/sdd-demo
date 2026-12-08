#!/usr/bin/env bash
# SDD 提交推送脚本（带安全护栏）
# 用法: bash scripts/sdd-ship.sh <NNN> "<阶段描述>" [--push] [--dry-run]
# 例:   bash scripts/sdd-ship.sh 001 "specify 用户注册规格" --dry-run
#       bash scripts/sdd-ship.sh 001 "specify 用户注册规格" --push
# 安全: 默认 dry-run；必须显式 --push 才推送；不执行 git reset/clean 等破坏性操作

set -euo pipefail

NNN="${1:-}"
STAGE="${2:-}"
DO_PUSH=false
DRY_RUN=true
for arg in "${@:3}"; do
  case "$arg" in
    --push) DO_PUSH=true; DRY_RUN=false ;;
    --dry-run) DRY_RUN=true ;;
    *) echo "未知参数: $arg"; exit 1 ;;
  esac
done

if [[ -z "$NNN" || -z "$STAGE" ]]; then
  echo "用法: bash scripts/sdd-ship.sh <NNN> \"<阶段描述>\" [--push] [--dry-run]"
  exit 1
fi

echo "==> [1/4] 检查本地测试标记"
# 约定: 测试通过后在 tests/ 下生成 .last-passed 标记文件（由 /sdd.implement 维护）
if [[ ! -f tests/.last-passed ]]; then
  echo "!! 未发现 tests/.last-passed 标记，无法确认测试已通过。"
  echo "   请先跑通本地测试，或（确认已通过时）执行: touch tests/.last-passed"
  echo "   已停止提交。"
  exit 1
fi
echo "    测试标记存在: $(cat tests/.last-passed 2>/dev/null || echo 'ok')"

echo "==> [2/4] 变更清单预览"
git status --short

echo "==> [3/4] 暂存变更"
git add specs/"$NNN"-* src docs tests .codebuddy .specify 2>/dev/null || true
STAGED="$(git diff --cached --name-only | wc -l | tr -d ' ')"
echo "    已暂存 $STAGED 个文件"
if [[ "$STAGED" == "0" ]]; then
  echo "    没有可提交的变更，已停止。"
  exit 1
fi

MSG="sdd($NNN): $STAGE"
if [[ "$DRY_RUN" == true ]]; then
  echo "==> [4/4] DRY-RUN 模式，不会真正提交/推送"
  echo "    将执行: git commit -m \"$MSG\""
  echo "    确认无误后加 --push 重新运行。"
  exit 0
fi

echo "==> [4/4] 提交"
git commit -m "$MSG"

if [[ "$DO_PUSH" == true ]]; then
  BRANCH="$(git branch --show-current)"
  echo "    推送分支: $BRANCH"
  git push -u origin "$BRANCH"
  echo "    完成。发 PR 请到 GitHub 网页操作（当前网络下 GitHub 连接器不可用）。"
else
  echo "    已本地提交，未推送（加 --push 推送）。"
fi
