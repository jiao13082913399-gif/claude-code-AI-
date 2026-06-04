# 预发(Staging)环境部署指南

> 适用：把 **v0.1.0-beta** 部署到一台预发 / staging 服务器（Linux + Docker）。
> 默认形态：单机 docker compose，**后端 Express + SQLite（命名卷持久化）+ 前端 Nginx（H5 静态托管 + /api 反代）**，开箱即用、Provider 默认 mock。
> ⚠️ 本指南不含任何真实密钥 / 真实域名 / 真实 IP；真实值只填到服务器上的 `.env`（已被 `.gitignore` / `.dockerignore` 排除，不会进仓库或镜像）。

---

## 0. 前置条件（预发服务器）

- Linux 主机，已安装 **Docker（含 compose v2）**：`docker --version`、`docker compose version` 均可用。
- 放行对外端口（默认 `WEB_PORT=8080`；若前置独立 Nginx 做 80/443 则只需内网开 8080）。
- 拉取代码的方式（git 或上传 tar 包）。本项目仓库根含全部部署文件。

> 本机/CI 上无需安装 Docker 即可准备配置；真正 `up` 在预发服务器执行。

## 1. 获取代码

```bash
# 方式 A：git
git clone <你的仓库地址> pet-ai-assistant && cd pet-ai-assistant
# 方式 B：上传打包后解压进入目录
cd pet-ai-assistant
```

## 2. 配置环境变量（关键）

```bash
cp .env.staging.example .env
# 编辑 .env，至少修改：
#   JWT_SECRET   → 足够随机的长串：openssl rand -base64 48
#   CORS_ORIGIN  → 预发前端访问来源（勿用 * 于公网预发）
#   WEB_PORT     → 对外端口（默认 8080）
#   RUN_SEED     → 联调期 true（建 demo_doctor）；贴近生产则部署后改 false 重启
$EDITOR .env
```

- 涉及的所有变量含义见 `.env.staging.example` 内注释；完整后端变量清单见 `backend/.env.example`。
- `.env` 由 docker compose 自动读取，变量名与 `docker-compose.yml` 对应。

## 3. 构建并启动

```bash
# 一键（推荐）：自动 cp .env（若无）、构建并后台启动 backend + frontend
bash scripts/deploy.sh

# 或手动等价：
docker compose up -d --build
```

启动时后端容器入口（`backend/docker-entrypoint.sh`）会自动：
1. `prisma migrate deploy`（应用 3 个迁移）；
2. `RUN_SEED=true` 时执行幂等 seed（创建 demo_doctor）；
3. 启动 `node dist/index.js`。

## 4. 验证部署

```bash
# 健康检查（经前端 Nginx 同源反代到后端）
curl http://localhost:${WEB_PORT:-8080}/api/health
#   → {"code":0,..."status":"ok","providers":{"storage":"local","transcription":"mock","llm":"mock"}}

# 浏览器打开 http://<staging-host>:8080 → 用 demo_doctor / demo123456 登录走核心闭环
```

> 可选：把仓库代码在一台带 Node 的机器上跑 `bash scripts/acceptance.sh` 做一次完整门禁 + e2e + H5 冒烟（与部署无关，是质量回归）。

## 5. 持久化与备份

| 数据 | 位置 | 持久化方式 |
|---|---|---|
| 数据库（SQLite） | 容器内 `/data/app.db` | 命名卷 `backend_data`（`docker compose down` 不删，`down -v` 才删） |
| 上传音频 / 生成物 | 容器内 `/data/storage` | 同卷 `backend_data` |
| 运行日志 | 容器 stdout（morgan） | docker `json-file` 驱动，已配 `max-size=10m / max-file=5` 滚动；`docker compose logs -f` 查看 |

备份 / 恢复数据卷：
```bash
# 备份 backend_data 卷到 tar
docker run --rm -v pet-ai-assistant_backend_data:/data -v "$PWD":/backup alpine \
  tar czf /backup/backend_data_$(date +%F).tgz -C /data .

# 恢复（先停服务）
docker compose down
docker run --rm -v pet-ai-assistant_backend_data:/data -v "$PWD":/backup alpine \
  sh -c "rm -rf /data/* && tar xzf /backup/backend_data_YYYY-MM-DD.tgz -C /data"
docker compose up -d
```
> 卷名前缀为 compose 项目名（默认目录名 `pet-ai-assistant`），用 `docker volume ls` 确认实际名称。

## 6. 域名 + HTTPS（可选，前置一层 Nginx）

第一版同源部署已由 frontend 镜像内 Nginx 完成静态托管 + `/api` 反代。需要域名 / TLS 时，在 compose 前再加一层边缘 Nginx：

1. 用模板 `deploy/nginx/pet-ai.conf`，把 `server_name your-domain.example.com` 改为预发域名；
2. 申请证书（如 `certbot`），填 `ssl_certificate` / `ssl_certificate_key` 并打开 443 段；
3. 该层 `proxy_pass` 指向 `http://127.0.0.1:${WEB_PORT}`（frontend 容器对外端口）；
4. 宿主机 Nginx：拷到 `/etc/nginx/conf.d/` 后 `nginx -t && nginx -s reload`。

## 7. 升级 / 回滚

```bash
# 升级：拉新代码 → 重建（迁移由 entrypoint 自动 deploy）
git pull
docker compose up -d --build

# 回滚：切回上一个版本/标签后重建
git checkout v0.1.0-beta
docker compose up -d --build
```
> 迁移为向前 deploy；如新版本含破坏性 schema 变更，回滚前需评估数据兼容（当前 3 个迁移均为加表/加列，向后兼容）。

## 8. 常用运维

```bash
bash scripts/deploy.sh logs      # 跟踪日志（= docker compose logs -f）
bash scripts/deploy.sh down      # 停止（保留数据卷）
docker compose restart backend   # 重启后端
docker compose ps                # 查看状态
```

## 9. 上线前安全清单（预发→生产收敛）

- [ ] `JWT_SECRET` 已改为随机长串（非 `please_change_me`）。
- [ ] `CORS_ORIGIN` 收敛为具体域名，不用 `*`。
- [ ] 后端端口**不直接对公网**（compose 默认仅 `expose`，经前端 Nginx 暴露；勿随意打开 `ports: 3000:3000`）。
- [ ] 启用 HTTPS（边缘 Nginx + 证书）。
- [ ] 评估 `RUN_SEED=false`（不在共享环境保留 demo 测试账号）。
- [ ] 接真实 Provider 时，凭证只写服务器 `.env`，不提交仓库。
- [ ] 定期备份 `backend_data` 卷。

## 10. 切换 PostgreSQL（可选，后续）

`docker-compose.yml` 内置 `db`（profile=postgres）。切换需：改 `prisma/schema.prisma` 的 `provider=postgresql`、重生成迁移、`DATABASE_URL` 指向 `db` 服务，再 `docker compose --profile postgres up -d --build`。详见 README「切换 PostgreSQL」。当前迁移为 SQLite 方言，属后续任务，不在 v0.1.0-beta 范围。

---

### 附：本指南涉及的部署文件
`docker-compose.yml`、`backend/Dockerfile`、`backend/docker-entrypoint.sh`、`backend/.dockerignore`、`frontend/Dockerfile`、`frontend/nginx.conf`、`frontend/.dockerignore`、`deploy/nginx/pet-ai.conf`、`scripts/deploy.sh`、`.env.staging.example`（及 `.env.docker.example` / `.env.example`）。
