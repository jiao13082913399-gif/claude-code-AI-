# 宠物医生 AI 医助 (Pet Doctor AI Assistant)

MVP 第一阶段工程骨架。产品形态：**Web H5 首发 + 微信小程序适配预留**。

> 当前进度：**T21 Docker 部署与 MVP 验收** 已完成（21 卡 T00–T20 全部完成 + T21 部署收官）。完整闭环：录音/上传 → 转写 → AI 生成（7 大结果）→ 编辑/采纳/导出 → 智能回访转待办；含 Docker 一键部署与手动验收文档。
>
> 🚀 部署见下文「Docker 部署」，验收见 [docs/mvp-acceptance.md](docs/mvp-acceptance.md)。
> 📌 项目状态见 [PROJECT_STATE.md](PROJECT_STATE.md)，开发历史见 [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md)，分卡说明见 [docs/dev-notes.md](docs/dev-notes.md)。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | uni-app + Vue 3 + TypeScript + Vite + Pinia (H5 首发，微信小程序构建保留) |
| 后端 | Node.js + TypeScript + Express |
| 数据库 | PostgreSQL + Prisma (本地默认 SQLite，schema 便于迁移) — *T01 已建模 16 张表，见 [docs/schema.md](docs/schema.md)* |
| 文件存储 | StorageProvider 抽象，第一版 local — *后续任务接入* |
| 语音转写 | TranscriptionProvider 抽象，默认 mock — *T03 抽象层 + mock 可跑通；钉钉/飞书/阿里云/腾讯/manual/other 占位* |
| 大模型 | LLMProvider 抽象，默认 mock — *T03 抽象层 + mock 可跑通；deepseek/qwen 占位* |

## 目录结构

```
pet-ai-assistant/
├── package.json          # npm workspaces 根 (聚合脚本)
├── .env.example          # 环境变量总览 (复制到 backend/.env)
├── .editorconfig / .prettierrc   # 统一代码规范
├── backend/              # Express + TS API 服务
│   ├── src/
│   │   ├── index.ts          # 入口 (启动 / 优雅退出)
│   │   ├── app.ts            # Express 应用装配
│   │   ├── config/env.ts     # 环境变量加载
│   │   ├── types/api.ts      # 统一响应类型 + 错误码
│   │   ├── constants/        # 枚举常量 + prompt 版本登记 (T03)
│   │   ├── providers/        # 转写 / LLM Provider 抽象与 mock 实现 (T03)
│   │   ├── services/         # auth + 转写/生成编排 + AICallLogger (T02/T03)
│   │   ├── scripts/          # ai-smoke 冒烟脚本 (T03)
│   │   ├── utils/            # response 助手 + AppError
│   │   ├── middlewares/      # requestId / notFound / errorHandler / authGuard
│   │   └── routes/           # health + auth + 路由聚合
│   ├── .env.example
│   └── tsconfig.json
├── frontend/             # uni-app 前端
│   ├── src/
│   │   ├── main.ts           # 应用入口 (注册 Pinia)
│   │   ├── pages/index/      # 首页 (含后端连通性检查)
│   │   ├── config/           # API 基础地址配置
│   │   ├── utils/request.ts  # 统一请求封装
│   │   └── types/api.ts      # 统一响应类型
│   ├── .env.example
│   ├── vite.config.ts        # 含 /api -> 后端 代理
│   └── manifest.json / pages.json
└── docs/
    └── dev-notes.md      # 开发说明 (完成范围 / 未完成范围)
```

## 环境要求

- **Node.js**：推荐 **Node 22 LTS**（仓库已固化 `.nvmrc` = `22`；执行 `nvm use` 自动切换）。
  - 已在 **Node 22.22.3 LTS** 与 **Node 24.14.0** 双版本验证 `npm run check`（typecheck + H5 + 小程序构建）全绿。
  - CI / 部署环境请以 `.nvmrc` 为准固定 Node 版本。
  - 注：旧工具链（vue-tsc 1.x + TS 4.9）在 Node 24 下 `vue-tsc` 会崩溃；现已升级至 **vue-tsc 2.2.x + TypeScript 5.9.x**，Node 24 亦可正常类型检查。
- npm >= 9

## 类型检查与构建门禁

```bash
npm run typecheck   # 前端 vue-tsc --noEmit（Node 22/24 均通过）
npm run check       # 构建前门禁：typecheck + H5 构建 + 小程序构建，任一失败即非 0 退出
```

