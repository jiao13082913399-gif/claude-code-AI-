# =============================================================
# 宠物医生 AI 医助 - 前端镜像 (uni-app H5 静态构建 + Nginx)
# 阶段一：构建 H5 静态产物 (frontend/dist/build/h5)
# 阶段二：Nginx 托管静态资源 + 反向代理 /api 到后端容器
# build context 为 ./frontend。
# H5 端 VITE_API_BASE_URL 留空，走同源 /api，由本镜像内 Nginx 代理到 backend。
# =============================================================
FROM node:20-slim AS builder

WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build:h5

# -------------------------------------------------------------
FROM nginx:1.27-alpine AS runtime

# 自定义站点配置（SPA history fallback + /api 反代 + 上传体积放开）
COPY nginx.conf /etc/nginx/conf.d/default.conf

# H5 构建产物
COPY --from=builder /app/dist/build/h5 /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
