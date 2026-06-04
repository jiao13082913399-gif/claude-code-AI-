# =============================================================
# 宠物医生 AI 医助 - 后端镜像 (Express + TypeScript + Prisma)
# 单阶段构建：安装依赖 → prisma generate → 编译 TS。
# 运行期由 docker-entrypoint.sh 执行 prisma migrate deploy + 幂等 seed 后启动。
# build context 为 ./backend。
# =============================================================
FROM node:20-slim

WORKDIR /app

# prisma 引擎依赖 openssl（debian-slim 不自带）
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# 先装依赖（含 devDependencies，编译与 tsx seed 需要），利用层缓存
# 注意：此处不设 NODE_ENV=production，确保 devDependencies 被安装
COPY package.json ./
RUN npm install --no-audit --no-fund

# 拷贝源码并构建
COPY . .
RUN npx prisma generate \
  && npm run build

# 运行期环境（构建完成后再设，避免影响依赖安装）
ENV NODE_ENV=production

# 数据与上传文件挂载点（与 compose 中 DATABASE_URL / STORAGE_LOCAL_DIR 对应）
RUN mkdir -p /data/storage
VOLUME ["/data"]

EXPOSE 3000

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/index.js"]