## 快速开始

```bash
# 1. 安装依赖 (根目录，workspaces 一次装齐前后端)
cd pet-ai-assistant
npm install

# 2. 准备后端环境变量
cp .env.example backend/.env   # 默认即可本地运行 (SQLite + mock providers)

# 3. 初始化数据库 (T01：迁移 + 种子数据，首次必做)
cd backend && npx prisma migrate dev && npm run db:seed && cd ..

# 4. 启动后端 (默认 http://localhost:3000)
npm run dev:backend

# 5. 另开终端启动前端 H5 (默认 http://localhost:5173)
npm run dev:frontend
```

> 种子测试账号：用户名 `demo_doctor` / 密码 `demo123456`。数据库结构见 [docs/schema.md](docs/schema.md)。

打开 `http://localhost:5173/`，首页会自动请求 `GET /api/health` 并展示后端状态卡片。

### 单独验证后端

```bash
curl http://localhost:3000/api/health
# {"code":0,"message":"ok","data":{...},"requestId":"...","timestamp":...}
```

## Docker 部署 (T21)

一键把后端 API + 前端 H5（Nginx 托管 + 反代 `/api`）跑起来。默认数据库为 SQLite（命名卷持久化，开箱即用，与现有迁移一致）。

```bash
cd pet-ai-assistant
cp .env.docker.example .env        # 首次：复制并按需修改 JWT_SECRET 等
bash scripts/deploy.sh             # 构建并后台启动；或: docker compose up -d --build
```

启动后：

- 前端 Web H5：<http://localhost:8080>（端口由 `.env` 的 `WEB_PORT` 控制）
- 后端健康检查：<http://localhost:8080/api/health>
- 测试账号：`demo_doctor` / `demo123456`
- 常用：`bash scripts/deploy.sh logs`（日志）、`bash scripts/deploy.sh down`（停止保留数据）

### 部署组成

| 文件 | 作用 |
| --- | --- |
| `backend/Dockerfile` + `backend/docker-entrypoint.sh` | 后端镜像；启动时 `prisma migrate deploy` + 幂等 seed 再起服务 |
| `frontend/Dockerfile` + `frontend/nginx.conf` | 前端 H5 静态构建 + Nginx 托管 + 反代 `/api` 到 backend |
| `docker-compose.yml` | 编排 backend / frontend（+ 可选 postgres profile） |
| `.env.docker.example` | 部署环境变量示例（复制为根目录 `.env`） |
| `scripts/deploy.sh` | 一键构建启动 / 日志 / 停止 |
| `deploy/nginx/pet-ai.conf` | **预留**：边缘 Nginx（域名 + HTTPS/TLS 终止）模板，默认不参与 compose |

### 环境变量说明

部署期变量集中在根目录 `.env`（compose 自动读取），关键项：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `WEB_PORT` | `8080` | 前端对外端口 |
| `DATABASE_URL` | `file:/data/app.db` | DB 连接；SQLite 须用 `/data` 下路径（命名卷，勿改回 `./prisma` 否则覆盖镜像内迁移） |
| `JWT_SECRET` | `please_change_me_in_production` | **生产务必改成随机长字符串** |
| `STORAGE_LOCAL_DIR` | `/data/storage` | 音频/生成物存储目录（命名卷持久化） |
| `MAX_AUDIO_SIZE_MB` | `100` | 音频上限（须 ≤ Nginx `client_max_body_size=120m`） |
| `TRANSCRIPTION_PROVIDER` / `LLM_PROVIDER` | `mock` | AI Provider；第一版 mock 即可跑通完整链路 |
| `CORS_ORIGIN` | `*` | 同源部署（前端反代）用 `*` 即可；分离部署填前端域名 |
| `RUN_SEED` | `true` | 首启是否执行幂等 seed（建测试账号） |

完整变量（含各厂商凭证占位）见 `.env.docker.example` 与 `backend/.env.example`。

### 切换 PostgreSQL（生产路径，后续）

compose 已内置 `db`（PostgreSQL，`profile=postgres`，默认不启动）。当前 `prisma/schema.prisma` 的 `provider=sqlite`、迁移为 SQLite 方言，切换为生产 PG 需：

