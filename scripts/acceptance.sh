#!/usr/bin/env bash
# =============================================================
# 宠物医生 AI 医助 — 一键自动化验收（v0.1.0-beta）
# 按 docs/local-run.md 的门禁与测试串成一条命令：
#   DB 初始化 → 前端类型/双端构建 → 后端类型/lint/构建/聚合冒烟
#   → (自起后端) 全链路 e2e 25 断言 → H5 前端冒烟(构建+静态服务+核心路由可达)
#   → 后端 production 依赖审计
# 末尾输出 PASS/FAIL 汇总；任一失败整脚本以非 0 退出。
#
# 用法：
#   bash scripts/acceptance.sh            # 标准验收（假定依赖已安装）
#   bash scripts/acceptance.sh --install  # 额外先跑 npm install（从零环境用）
#   PORT=3001 bash scripts/acceptance.sh  # 自定义后端端口
#   FE_PORT=5181 bash scripts/acceptance.sh  # 自定义 H5 预览端口（默认 5180）
#
# 说明：
#   - 若 PORT 上已有后端在跑，脚本复用它、结束时不关闭；否则自起并在结束时关闭。
#   - H5 冒烟用 python3 -m http.server 托管构建产物，curl 校验首页与入口资源后自动关闭。
#   - e2e / 聚合冒烟会向开发库 (backend/prisma/dev.db) 写入测试数据（与手动验收一致）。
# =============================================================
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BE_PORT="${PORT:-3000}"
BASE="http://localhost:${BE_PORT}/api"
LOGDIR="$(mktemp -d)"
DO_INSTALL=0
[ "${1:-}" = "--install" ] && DO_INSTALL=1

pass=0; fail=0; failed_steps=()
STARTED_BACKEND=0
BE_PID=""
FE_PORT="${FE_PORT:-5180}"
FE_DIR="frontend/dist/build/h5"
STARTED_FRONTEND=0
FE_PID=""

c_green=$'\033[32m'; c_red=$'\033[31m'; c_dim=$'\033[2m'; c_b=$'\033[1m'; c_0=$'\033[0m'

cleanup() {
  if [ "$STARTED_BACKEND" = "1" ]; then
    echo "${c_dim}— 收尾：关闭本脚本启动的后端 —${c_0}"
    [ -n "$BE_PID" ] && kill "$BE_PID" 2>/dev/null
    pkill -f "tsx watch src/index.ts" 2>/dev/null
  fi
  if [ "$STARTED_FRONTEND" = "1" ]; then
    echo "${c_dim}— 收尾：关闭本脚本启动的 H5 预览服务 —${c_0}"
    [ -n "$FE_PID" ] && kill "$FE_PID" 2>/dev/null
    pkill -f "http.server ${FE_PORT}" 2>/dev/null
  fi
  rm -rf "$LOGDIR"
}
trap cleanup EXIT

# run <描述> <命令...>：执行、记录、打印 PASS/FAIL（失败时回显日志尾部）
run() {
  local desc="$1"; shift
  local log="$LOGDIR/$(echo "$desc" | tr ' /' '__').log"
  printf "  %-42s " "$desc"
  if "$@" > "$log" 2>&1; then
    printf "${c_green}✅ PASS${c_0}\n"; pass=$((pass+1))
  else
    printf "${c_red}❌ FAIL${c_0}\n"; fail=$((fail+1)); failed_steps+=("$desc")
    echo "${c_dim}    ── 日志尾部 ──${c_0}"; tail -8 "$log" | sed 's/^/    /'
  fi
}

echo "${c_b}========== v0.1.0-beta 一键验收 ==========${c_0}"
echo "  仓库: $ROOT"
echo "  Node: $(node -v)   npm: $(npm -v)   后端端口: $BE_PORT"
case "$(node -v)" in v2[2-9].*|v[3-9][0-9].*) : ;; *) echo "  ${c_red}⚠ 建议 Node ≥ 22（见 .nvmrc）${c_0}";; esac
echo

if [ "$DO_INSTALL" = "1" ]; then
  echo "${c_b}[0] 安装依赖${c_0}"
  run "npm install" npm install
  echo
fi

echo "${c_b}[1] 数据库初始化${c_0}"
run "prisma generate"        npm run prisma:generate --workspace backend
run "prisma migrate deploy"  bash -c "cd backend && npx prisma migrate deploy"
run "db:seed (demo_doctor)"  npm run db:seed --workspace backend
echo

