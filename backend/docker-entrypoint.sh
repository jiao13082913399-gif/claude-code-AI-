#!/bin/sh
# =============================================================
# 后端容器启动入口：
#   1. 应用数据库迁移 (prisma migrate deploy)
#   2. 可选执行幂等 seed (RUN_SEED=true 时；upsert，不会重复创建)
#   3. 启动传入的 CMD (默认 node dist/index.js)
# =============================================================
set -e

echo "[entrypoint] 应用数据库迁移 (prisma migrate deploy)..."
npx prisma migrate deploy

if [ "${RUN_SEED:-true}" = "true" ]; then
  echo "[entrypoint] 执行幂等 seed (RUN_SEED=${RUN_SEED:-true})..."
  npx prisma db seed || echo "[entrypoint] seed 执行失败（已忽略，可能已存在）"
fi

echo "[entrypoint] 启动后端服务: $*"
exec "$@"
