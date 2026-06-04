# 本地运行说明

> 宠物医生 AI 医助 MVP（后端 Express+TS / 前端 uni-app+Vue3 H5 + 微信小程序 / DB SQLite via Prisma）
> 第一版三类 Provider（存储 / 转写 / 大模型）默认 **mock**，无需任何真实 API Key 即可跑通完整闭环。

## 0. 环境要求

- Node.js **≥ 22**（推荐 **Node 22 LTS**；仓库已固化 `.nvmrc`=`22`，执行 `nvm use` 自动切换）。已在 **Node 22.22.3 LTS 与 Node 24.14.0** 双版本验证通过。
- npm（随 Node 安装；本仓库为 npm workspaces monorepo）
- 无需本地数据库服务：默认用 SQLite 文件库

## 1. 安装依赖（一次）

在仓库根目录执行（workspaces 会一并安装 backend / frontend）：

```bash
cd ~/pet-ai-assistant
npm install
```

## 2. 配置环境变量

后端：`backend/.env` 已随仓库提供（开发默认值）。如需重建，复制示例：

```bash
cp backend/.env.example backend/.env   # 若 backend/.env 不存在
```

关键默认值（开发即用，无需改动）：

```
NODE_ENV=development
PORT=3000
DATABASE_URL="file:./dev.db"
JWT_SECRET=please_change_me_in_production
STORAGE_PROVIDER=local
TRANSCRIPTION_PROVIDER=mock
LLM_PROVIDER=mock
CORS_ORIGIN=*
```

前端：H5 开发态**无需** `.env`，走 `vite.config.ts` 的 `/api` 代理到 `http://localhost:3000`。
（小程序端 / 生产需 `frontend/.env.*` 填 `VITE_API_BASE_URL`，示例见 `frontend/.env.example`。）

## 3. 初始化数据库（一次）

```bash
cd backend
npx prisma generate          # 生成 Prisma Client
npx prisma migrate deploy    # 应用 3 个迁移（init / privacy_consent / custom_tool_conversations）
npm run db:seed              # 写入测试门店 + 测试账号
```

**测试账号**：用户名 `demo_doctor` ／ 密码 `demo123456`

## 4. 启动（开发态）

开两个终端，或用 `~/.claude/launch.json` 的 `petai-backend` / `frontend-h5`：

```bash
# 终端 A —— 后端 (http://localhost:3000)
cd ~/pet-ai-assistant
npm run dev:backend

# 终端 B —— 前端 H5 (http://localhost:5173)
npm run dev:frontend
```

浏览器打开 **http://localhost:5173** → 用测试账号登录。

> 健康检查：`curl http://localhost:3000/api/health`（返回 providers 当前为 local/mock/mock）。

## 5. 构建（产物）

```bash
npm run build:backend        # 后端 -> backend/dist
npm run build:frontend:h5    # H5   -> frontend/dist/build/h5
npm run build:frontend:mp    # 小程序 -> frontend/dist/build/mp-weixin（微信开发者工具导入）
```

后端生产启动：`cd backend && npm start`（运行 `dist/index.js`，需先 `migrate deploy`）。

## 6. 质量门禁与测试

> **一键自动化验收**（推荐）：`bash scripts/acceptance.sh`
> 串起 DB 初始化 → 前端 `check` → 后端 tsc/lint/build/聚合冒烟 → 自起后端跑 e2e 25 断言 → **H5 前端冒烟（构建 + 静态服务 + 核心路由可达，测完自动关闭预览）** → 后端 production 审计，末尾输出 PASS/FAIL 汇总（任一失败回显日志尾部并非 0 退出；自起的后端/前端预览均自动关闭）。
> 从零环境加 `--install`；自定义端口用 `PORT=3001`（后端）/ `FE_PORT=5181`（H5 预览，默认 5180）。
> 下面是其中各步的单独命令：

```bash
# 前端类型检查（vue-tsc 2.2.x，Node 22/24 均通过）
npm run typecheck

# 前端构建前门禁：typecheck + H5 构建 + 小程序构建（任一失败即非 0 退出）
npm run check

# 类型检查（后端，0 报错）
cd backend && npx tsc --noEmit

# Lint（后端，0 报错 0 警告）
npm run lint --workspace backend

# 后端聚合冒烟（service 层，6 套，无需起服务，直连 DB）
npm test

# 全链路 HTTP 端到端冒烟（25 断言，需后端已在 3000 运行 + 已 seed）
npm run test:e2e
```

> 前端类型门禁已恢复：工具链升级至 **vue-tsc 2.2.12 + TypeScript 5.9.3**，`npm run typecheck` 在 Node 22/24 均可正常运行（旧 vue-tsc 1.x 在 Node 24 崩溃的问题已解决）。

## 7. 一键 Docker（可选）

```bash
cp .env.docker.example .env
docker-compose up -d --build
```

详见 `docker-compose.yml`、`deploy/nginx/pet-ai.conf`、`scripts/deploy.sh`。

## 8. 当前不支持 / 占位功能（第一版边界）

- **AI 转写 / 大模型为 mock**：返回结构化示例内容，**非真实语音识别 / 大模型结果**。切真实厂商：把 `backend/.env` 的 `TRANSCRIPTION_PROVIDER`（dingtalk/feishu/aliyun/tencent）/ `LLM_PROVIDER`（deepseek/qwen）改掉并填凭证；未接入的 provider 会抛「尚未接入」错误（占位实现已就位）。
- **占位模块（界面可见、功能未开放）**：工具广场的 6 张现成技能卡点击提示「暂未开放」；**资源库 / 项目空间 / 院长看板**为占位面板（后端 `/api/projects` 返回占位 DTO，不持久化）。注：工具广场的**自建工具对话式需求澄清**为真实可用。
- **微信小程序**：三 Tab 结构已适配、可构建产物，但**未真机审核上线**；网页录音（MediaRecorder）在小程序不可用，真机录音需 `getRecorderManager` + `scope.record`（建设中），当前小程序端仅开放「上传录音」。
- **导出**：病历 PDF / 客户画像 PDF·图片**仅 H5** 支持（小程序导出方案待接）。
- **审计后台**：`GET /api/audit-logs` 接口已留（admin 或非生产环境放行），但**无管理员前端页面**。
- **回访推送**：待办仅留 `dueTime` 字段，**不做定时推送 / 到期提醒**。
- **未纳入第一版**：HIS/EMR、支付、库存等。

## 常见问题

- **改了 `pages.json`（增删页 / tabBar）后前端报错**：需**重启前端 dev server**，HMR 不覆盖编译期页面清单。
- **端口被占**：后端 3000 / 前端 5173；`lsof -i:3000` 查占用进程。
- **登录失败 / 账号不存在**：确认已执行 `npm run db:seed`。
- **想接真实转写/大模型**：把 `backend/.env` 的 `TRANSCRIPTION_PROVIDER` / `LLM_PROVIDER` 从 `mock` 切换为对应厂商并填凭证（占位 provider 接入后生效）。