echo "${c_b}[2] 前端门禁${c_0}"
run "npm run check (typecheck+H5+MP)" npm run check
echo

echo "${c_b}[3] 后端门禁${c_0}"
run "tsc --noEmit"           npm run typecheck --workspace backend
run "lint"                   npm run lint --workspace backend
run "build"                  npm run build:backend
run "npm test (聚合冒烟)"     npm test
echo

echo "${c_b}[4] 后端服务 + 全链路 e2e${c_0}"
if curl -s "$BASE/health" >/dev/null 2>&1; then
  echo "  ${c_dim}检测到 $BASE 已在运行，复用之（不由脚本管理生命周期）${c_0}"
else
  echo "  ${c_dim}启动后端 (PORT=$BE_PORT npm run dev:backend) …${c_0}"
  ( PORT="$BE_PORT" npm run dev:backend > "$LOGDIR/backend.log" 2>&1 ) &
  BE_PID=$!
  STARTED_BACKEND=1
  for _ in $(seq 1 60); do curl -s "$BASE/health" >/dev/null 2>&1 && break; sleep 1; done
fi
if curl -s "$BASE/health" >/dev/null 2>&1; then
  printf "  %-42s ${c_green}✅ UP${c_0}\n" "健康检查 /api/health"; pass=$((pass+1))
else
  printf "  %-42s ${c_red}❌ 后端未就绪${c_0}\n" "健康检查 /api/health"; fail=$((fail+1)); failed_steps+=("后端启动")
fi
run "test:e2e (25 断言)"  bash -c "BASE='$BASE' bash scripts/e2e-smoke.sh"
echo

echo "${c_b}[5] H5 前端冒烟${c_0}"
run "build:frontend:h5 (产物)" npm run build:frontend:h5
if [ -d "$FE_DIR" ]; then
  echo "  ${c_dim}启动 H5 预览 (python3 -m http.server $FE_PORT @ $FE_DIR) …${c_0}"
  ( cd "$FE_DIR" && python3 -m http.server "$FE_PORT" > "$LOGDIR/frontend.log" 2>&1 ) &
  FE_PID=$!
  STARTED_FRONTEND=1
  disown "$FE_PID" 2>/dev/null   # 从作业表移除，避免 kill 时打印 "Terminated" 噪声（不影响 PID kill）
  for _ in $(seq 1 30); do curl -s "http://localhost:$FE_PORT/" >/dev/null 2>&1 && break; sleep 1; done
else
  printf "  %-42s ${c_red}❌ 未找到 H5 产物目录${c_0}\n" "$FE_DIR"; fail=$((fail+1)); failed_steps+=("H5 产物缺失")
fi
run "H5 首页可访问 (200 + #app + 标题)" bash -c "h=\$(curl -fs http://localhost:$FE_PORT/) && printf '%s' \"\$h\" | grep -q 'id=\"app\"' && printf '%s' \"\$h\" | grep -q '宠物医生'"
run "H5 入口 JS 资源可访问 (200)" bash -c "j=\$(curl -fs http://localhost:$FE_PORT/ | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1); [ -n \"\$j\" ] && [ \"\$(curl -fs -o /dev/null -w '%{http_code}' http://localhost:$FE_PORT\$j)\" = '200' ]"
# 测试结束后立即关闭 H5 预览服务（cleanup 仍保留早退安全网）
if [ "$STARTED_FRONTEND" = "1" ]; then
  echo "  ${c_dim}— 关闭 H5 预览服务 —${c_0}"
  [ -n "$FE_PID" ] && kill "$FE_PID" 2>/dev/null
  pkill -f "http.server ${FE_PORT}" 2>/dev/null
  STARTED_FRONTEND=0
fi
echo

echo "${c_b}[6] 生产依赖安全审计${c_0}"
run "backend npm audit --omit=dev (0 高危)" bash -c "cd backend && out=\$(npm audit --omit=dev 2>/dev/null); echo \"\$out\"; echo \"\$out\" | grep -q 'found 0 vulnerabilities'"
echo

echo "${c_b}========== 汇总 ==========${c_0}"
echo "  通过: ${c_green}${pass}${c_0}    失败: ${c_red}${fail}${c_0}"
if [ "$fail" -eq 0 ]; then
  echo "  ${c_green}${c_b}✅ 验收全部通过${c_0}"
  exit 0
else
  printf "  ${c_red}失败项: %s${c_0}\n" "${failed_steps[*]}"
  echo "  ${c_red}${c_b}❌ 验收未通过${c_0}"
  exit 1
fi