1. 改 `backend/prisma/schema.prisma` 的 `datasource db.provider` 为 `postgresql`；
2. 删除旧 SQLite 迁移并 `prisma migrate dev` 重新生成 PG 迁移（或 `prisma migrate diff`）；
3. `.env` 设 `DATABASE_URL=postgresql://petai:petai_password@db:5432/pet_ai_assistant?schema=public`；
4. `docker compose --profile postgres up -d --build`。

> 第一版 MVP 验收以默认 SQLite 路径为准；PG 切换属上线前的独立任务。

## 常用脚本 (根目录)

| 命令 | 说明 |
| --- | --- |
| `npm run dev:backend` | 启动后端 (tsx watch 热重载) |
| `npm run dev:frontend` | 启动前端 H5 (vite) |
| `npm run build:backend` | 后端 TS 编译到 `backend/dist` |
| `npm run build:frontend:h5` | 构建 H5 产物 |
| `npm run build:frontend:mp` | 构建微信小程序产物 (`frontend/dist/.../mp-weixin`) |
| `npm run lint` | 各 workspace lint |
| `npm run format` | Prettier 全量格式化 |

数据库脚本（在 `backend/` 目录执行）：

| 命令 | 说明 |
| --- | --- |
| `npm run prisma:migrate` | 创建并应用迁移 (`prisma migrate dev`) |
| `npm run prisma:generate` | 重新生成 Prisma Client |
| `npm run db:seed` | 写入测试门店 + 测试用户 (幂等) |
| `npm run prisma:studio` | 可视化查看数据 |
| `npm run prisma:reset` | 重置数据库并重跑迁移+seed (清库，慎用) |
| `npm run ai:smoke` | AI 抽象层冒烟 (T03)：转写 + 8 类生成 mock，校验写入 `ai_call_logs` |

## 微信小程序 (预留)

```bash
npm run build:frontend:mp
```

产物用微信开发者工具导入即可。`frontend/src/manifest.json` 中 `mp-weixin.appid` 留空，正式联调时填写。小程序端不支持 H5 代理，需在 `frontend/.env` 中设置 `VITE_API_BASE_URL` 指向后端地址。

## 统一约定

**响应结构** (成功与失败一致)：

```jsonc
{
  "code": 0,            // 0 成功；非 0 为业务错误码
  "message": "ok",
  "data": { },          // 失败时为 null
  "requestId": "uuid",  // 链路追踪 (同时回写响应头 X-Request-Id)
  "timestamp": 1700000000000
}
```

**错误码** 见 `backend/src/types/api.ts` 的 `ErrorCode`。后端任意抛出的 `AppError` 会被全局 `errorHandler` 统一转换。

**认证接口 (T02)**：`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`、`POST /api/auth/wechat-login`(mock)、`POST /api/auth/bind-wechat`。JWT 鉴权（`Authorization: Bearer <token>`），密钥来自 `JWT_SECRET`，密码 bcrypt 哈希，任何接口不返回 `password_hash`。完整契约见 [docs/api.md](docs/api.md)。

**AI 抽象层 (T03)**：转写 / 大模型 Provider 经 `TRANSCRIPTION_PROVIDER` / `LLM_PROVIDER` 环境变量切换（默认 mock，未知值回落 mock，非 mock 项为占位抛「尚未接入」）。业务层调用 `services/transcription.service.ts` 的 `transcribeRecording` 与 `services/generation.service.ts` 的 `generateFromTranscript`，内部自动写入 `ai_call_logs`。冒烟验证 `cd backend && npm run ai:smoke`。详见 [docs/dev-notes.md](docs/dev-notes.md)。

更多开发说明、完成/未完成范围见 [docs/dev-notes.md](docs/dev-notes.md)。

## MVP 收官 (T21)

21 卡 T00–T20 功能全部完成，T21 补齐 Docker 部署与手动验收文档，MVP 第一阶段收官。完整验收路径（21 步，登录 → 录音 → 转写 → 生成 → 编辑/采纳/导出 → 回访转待办 → 占位页 → 小程序编译）见 [docs/mvp-acceptance.md](docs/mvp-acceptance.md)。

上线前后续：真实转写/大模型 Provider 接入、PostgreSQL 切换、小程序真机录音/导出/真实微信登录与审核、管理员审计后台。详见 [PROJECT_STATE.md](PROJECT_STATE.md) 末尾「下一步任务」与 [docs/dev-notes.md](docs/dev-notes.md)。
