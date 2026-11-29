#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# CTTS 推送脚本 —— 绕过校园网 DNS 无法解析 github.com 的问题
#
# 背景：贵州大学校园网 DNS 对 github.com 返回 "Query refused"，但 GitHub 的
#      IP 本身可达（直连 443 返回 200）。git 支持 http.curloptResolve，等价于
#      curl 的 --resolve，可以把域名钉到 IP，从而完全不依赖 DNS。
#
# 为什么不写进全局配置：GitHub 的 IP 会漂移，而且实测连通性抖动很大（同一个
#      IP 可能刚返回 200、几秒后就被 reset）。所以每次运行都现查 DNS、现测连通，
#      推送失败还会自动换下一个 IP 重试，绝不把某个 IP 写死。
#
# 用法（在 Git Bash / IDEA 的 Terminal 里）：
#   bash scripts/push.sh                  # 推当前分支到 origin
#   bash scripts/push.sh master v1.3      # 推指定 ref（自动补 origin，可多个）
#   bash scripts/push.sh --dry-run        # 透传 git 选项
#   bash scripts/push.sh -h               # 看帮助
#
# 注意：脚本会主动清掉 http_proxy/https_proxy 等环境变量。本机的透明代理
#      放行 Gitee 却拒绝 GitHub，不清掉会直接失败。
# ---------------------------------------------------------------------------
set -uo pipefail

HOST="github.com"
DNS_SERVERS=(223.5.5.5 119.29.29.29 114.114.114.114 1.1.1.1)

die()  { printf '\033[31m[失败]\033[0m %s\n' "$*" >&2; exit 1; }
info() { printf '\033[36m[信息]\033[0m %s\n' "$*"; }
ok()   { printf '\033[32m[成功]\033[0m %s\n' "$*"; }

case "${1:-}" in
  -h|--help|help)
    # 打印文件顶部的注释块，去掉首行 shebang 和末尾那条分隔线
    awk 'NR==1 {next}
         /^#/  {sub(/^# ?/, ""); buf[++n] = $0; next}
         {exit}
         END   {while (n && buf[1] ~ /^-+$/) {for (i = 1; i < n; i++) buf[i] = buf[i+1]; n--}
                if (n && buf[n] ~ /^-+$/) n--
                for (i = 1; i <= n; i++) print buf[i]}' "${BASH_SOURCE[0]}"
    exit 0
    ;;
esac

REPO_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd) || die "定位仓库根目录失败"
cd "$REPO_ROOT" || die "进入仓库根目录失败: $REPO_ROOT"
info "仓库: $REPO_ROOT"

# --- 1. 清掉代理环境变量（透明代理会拒绝 GitHub）---------------------------
unset http_proxy https_proxy all_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY

# --- 2. 用公共 DNS 解析出 github.com 的候选 IP -----------------------------
# nslookup 输出在 Windows 上是 GBK，但 IP 是纯 ASCII 数字，正则提取不受影响。
# 每个 DNS 服务器的输出里，第一条 IP 是它自己，要排除掉。
# 校园网/部分公共 DNS 会返回污染的应答（如 20.6.7.17），所以不能"第一个有结果
# 就用"，必须汇总所有 DNS 的应答，再逐个做连通性实测。
candidates=()
for dns in "${DNS_SERVERS[@]}"; do
  mapfile -t got < <(
    nslookup "$HOST" "$dns" 2>/dev/null \
      | grep -oE '([0-9]{1,3}\.){3}[0-9]{1,3}' \
      | grep -vxF "$dns" \
      | grep -vE '^127\.'
  )
  if [[ ${#got[@]} -gt 0 ]]; then
    info "DNS $dns -> ${got[*]}"
    candidates+=("${got[@]}")
  else
    info "DNS $dns 无结果"
  fi
done

# 兜底：GitHub 常用入口 IP（仍会逐个实测，不通就跳过，不会把死 IP 写死）
candidates+=(20.247.166.64 20.205.243.166 140.82.112.4 140.82.113.4)

# 去重保序，最多测 8 个，避免最坏情况下等太久
mapfile -t candidates < <(printf '%s\n' "${candidates[@]}" | awk 'NF && !seen[$0]++' | head -8)
info "候选 IP 共 ${#candidates[@]} 个: ${candidates[*]}"

# --- 3. 预筛：只留下 HTTPS 能连通的 IP ------------------------------------
# 实测发现连通性会抖动（刚通 200、几秒后 reset），所以这里只是粗筛，
# 真正的判定放在第 4 步"推送成功"上。
passing=()
for ip in "${candidates[@]}"; do
  code=$(curl --noproxy '*' -s -o /dev/null -w '%{http_code}' \
              --connect-timeout 3 --max-time 6 \
              --resolve "$HOST:443:$ip" "https://$HOST" 2>/dev/null)
  if [[ "$code" =~ ^[23] ]]; then
    info "$ip 可达（HTTPS $code）"
    passing+=("$ip")
  else
    info "$ip 不可达（HTTPS ${code:-000}），排除"
  fi
done

if [[ ${#passing[@]} -eq 0 ]]; then
  die "没有可达的 GitHub IP。校园网 DNS 拒绝解析 github.com 属已知问题，但公共 DNS 与兜底 IP 全部不通，通常是出口被临时阻断，请稍后重试。"
fi

# --- 4. 逐个 IP 推送，失败就换下一个 --------------------------------------
# 参数归纳：不传 → origin HEAD；只给 ref 名 → 自动补 origin；
# 首参以 - 开头（--dry-run/--tags…）或就是 origin → 原样透传。
if [[ $# -eq 0 ]]; then
  set -- origin HEAD
elif [[ "$1" != -* && "$1" != "origin" ]]; then
  set -- origin "$@"
fi

info "执行 git push $*"

push_once() {
  git -c "http.curloptResolve=$HOST:443:$1" -c http.postBuffer=524288000 \
      -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=180 push "${@:2}"
}

err_out=""
for ip in "${passing[@]}"; do
  info "通过 $ip 推送"
  if err_out=$(push_once "$ip" "$@" 2>&1); then
    printf '%s\n' "$err_out"
    ok "推送完成（出口 IP $ip）"
    git --no-pager log --oneline -1
    git status -sb | head -1
    exit 0
  fi
  printf '%s\n' "$err_out" | sed 's/^/    /'
  # 认证 / 非快进 / 分支保护 这类错误换 IP 也没用，直接停
  if printf '%s\n' "$err_out" | grep -qiE 'authentication failed|permission denied|could not read (username|password)|403|\[rejected\]|protected branch|src refspec|does not match any|does not appear to be a git'; then
    die "推送被拒（认证 / ref 名 / 分支规则问题），换 IP 无法解决，请按上面的报错处理"
  fi
  info "$ip 推送失败，换下一个 IP 重试"
done

die "所有可达 IP 都推送失败（最后一条报错见上）。网络抖动时可以隔几十秒再跑一次。"
