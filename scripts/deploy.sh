#!/usr/bin/env bash
# =============================================================
# 宠物医生 AI 医助 - 一键部署脚本
# 用法: bash scripts/deploy.sh
#   - 首次运行若无根目录 .env，自动从 .env.docker.example 复制
#   - 构建并后台启动 backend + frontend（SQLite，开箱即用）
#   - 启动后打印访问地址与测试账号
# 可选: bash scripts/deploy.sh down      停止并保留数据卷
#       bash scripts/deploy.sh logs      跟踪日志
# =============================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# 兼容 docker compose (v2) 与 docker-compose (v1)
if docker compose version >/dev/null 2>&1; then
  DC="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  DC="docker-compose"
else
  echo "❌ 未检测到 docker compose，请先安装 Docker。" >&2
  exit 1
fi

ACTION="${1:-up}"

case "$ACTION" in
  down)
    echo "⏹  停止服务（保留数据卷）..."
    $DC down
    exit 0
    ;;
  logs)
    $DC logs -f
    exit 0
    ;;
  up) ;;
  *)
    echo "用法: bash scripts/deploy.sh [up|down|logs]" >&2
    exit 1
    ;;
esac

if [ ! -f .env ]; then
  echo "📝 未发现根目录 .env，从 .env.docker.example 复制..."
  cp .env.docker.example .env
  echo "   ⚠️  请编辑 .env 修改 JWT_SECRET 等敏感项后再用于生产。"
fi

WEB_PORT="$(grep -E '^WEB_PORT=' .env | head -1 | cut -d= -f2 || true)"
WEB_PORT="${WEB_PORT:-8080}"

echo "🔨 构建并启动服务..."
$DC up -d --build

echo ""
echo "✅ 部署完成。"
echo "   前端 (Web H5)  : http://localhost:${WEB_PORT}"
echo "   后端健康检查    : http://localhost:${WEB_PORT}/api/health"
echo "   测试账号        : demo_doctor / demo123456"
echo ""
echo "   查看日志: bash scripts/deploy.sh logs"
echo "   停止服务: bash scripts/deploy.sh down"
