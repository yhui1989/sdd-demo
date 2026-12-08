#!/usr/bin/env bash
# 修复办公网络 DNS 劫持导致的 GitHub 连接器失败
#
# 症状：GitHub 连接器 OAuth 成功但报
#   fetch failed (Client network socket disconnected before secure TLS connection was established)
# 根因：办公 DNS (10.251.1.1) 把 api.githubcopilot.com 污染到假 IP 30.10.33.149，
#       真实 IP 是 140.82.x.x。直连真实 IP 返回 401（服务正常），只是 DNS 错了。
# 方案：在 /etc/hosts 固定 api.githubcopilot.com 到 GitHub 官方 IP（hosts 优先级高于 DNS）。
#
# 用法（需要管理员密码）：
#   sudo bash scripts/fix-github-dns.sh          # 应用修复
#   sudo bash scripts/fix-github-dns.sh --undo   # 回滚
#   bash scripts/fix-github-dns.sh --check       # 只检查，不改文件

set -euo pipefail

HOSTS="/etc/hosts"
DOMAIN="api.githubcopilot.com"
MARKER_BEGIN="# >>> workbuddy-sdd-github-dns-fix (BEGIN)"
MARKER_END="# <<< workbuddy-sdd-github-dns-fix (END)"
# GitHub 官方 IP 段（多 DNS 交叉验证，401 = 服务正常）
IPS="140.82.112.21 140.82.113.22 140.82.114.21 140.82.112.22"

action="${1:---apply}"

echo "==> GitHub 连接器 DNS 修复"
echo "    域名: $DOMAIN"
echo "    当前系统解析: $(dscacheutil -q host -a name "$DOMAIN" 2>/dev/null | awk '/ip_address/{print $2}' | tr '\n' ' ' || echo '?')"
echo "    办公 DNS 污染 IP: 30.10.33.149（假）"
echo "    目标真实 IP: $IPS"

if [[ "$action" == "--check" ]]; then
  echo ""
  echo "==> 检查模式：不修改任何文件"
  echo "--- 当前 hosts 中的相关条目 ---"
  grep -n "$DOMAIN\|workbuddy-sdd-github-dns-fix" "$HOSTS" || echo "    无"
  echo "--- 直连真实 IP 测试 ---"
  curl -sS -o /dev/null -w "    真实 IP 直连: HTTP %{http_code} (401=服务正常)\n" \
    --max-time 10 --noproxy '*' --resolve "$DOMAIN:443:140.82.112.21" \
    "https://$DOMAIN/mcp/" 2>&1 || echo "    直连测试失败"
  exit 0
fi

if [[ "$action" == "--undo" ]]; then
  if ! grep -q "$MARKER_BEGIN" "$HOSTS"; then
    echo "    未找到修复标记，无需回滚。"
    exit 0
  fi
  if [[ "$EUID" -ne 0 ]]; then
    echo "!! 回滚需要管理员权限：sudo bash $0 --undo"
    exit 1
  fi
  cp "$HOSTS" "${HOSTS}.workbuddy-sdd.bak.$(date +%Y%m%d%H%M%S)"
  python3 - "$HOSTS" "$MARKER_BEGIN" "$MARKER_END" <<'PY'
import sys
p, begin, end = sys.argv[1:4]
lines = open(p).read().splitlines(True)
out, skip = [], False
for ln in lines:
    if begin in ln:
        skip = True
        continue
    if end in ln:
        skip = False
        continue
    if not skip:
        out.append(ln)
open(p, 'w').writelines(out)
PY
  dscacheutil -flushcache; killall -HUP mDNSResponder 2>/dev/null || true
  echo "    已回滚 hosts 并刷新 DNS 缓存。"
  exit 0
fi

# --- apply ---
if [[ "$EUID" -ne 0 ]]; then
  echo "!! 应用修复需要管理员权限：sudo bash $0"
  exit 1
fi

if grep -q "$MARKER_BEGIN" "$HOSTS"; then
  echo "    修复已存在，先回滚旧条目..."
  bash "$0" --undo >/dev/null
fi

cp "$HOSTS" "${HOSTS}.workbuddy-sdd.bak.$(date +%Y%m%d%H%M%S)"
echo "    已备份原 hosts -> ${HOSTS}.workbuddy-sdd.bak.*"

{
  echo ""
  echo "$MARKER_BEGIN"
  for ip in $IPS; do
    echo "$ip  $DOMAIN"
  done
  echo "$MARKER_END"
} >> "$HOSTS"

dscacheutil -flushcache
killall -HUP mDNSResponder 2>/dev/null || true
echo "    已写入 hosts 并刷新 DNS 缓存。"

echo ""
echo "==> 验证解析"
dscacheutil -q host -a name "$DOMAIN" 2>/dev/null | awk '/ip_address/{print "    -> "$2}'
echo ""
echo "==> 验证服务连通（401/405 = 通；ECONNRESET = 仍失败）"
curl -sS -o /dev/null -w "    HTTP %{http_code}\n" --max-time 10 \
  --noproxy '*' "https://$DOMAIN/mcp/" 2>&1 || echo "    仍失败"

echo ""
echo "完成。请回到 WorkBuddy：连接器管理页对 GitHub 点「重新连接/重连」，"
echo "若仍失败，完全退出 WorkBuddy 再重开（daemon 进程需重启才会重读 DNS）。"
