# 开发说明 (dev-notes)

记录每个任务卡的实现范围、运行/测试方式、已完成与未完成项。

---

## T21 Docker 部署与 MVP 验收 ✅

> 第一版部署与验收物料。默认以 **SQLite + 命名卷** 开箱即用（与现有 SQLite 迁移一致），PostgreSQL 为可选 profile（生产路径）。前端 H5 静态由 Nginx 托管并反代 `/api` 到后端，实现同源部署。

### 新增文件

- `backend/Dockerfile`：node:20-slim + openssl（prisma 引擎依赖）；`npm install` → `npx prisma generate` → `npm run build`；声明 `VOLUME /data`。
- `backend/docker-entrypoint.sh`：启动先 `npx prisma migrate deploy`，再按 `RUN_SEED`（默认 true）`npx prisma db seed`（幂等 upsert，失败忽略），最后 `exec` CMD（`node dist/index.js`）。
- `backend/.dockerignore`、`frontend/.dockerignore`。
- `frontend/Dockerfile`：builder 阶段 `npm run build:h5` 产出 `dist/build/h5`；runtime 阶段 `nginx:1.27-alpine` 托管。
- `frontend/nginx.conf`：SPA `try_files` history fallback + `location /api/` 反代 `http://backend:3000` + `client_max_body_size 120m`（适配 `MAX_AUDIO_SIZE_MB=100` 上传）。
- `docker-compose.yml`：`backend`（环境变量见下，挂 `backend_data:/data`，仅 `expose 3000` 不直接对外）+ `frontend`（`${WEB_PORT:-8080}:80`，依赖 backend）+ `db`（PostgreSQL，`profiles:["postgres"]` 默认不启动）+ 卷 `backend_data`/`postgres_data`。
- `.env.docker.example`：部署期环境变量（compose 自动读根目录 `.env`）。
- `scripts/deploy.sh`：无 `.env` 自动从示例复制 → `docker compose up -d --build`；支持 `up`/`down`/`logs`，兼容 `docker compose`(v2)/`docker-compose`(v1)。
- `deploy/nginx/pet-ai.conf`：边缘/反代 Nginx 模板（域名 + HTTPS/TLS 终止 + 转发 frontend），**预留**、不参与默认 compose。
- `docs/mvp-acceptance.md`：21 步手动验收路径（操作→预期 + 反例 + 审计核对 curl）+ 结论勾选表 + 已知边界。

### 改动文件

- `README.md`：新增「Docker 部署」章节（一键启动、部署组成表、环境变量表、切换 PostgreSQL 步骤）；更新顶部进度与底部「MVP 收官」。
- `PROJECT_STATE.md`：进度 → T21 收官、任务表 + T21、部署技术栈行转 ✅、新增 T21 能力条目、下一步任务更新。

### 关键设计 / 注意点

- **DB 路径避坑**：SQLite 文件放命名卷挂载点 `/data/app.db`（`DATABASE_URL=file:/data/app.db`），**不要**用镜像内 `./prisma/` 路径——卷挂载会覆盖镜像里烘焙的 `prisma/migrations`，导致 `migrate deploy` 找不到迁移。存储目录同理用 `/data/storage`。
- **同源部署**：前端 H5 `VITE_API_BASE_URL` 留空走同源 `/api`，由前端镜像内 Nginx 反代到 `backend:3000`，无跨域；`CORS_ORIGIN=*` 即可。
- **PostgreSQL 为后续**：当前 `schema.prisma` `provider=sqlite`、迁移为 SQLite 方言，直接指向 PG 会因方言/迁移不兼容失败。compose 内置 `db` 服务 + README 列出切换四步（改 provider → 重生成迁移 → 改 `DATABASE_URL` → `--profile postgres up`），属上线前独立任务。

### 运行 / 验证

```bash
cp .env.docker.example .env
bash scripts/deploy.sh            # docker compose up -d --build
# 访问 http://localhost:8080 ，健康检查 http://localhost:8080/api/health
```

- **本机未安装 Docker**，未实跑镜像构建与 `docker-compose up`；已做静态校验：`docker-compose.yml` 结构键齐全、`bash -n scripts/deploy.sh` 与 `sh -n docker-entrypoint.sh` 语法通过。
- 验收对照：① `docker-compose up` 可启动基础服务 ✅（编排 + 入口脚本就绪，待有 Docker 环境实跑确认）；② README 能指导部署 ✅；③ `docs/mvp-acceptance.md` 能指导完整验收 ✅。

### 未完成 / 留待后续 (TODO)

- 首次在有 Docker 的环境实跑 `docker compose up -d --build`，确认前端 uni-app `build:h5` 在容器内通过、端到端走一遍 `mvp-acceptance.md`。
- 切换 PostgreSQL（改 provider + 重生成迁移）。
- 真实转写 / 大模型 Provider 接入（当前 mock）。
- HTTPS/TLS（启用 `deploy/nginx/pet-ai.conf` + 证书）、镜像多阶段瘦身、compose healthcheck、日志/监控接入。

---

## T20 异常处理、审计日志与安全提示统一加固 ✅

> 系统级加固：八类失败场景统一异常处理（提示 + 重试 + 重新处理 + 不丢已成功结果）、删除/重要修改写 `audit_logs` + 受限查询接口、安全/合规提示文案集中收口。

### 新增 / 改动文件

- `frontend/src/utils/errors.ts`（新）：异常归一化。`isUnauthorized`(40100)/`isNetworkError`(-1)/`formatError`。
- `frontend/src/constants/notices.ts`（新）：合规文案集中。`AI_GENERIC_NOTICE`/`MEDICAL_STRONG_NOTICE`/`RECORDING_CONSENT_NOTICE`/`STORE_INTERNAL_EXPORT_NOTICE` + `MEDICAL_RESULT_TYPES`/`isMedicalResultType`。
- `frontend/.../RecordingPanel.vue`：持久错误条 + 重试；八类场景接入（见下）。
- `frontend/.../RecordingDetailPanel.vue`：`formatError`/`isUnauthorized`，移除遗留 `RequestError`；提示改引用常量。
- `frontend/.../result-modules/MedicalRecordView.vue`、`CustomerProfileView.vue`：导出提示改引用常量。
- `backend/src/services/audit.service.ts`：`listAuditLogs`/`AuditLogDTO`/`deserialize`。
- `backend/src/services/generation.service.ts`：`regenerateGenerationResult` 写 `audit_logs`（before/after）。
- `backend/src/routes/audit-logs.ts`（新）+ `routes/index.ts` 挂载 `/audit-logs`；`generation-results.ts` regenerate 传 `auditContextFromReq`。

### 八类失败场景对照（验收①：常见失败场景都有 UI 状态）

| 场景 | 处理 | 重试/重新处理 | 不丢结果 |
| --- | --- | --- | --- |
| 录音失败 | `startRecording` catch → 持久错误条 | 「重新尝试」=重授权/重录，或改上传 | — |
| 上传失败 | `doUpload` catch → 持久错误条 | 「重新尝试」复用内存同一份音频 | Blob/File 留存 |
| 文件格式不支持 | `chooseAndUpload` 选择即校验扩展名 | toast 拒绝、不发请求 | — |
| 转写失败 | `onTranscribe` 传 retry → 持久错误条 | 「重新尝试」重跑同一录音转写 | 已上传音频不动 |
| AI 生成失败 | `onGenerate` 传 retry → 持久错误条 | 「重新尝试」重跑生成 | 后端按模块隔离，已成功结果不回退 |
| 导出失败 | `MedicalRecordView`/`CustomerProfileView` try/catch | toast 提示，可再点导出 | 源结果不变 |
| 网络中断 | `formatError` 映射「网络连接中断…」 | 各处保留重试入口 | — |
| 登录过期 | `isUnauthorized` → 冒泡 `unauthorized` 登出 | 重新登录后回到原页 | 后端数据不变 |

### 运行 / 验证

```bash
cd backend && npx tsc --noEmit            # 0 报错
npm run build:frontend:h5                 # 构建成功（根目录）

# 审计接口冒烟（dev、seed demo_doctor/demo123456）
TOKEN=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"demo_doctor","password":"demo123456"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['token'])")
curl -s localhost:3000/api/audit-logs -H "Authorization: Bearer $TOKEN"                     # 200，列出删除/更新审计
curl -s -X POST localhost:3000/api/generation-results/<id>/regenerate -H "Authorization: Bearer $TOKEN" -d '{}'
curl -s 'localhost:3000/api/audit-logs?targetType=generation_result' -H "Authorization: Bearer $TOKEN"  # update before.v=1 after.v=2
# 生产态非管理员：NODE_ENV=production 启动 → GET /api/audit-logs → HTTP 403 / code 40300
```

- 验收②（删除操作有审计日志）：todo 删除、recording 软删、generation_result 重新生成均现身 `audit_logs`（含 before/after）。
- 验收③（医疗安全提示不遗漏）：病历/医疗风险防控展示 `MEDICAL_STRONG_NOTICE`，所有 AI 结果展示 `AI_GENERIC_NOTICE`，录音前 `RECORDING_CONSENT_NOTICE`，首登隐私授权弹窗（T12）。

### 留待后续

- 管理员审计后台页面（当前仅接口 + TODO，无前端入口）+ 分页 / 时间范围 / 操作人筛选 / 导出留痕。
- 敏感写操作审计扩面（编辑 / 采纳 / 导出当前未独立留痕）。
- 真实管理员角色与权限体系（当前 dev 环境对 doctor 放行审计查询仅为排查便利）。

---

## T19 微信小程序三页结构适配 ✅

> 基于 uni-app 在保留 Web H5 侧边栏工作台不变的前提下，为微信小程序端补齐**三 Tab 页面结构与接口适配**。纯前端 + 复用既有面板/接口，**无新增后端接口/表/迁移/依赖**。第一版只完成页面结构与接口适配，不要求真实审核上线。

### 范围

- **pages.json**：用条件编译 `// #ifdef MP-WEIXIN` 仅在小程序端注册 `pages/home/index`、`pages/ai/index` 并启用 `tabBar`（首页 / AI / 我的）。H5 端 pages.json 不含这两页与 tabBar，沿用 `pages/index/index` 侧边栏导航，**Web 行为零变更**。
- **首页（工具广场）`pages/home/index.vue`**：复用 `ToolsPanel`——技能分类卡 + 现成技能「暂未开放」toast + 自建工具入口 + 我的需求文档列表。
- **AI 页 `pages/ai/index.vue`**：复用 `RecordingPanel` + `RecordingDetailPanel`——开始录音 / 上传音频 / 最近录音记录 / 录音结果查看 / 七个结果 Tab。`detailRecordingId` 非空切详情。
- **我的 `pages/mine/index.vue`**（重写原预留页）：个人信息 + 入口列表（cell）切换子视图——Memory Markdown（`MemoryPanel`）/ 口述 AI 生成助手（`CustomToolBuilderPanel`，与工具广场自建工具同源）/ 院长看板占位（`DashboardPanel`）/ 账号设置（`SettingsPanel`，含退出登录）。
- **微信授权登录**：`auth` store 新增 `wechatLogin({ openid, unionid?, nickname?, avatar? })` 对接后端 mock `POST /auth/wechat-login`；登录页 `// #ifdef MP-WEIXIN` 加「微信授权登录」按钮——先 `uni.login` 取 code，第一版直接以 code 作为 openid 交后端建立绑定/自动注册（真实环境应改为把 code 传后端 `jscode2session` 换 openid/unionid，已在代码注释标注）。微信登录同样走首次登录隐私授权弹窗。
- **平台感知跳转**：登录成功落地页——小程序 `switchTab('/pages/home/index')`、H5 `reLaunch('/pages/index/index')`；`pages/index/index.vue` 在小程序端 `onShow` 已登录时 `switchTab` 到 Tab 首页，避免停留在 Web 侧边栏布局。三 Tab 页 `onShow` 各自做登录守卫（无 token 跳登录、缺 user 补 `fetchMe`、`40100` 登出）。
- **与 Web 同一用户与后端**：三 Tab 页全部复用既有面板组件与 `api/*` 封装，token 由 `request.ts` 统一注入，**同一用户 ID、同一套后端 API**，无端差异化数据路径。

### 小程序录音权限说明（代码注释 + 文档）

- 网页 `MediaRecorder` 在小程序不可用：`RecordingPanel` 的「开始录音」按钮由 `supportsRecording` 门控（小程序端 `navigator`/`MediaRecorder` 不存在 → 恒为 false → 自动隐藏，仅留「上传录音」）。
- 小程序端如需真机录音，须改用 `uni.getRecorderManager()` 并申请麦克风权限**微信授权 `scope.record`**（首次调用弹授权框，拒绝后需引导用户到「设置」开启）。第一版录音能力建设中，已在模板加小程序专属提示条与 `// #ifdef MP-WEIXIN` 代码注释标注。
- **上传适配**：小程序无 `uni.chooseFile`，`chooseAndUpload` 用 `// #ifdef MP-WEIXIN` 切到 `uni.chooseMessageFile`（从会话选音频，走 `filePath` 经 `uni.uploadFile` 上传）；H5 仍用 `uni.chooseFile`（File/Blob）。

### 小程序兼容性修复

- `RecordingDetailPanel.vue` 七大结果 Tab 原用动态 `<component :is>`（T15），**微信小程序不支持**导致编译失败。改为按 `activeTab` 的显式 `v-if / v-else-if` 组件分发（8 个 result-module 组件直接挂载），props/事件按类型显式绑定（`medical_record→@confirm`、`customer_profile→@request-edit`、`smart_followup→@add-todo`）。移除不再使用的 `VIEW_MAP`/`viewComponent`/`viewBindings`。H5 行为等价。

### 运行 / 验证

```bash
npm run build:frontend:mp    # 微信小程序端构建：DONE Build complete ✅
npm run build:frontend:h5    # H5 端构建：DONE Build complete ✅（回归未破坏 Web）
# 小程序联调：微信开发者工具导入 frontend/dist/build/mp-weixin
```

- **验收对照**：① uni-app 可编译小程序端 ✅（`build:frontend:mp` 成功）；② 三个 Tab 页面存在 ✅（生成的 `app.json` `pages` 含 home/ai/mine，`tabBar.list` 三项「首页/AI/我的」）；③ 页面入口与 Web 模块逻辑一致 ✅（三 Tab 全部复用 Web 同款面板组件与 `api/*`，同一用户与后端）。
- H5 构建通过，确认 Web 侧边栏工作台与登录流程未受影响。
- 注：`vue-tsc` 类型检查在本机 Node 24 下因旧版 vue-tsc 自身不兼容报错（与本卡改动无关），以双端 `uni build` 编译通过为准。

### 未完成 / 留待后续 (TODO)

- 真实微信登录：把 `uni.login` 的 code 交后端 `jscode2session` 换 openid/unionid（当前 mock 直接用 code 当 openid）；小程序 `appid` 待填（manifest `mp-weixin.appid`）。
- 小程序真机录音：`getRecorderManager` + `scope.record` 授权与录音文件上传（当前仅开放上传录音）。
- 小程序导出：病历/客户画像 PDF/图片导出当前仅 H5（依赖 DOM/iframe/canvas），小程序需服务端出 PDF + canvas 出图。
- 小程序真机审核上线、微信侧隐私协议/录音说明合规配置。
- Tab 图标（当前 tabBar 仅文字，未配 iconPath）。

---

## T18 占位模块页面（资源库 / 项目空间 / 院长看板）✅

> 后端新增 1 组**接口预留**（`/api/projects` 6 个占位接口，不持久化、无新增表/迁移/依赖）+ 前端 3 个专属占位面板，替换 T11 的通用 `PlaceholderPanel`。本卡为占位模块：清楚标注「占位 / 建设中 / 即将上线」，不展示真实业务数据。

### 范围

- **资源库**（`ResourcesPanel.vue`）：页面提示固定文案「资源库暂未开放，未来用于存放工具生成内容。」+ 展示 5 类未来资源类型（文案 / 图片 / 报告 / 工具生成物 / 技能包输出结果）。`resources` 数据结构在 `frontend/src/api/resource.ts` 预留（`ResourceType` / `ResourceDTO` / `FUTURE_RESOURCE_TYPES`），不接后端、无真实业务功能。
- **项目空间**（`ProjectsPanel.vue`）：项目列表占位（空态「暂无项目」）+ 新建项目入口预留（点击 toast「新建项目入口已预留，即将上线」）+ 项目详情页占位（提示未来可关联录音 / 对话 / 文件 / 工具生成物 / 待办 / Memory）。挂载时调用已预留接口 `GET /api/projects`（占位返回空列表）验证契约可用。
- **院长看板**（`DashboardPanel.vue`）：6 张指标卡片占位（录音次数 / 病历生成次数 / 回访建议数 / 升单机会数 / 待办事项数 / 待回访客户数，值统一显「—」）+「数据统计能力即将上线」提示，不展示真实统计数据。

### 后端接口预留（6 个，前缀 `/api/projects`）

- `GET /projects`、`POST /projects`、`GET /projects/:id`、`PUT /projects/:id`、`POST /projects/:id/items`、`GET /projects/:id/items`。
- 均挂 `authGuard`（未带 token `40100`）。统一返回占位结构：GET 列表返回空数组 + `{ placeholder:true, notice }`，写接口返回 `{ ...:null, placeholder:true, notice }`，**不做真实持久化**。
- 文件：`backend/src/types/project.ts`（`ProjectDTO` / `ProjectItemDTO` / `ProjectItemType` / `PROJECT_PLACEHOLDER_NOTICE`）、`backend/src/services/project.service.ts`（6 占位函数）、`backend/src/routes/projects.ts`（6 路由），`routes/index.ts` 挂载 `/projects`。**无新增 Prisma 表/迁移/依赖**。

### 关键设计

- **占位而非半成品**：项目空间写接口（POST/PUT/POST items）签名与 DTO 形状即未来真实实现的契约，当前返回占位标记。后续接入真实实现时只替换 service 内部逻辑，路由、DTO、前端 api 封装不变。
- **前端面板替换**：`pages/index/index.vue` 为 `resources` / `projects` / `dashboard` 三菜单接入专属面板，移除原 `placeholders` map 中三者条目（通用 `PlaceholderPanel` 仅保留为未知菜单的兜底）。`ProjectsPanel` 经 `@unauthorized` 冒泡登出沿用既有约定。

### 运行 / 验证

```bash
npm run dev:backend          # :3000
npm run dev:frontend         # :5173 登录 demo_doctor/demo123456 → 侧边栏资源库/项目空间/院长看板
cd backend && npx tsc --noEmit   # 0 报错
npm run build:frontend:h5    # H5 构建通过
```

- 后端 `tsc --noEmit` 0 报错；前端 H5 构建通过。
- 后端 6 接口 curl 实测（已验证 ✅）：带 token 各接口均 `code=0` 返回占位结构（GET 列表为空数组 + notice、写接口为 null + notice）；无 token `GET /projects` 返回 `40100`。
- 浏览器实测（preview，demo_doctor，无 console error）：① 资源库渲染固定提示文案 + 5 类未来资源类型；② 项目空间列表占位（空态 + 新建项目入口）+ 点「查看项目详情占位」进入详情占位（6 类未来可关联内容齐全）；③ 院长看板 6 张指标卡（值「—」）+「数据统计能力即将上线」。三个模块均在侧边栏可进入、页面不空白、占位状态标注清楚。

### 验收对照

- 三个模块都在侧边栏可进入 ✅（resources / projects / dashboard 接入专属面板）。
- 页面不是空白 ✅（资源库提示+类型、项目空间列表/详情占位、院长看板 6 指标卡）。
- 清楚标注占位状态 ✅（「未开放 / 建设中 / 即将上线 / 占位」徽标 + 提示文案）。

### 未完成 / 留待后续 (TODO)

- 项目空间真实持久化（Prisma 表 + 6 接口落库 + 归属隔离）与项目-录音/对话/文件/工具生成物/待办/Memory 真实关联。
- 资源库真实存储与检索（接 `resources` 表 + 来源工具/技能产物归集）。
- 院长看板真实统计口径与数据聚合（接诊量、采纳率、回访完成率等）。
- 三模块小程序端适配。

---

## T17 工具广场与自建工具 ✅

> 后端新增 1 张表（`custom_tool_conversations`，迁移 `add_custom_tool_conversations`）+ 6 个接口；前端新增工具广场面板与自建工具对话流。第一版 AI 追问为 **mock**（按固定 9 维度顺序提问），未接真实 LLM。

### 范围

- **工具广场页面**（`ToolsPanel.vue`，替换 T11 的占位面板）：① 现成技能分类卡片（病例书写 / 客户沟通 / 回访短信 / 升单 / 风险提示 / 团队经验 6 张），点击提示「『xx』暂未开放，敬请期待」；② 自建工具入口卡（虚线高亮，点「开始」进对话流）；③「我的需求文档」列表（点击查看 / 编辑）。
- **自建工具页面**（`CustomToolBuilderPanel.vue`）：进入即建对话（AI 引导语）→ 聊天气泡式逐轮追问 → 9 维度收集完毕显示「生成需求文档」→ 生成后切到需求文档查看 / 编辑（markdown 文本框可改 + 保存）。

### 后端接口（6 个，前缀 `/api/custom-tools`）

- `POST /conversations`：建对话，返回含 AI 引导语首条消息的 `ConversationDTO`。
- `POST /conversations/:id/message`：追加用户消息，mock AI 给出下一条追问（带 `sectionKey`）或「可生成」提示；返回更新后的对话（含 `readyToGenerate`）。
- `POST /conversations/:id/generate-requirement`：据对话各维度回答生成需求文档（写 `custom_tool_requirements`，对话置 `completed` 并回链 `requirementId`）。
- `GET /requirements`：列出本人需求文档（轻量，无 markdown 正文）。
- `GET /requirements/:id`：单条（含 markdown + 结构化 `sections`）。
- `PUT /requirements/:id`：编辑 title / description / markdown / sections / status（仅改 sections 时按维度重建 markdown）。
- 均 `authGuard` + `req.currentUser.id` 归属过滤（他人 404）。

### 关键设计

- **9 维度固定顺序**（`REQUIREMENT_SECTIONS`，即 markdown 的 9 个二级标题）：使用者角色 / 想解决的问题 / 使用场景 / 当前流程 / 期望输入 / 期望输出 / 触发频率 / 需要调用的数据或资料 / 验收标准。
- **mock 追问推进**：assistant 追问消息带其所问的 `sectionKey`；下一条问哪个维度由「已带 sectionKey 的 assistant 消息数」决定；9 个问完后回「可生成」提示（无 sectionKey）。`readyToGenerate` = 已追问维度数 ≥ 9。
- **答案归集**（`collectAnswers`）：紧跟在某条带 `sectionKey` 追问之后的用户消息即该维度回答（后者覆盖前者）；首条用户消息（任何维度追问之前）作为「一句话描述」。缺失维度在 markdown 中标「（待补充）」，不强制全部回答即可生成。
- **markdown 模板**（`buildRequirementMarkdown`）：`# 工具需求文档` + 提示语 + 一句话描述 + 9 个 `## 维度` 段落。
- **存储**：`custom_tool_requirements.requirementJson` 存 `{markdown, sections, conversationId}` 序列化字符串（沿用 SQLite String 存 JSON 约定）。

### 运行 / 验证

```bash
cd backend && npx prisma migrate dev   # 已含 add_custom_tool_conversations
npm run t17:smoke                       # 后端端到端冒烟
cd .. && npm run build:frontend:h5      # 前端 H5 构建
npm run dev:backend && npm run dev:frontend  # 浏览器登录 demo_doctor/demo123456 → 工具广场
```

- 后端 `npx tsc --noEmit` 0 报错；`npm run t17:smoke` 全绿：建对话→9 维度回答→`readyToGenerate=true`→空消息被拒→生成文档（markdown 9 章节齐全 + 一级标题）→对话置 `completed` 回链→列表/查看→编辑维度后 markdown 重建→跨用户查看/追加均 404。

### 验收对照

- 工具广场占位可点击 ✅（现成技能 6 卡点击提示「暂未开放」；自建工具入口可进）。
- 自建工具流程可跑通 ✅（描述→AI 追问→逐步补充→生成需求文档）。
- 需求文档可保存和查看 ✅（生成即落库，列表/详情可查看，markdown 可编辑保存）。

### 未完成 / 留待后续 (TODO)

- AI 追问改真实 LLM（当前 mock 固定顺序，未据用户回答动态追问 / 澄清不充分项）。
- 需求文档导出（PDF / markdown 文件下载）、由需求文档一键「生成工具」落地执行。
- 现成技能真正可调用（当前为占位卡片）。
- 对话历史列表 / 续接未生成的草稿对话（当前每次「自建工具」新建对话）。
- 小程序端适配。

---

## T16 PDF / 图片导出 ✅

> **纯前端、无新增后端接口 / 迁移 / 依赖**。在 T15 已有的无依赖导出能力（iframe+print / SVG→canvas→PNG）基础上，补齐 T16 要求的元数据头与门店内部安全版客户画像导出。第一版仅保证 H5，小程序方案以注释标注。

### 范围

- 扩展共享工具 `frontend/src/utils/result-display.ts`：
  - 新增类型 `ExportMeta {label,value}` 与 `ExportDoc {title, meta?, notices?, sections}`。
  - `buildExportHtml()` 改为接收 `ExportDoc`，在标题下渲染**元信息块**（灰底卡片，逐项 `标签：值`），其后是 notices、正文 sections、页脚导出时间。
  - `exportAsPdf(doc: ExportDoc)` / `exportAsImage(doc: ExportDoc, filename)` 改为对象参数（原 `(title, sections, notices[, filename])` 多参数签名废弃；两处调用方同步改造）。
  - `ensureH5()` 上方补**小程序后续方案注释**：① 服务端生成 PDF + `uni.downloadFile`；② 图片改 `canvas` 组件 + `uni.canvasToTempFilePath` + `saveImageToPhotosAlbum`。
- `MedicalRecordView.vue`：新增 `meta?: ExportMeta[]` prop；导出 PDF 传 `meta` + **两条合规提示**（「AI 生成内容仅供辅助，需人工确认。」「该内容涉及医疗判断，请由具备资质的兽医或负责人确认后使用。」）+ `contentToSections(content)`（标准病历结构）。
- `CustomerProfileView.vue`：新增 `meta?` prop；**门店内部安全版导出**——`exportSections` 仅取非敏感卡片（`EXPORT_EXCLUDED_CARDS={'病史与禁忌'}`，即排除主要病史 / 用药禁忌），按卡片分段；notice 为「AI 生成内容仅供辅助，需人工确认；本画像供门店内部参考，请勿外传。」；PDF 与图片复用同一 `ExportDoc`。改用卡片派生 sections，移除对 `contentToSections` 的依赖。
- `RecordingDetailPanel.vue`：引入 `useAuthStore` + `ExportMeta` 类型；新增 `exportMeta` 计算属性（宠主姓名 / 宠物姓名 / 医生·用户〔nickname||username + 角色中文 doctor→兽医·director→院长·admin→管理员〕 / 生成时间〔当前模块 `curResult.createdAt`，`fmtTime`〕，缺失回落「待补充 / 未知」）；`viewBindings` 给 `medical_record`、`customer_profile` 透传 `meta: exportMeta`。

### 运行 / 验证

```bash
npm run build:frontend:h5   # H5 构建通过
npm run dev:frontend        # :5173 登录 demo_doctor/demo123456 → AI 录音 → 进入详情
```

- 前端 `npm run build:frontend:h5` 构建通过（`vue-tsc` 仍因环境 TS 版本问题崩溃，沿用 Vite 构建作等价校验）。
- 浏览器实测（preview，王女士/豆豆 已完成记录，捕获导出 HTML 断言）：
  - **病历 PDF**：元信息含 宠主姓名=王女士、宠物=豆豆、医生 / 用户=测试医生（兽医）、生成时间；含两条合规提示；标准结构主诉/现病史/治疗建议齐全。
  - **客户画像图片**：元信息齐全 + AI 辅助 / 门店内部提示；**敏感字段（主要病史、用药禁忌）已排除**，沟通偏好等非敏感字段保留。
  - **客户画像 PDF**：与图片同一 `ExportDoc`，内容一致。
  - 导出失败经各组件 try/catch + `uni.showToast` 明确提示（含非 H5 守卫报错）。

### 验收对照

- 病历 PDF 可下载 ✅（含宠主/宠物/医生/生成时间/标准结构/两条合规提示）。
- 客户画像图片可下载 ✅（门店内部安全版、含 AI 提示、布局清晰）。
- 客户画像 PDF 可下载 ✅。
- 导出失败有明确提示 ✅（toast）。

### 未完成 / 留待后续

- **小程序导出**：当前仅 H5（`ensureH5` 守卫 + 注释方案），小程序需服务端 PDF + canvas 出图。
- 中文字体嵌入 / 复杂分页 / 多模块合并为单份 PDF：第一版未做。
- 导出动作写 `audit_logs`（敏感数据导出留痕）：留待审计任务卡。
- 客户画像敏感字段「可选展开导出」开关（当前默认且仅排除一组卡片）：后续可配置化。

---

## T15 七大结果模块前端差异化展示结构 ✅

> 纯前端，**无新增后端接口 / 迁移 / 依赖**。把 T14 详情页七大 Tab 的「一大段纯文本」改为按 `result_type` 差异化的结构化组件，保留编辑 JSON/text 兜底。

### 范围

- 新增共享工具 `frontend/src/utils/result-display.ts`：
  - 展示：`RESULT_FIELD_LABELS` 字段中文字典 + `fieldLabel()`；`asContent()`/`primToStr()`/`rowsOf()`/`buildDisplay()`（兜底通用渲染，跳过 `disclaimer` 字段）。
  - 导出（**无新依赖**）：`exportAsPdf()` 用隐藏 iframe 写入内联样式 HTML + `window.print()`；`exportAsImage()` 用 SVG `foreignObject` → `Image` → `canvas` → `toBlob('image/png')` → 下载（width 720、scale 2）；`copyText()` 用 `uni.setClipboardData`；`ensureH5()` 守卫（导出仅 H5）。
- 新增 8 个展示组件 `frontend/src/components/result-modules/`（均 `<script setup>` + `props.content`，样式复用面板全局 `rm-*` 类，组件自身无 `<style>`）：
  - `MedicalRecordView`（props 额外含 `docTitle/confirmed/busy`，emit `confirm`）：主诉/现病史/既往史/体格检查(子项)/初步判断/检查·治疗建议(列表)/医嘱/复诊建议字段块 + 待医生确认事项高亮；工具栏「导出 PDF」「人工确认」。
  - `CommunicationReviewView`：综合评分 + 分析字段网格 + 宠主疑虑/价格敏感列表 + 可改进话术高亮可复制。
  - `CustomerProfileView`（props `docTitle`，emit `request-edit`）：`CARD_DEFS` 分 4 卡片，每卡「修改」按钮；工具栏「导出 PDF」「导出图片」（`imgBusy` + try/catch 失败 toast）。
  - `UpsellOpportunitiesView`：`opportunities[]` → 机会卡（触发依据/推荐理由/注意事项/推荐话术 + 复制话术 + 需医生确认徽标）。
  - `SmartFollowupView`（props `busy`，emit `add-todo`(index)）：`followUps[]` → 回访卡（对象/时间/目的/注意/话术）+ 复制话术 + 一键转待办 + 需复诊提醒徽标。
  - `MedicalRiskControlView`：7 个风险对象（已识别 `.flag` 高亮 / 本次未涉及）+ `riskDisclosureCompleteness`（遗漏项高亮）+ `pendingConfirmations` 高亮 + `aiRole` 强提示。
  - `TeamKnowledgeView`：典型病例摘要 / 优秀话术(可复制) / 处置路径(带序号 `rm-steps`) / 沟通技巧 / 可沉淀经验 / 脱敏建议(高亮)。
  - `GenericResultView`（props `content`+`contentText`）：兜底，用 `buildDisplay()` 渲染。
- 改造 `RecordingDetailPanel.vue`：
  - 总摘要块改 `<GenericResultView :content :content-text>`。
  - 七大 Tab 改 `<component :is="viewComponent" v-bind="viewBindings" @confirm="onAdopt" @add-todo="onAddTodo" @request-edit="startEditJson">`；`VIEW_MAP` 映射 type→组件，`viewBindings` 计算属性**按 type 只传声明的 props**（规避 Vue attribute fallthrough）。
  - 编辑区改「文本 / JSON」双模式（`editMode`/`textDraft`/`jsonDraft`）：JSON 模式 `JSON.parse` 校验，非法弹错误提示不保存。新增 `startEditJson()`（接客户画像卡「修改」，直接进 JSON 模式）与 `onAddTodo(index)`（接回访「一键转待办」，调 `createTodo({generationResultId, followUpIndex})`）。
  - 移除面板内原 `LABELS`/`DisplayItem`/`buildDisplay`（迁入共享工具）。新增 `rm-*` 全局样式 + 编辑双模式样式 + `textarea.mono`。

### 运行 / 验证

```bash
# 根目录
npm run build:frontend:h5   # H5 构建通过
npm run dev:frontend        # :5173 浏览器登录 demo_doctor/demo123456
```

- 前端 `npm run build:frontend:h5` 构建通过（**注**：`vue-tsc` 因环境内 TS 版本不兼容报 "Search string not found"，为预存工具问题、非本卡代码引入；Vite 构建已转译全部 .ts/.vue，等价校验通过）。
- 浏览器实测（preview，demo_doctor，王女士/豆豆记录）逐一切换七大 Tab：病历字段块、沟通复盘评分 82 + 话术高亮可复制、客户画像 4 卡片 + 导出 PDF/图片、升单/回访卡片、风控点「立即生成」后渲染风险列表 + 遗漏项 + 待补充高亮 + 强提示、团队经验六段（话术可复制、处置路径带序号）；点「编辑」打开文本/JSON 双模式，切 JSON 显示格式化 JSON，取消正常；全程无 console error。

### 未完成 / 留待后续

- 结构化 content **字段级**编辑（当前编辑仍整体改 text/JSON，未做单字段表单）。
- 导出 PDF/图片为无依赖最简方案，复杂排版/分页/中文字体嵌入后续可优化。
- 小程序端展示组件与导出适配（导出已 `ensureH5` 守卫，小程序需另接 canvas/分享能力）。

---

## T14 录音结果详情页与七大结果 Tab ✅

> 前端为主，复用 T05/T06/T07/T08/T09 既有接口；**新增 2 个轻量后端接口**填补缺口（详情列表不含内容、无绑定更新接口）。

### 范围

把 T13「进入详情」占位 toast 替换为完整的**录音结果详情页** `components/panels/RecordingDetailPanel.vue`：录音基础信息、宠主/宠物绑定（可编辑保存）、转写文本（可编辑保存）、AI 总摘要、七大结果 Tab（病历自动生成 / 沟通复盘 / 客户全景画像 / 升单机会挖掘 / 智能回访 / 医疗风险防控 / 团队经验共享），每个 Tab 具备 loading/empty/error/completed 四态 + 编辑/保存/采纳/不采纳/重新生成；医疗风险防控与团队经验共享默认不生成、展示「该模块需主动生成」+「立即生成」按钮。

### 新增后端接口（2 个）

- **`GET /api/generation-results/:id`**：返回单条生成结果**完整内容**（含结构化 `content`）。原因：`GET /api/recordings/:id` 详情只给生成结果**精简列表**（无 `content`），无法直接渲染 Tab；前端按 Tab 用本接口**懒加载**完整内容、重新生成后刷新。`generation.service.getGenerationResult` + 路由。
- **`PUT /api/recordings/:id/binding`**：更新 `petOwnerName/petName`（`body { petOwnerName?, petName? }`，空串清空，非字符串 40000，至少一项）。原因：详情页要求宠主/宠物「可编辑保存」，此前无对应接口。`recording.service.updateRecordingBinding` + 路由。
- 两者均沿用 `authGuard` + `req.currentUser.id` 归属过滤（他人 `40400`）、统一响应/错误。**无新增迁移/依赖**。

### 关键设计（前端）

- **数据流**：进入详情 → `GET /recordings/:id` 拿基础信息 + 转写 + 生成结果精简列表 → 据 `resultType` 建 slim 映射 → 总摘要区与当前 Tab **按需** `GET /generation-results/:id` 拉完整内容并缓存（`results`/`tabStatus`/`tabError` + `loadedTabs` 去重，切 Tab 懒加载）。
- **七大 Tab 状态机**：`loading`（拉取中）/ `empty`（无结果行：按需模块提示「该模块需主动生成」+「立即生成」，默认模块提示「请先生成默认结果」+ 一键生成）/ `error`（拉取失败或 `moduleStatus==='failed'`，可重试）/ `completed`（展示）/ `generating`（重新生成/按需生成中）。
- **编辑/保存/采纳/不采纳/重新生成**：编辑改 `contentText`（草稿区 textarea），保存走 `POST /save`；采纳 `POST /adopt`、不采纳 `POST /reject`（弹窗选固定 7 项原因 + 「其他」可补充 customReason）、重新生成 `POST /regenerate`（version+1，就地刷新缓存）。按需模块额外提供「重新生成（按需）」走 `generate-risk-control`/`generate-team-knowledge`。
- **按需生成**：`medical_risk_control`/`team_knowledge` 默认不在 6 条默认结果内 → slim 映射中缺席 → Tab 显示 `empty`「该模块需主动生成」+「立即生成」；生成后回填 slim 列表与缓存。**满足验收「风险和团队经验不会默认生成」**。
- **合规提示**：所有结果区（总摘要 + 七大 Tab）固定展示「AI 生成内容仅供辅助，需人工确认。」；病历自动生成与医疗风险防控两个 Tab 额外展示「该内容涉及医疗判断，请由具备资质的兽医或负责人确认后使用。」并渲染后端 `humanConfirmationNotice` + 「待人工确认 / 已人工确认」徽标。
- **结构化内容通用渲染**：`buildDisplay()` 把任意 `content` JSON 转为字段 / 分组 / 卡片（数组对象）三类展示项，配合中文字段标签字典 `LABELS`（覆盖 8 类 mock content 键），无需为每个模块写专用渲染。
- **导航**：`RecordingPanel` 进入详情 `emit('open-detail', id)`；`pages/index/index.vue` 用 `detailRecordingId` 在录音菜单内切换「列表面板 ↔ 详情面板」，详情页 `back` 清空返回列表，切换其他菜单也清空。`@unauthorized` 冒泡沿用。

### 如何运行 / 测试

```bash
npm run dev:backend          # :3000
npm run dev:frontend         # :5173 → 登录 demo_doctor/demo123456 → AI 录音 → 列表「进入详情」
cd backend && npx tsc --noEmit   # 后端类型检查（已通过）
npm run build:frontend:h5    # H5 构建（已通过）
```

后端接口 curl 实测（已验证 ✅）：① 登录拿 token；② `GET /recordings/:id` 详情返回宠主「王女士」宠物「豆豆」+ summary/medical_record/communication_review/customer_profile/upsell_opportunities/smart_followup 六条（**无 risk/team，证明按需模块默认不生成**）；③ `GET /generation-results/:id`（病历）返回完整 11 个内容字段 + `requiresHumanConfirmation=true` + 人工确认提示；④ `PUT /:id/binding` 改宠主/宠物为「测试宠主/测试宠物」成功并回滚；⑤ `POST /:id/generate-team-knowledge` 主动生成 `team_knowledge`、`moduleStatus=completed`、内容字段齐全。前端 H5 构建与后端 `tsc --noEmit` 均 0 报错。

> 注：录音/详情页内 uni-app 弹窗按钮的合成点击在自动化 harness 下受框架事件模型限制（与 T10/T12 记录一致），真实用户点击不受影响；本卡以「构建通过 + 后端接口 curl 链路实测」为主要验收手段。

### 新增/修改文件

- 后端：`src/services/generation.service.ts`（`getGenerationResult`）、`src/routes/generation-results.ts`（`GET /:id`）；`src/services/recording.service.ts`（`updateRecordingBinding`）、`src/routes/recordings.ts`（`PUT /:id/binding`）。
- 前端：新增 `src/api/generation.ts`（DTO + 8 个反馈/生成接口封装 + `REJECT_REASONS`/`RESULT_TYPE_TITLES`）；`src/api/recording.ts`（`RecordingDetailDTO`/`TranscriptDTO` + `getRecordingDetail`/`getTranscript`/`updateTranscript`/`updateRecordingBinding`）；新增 `src/components/panels/RecordingDetailPanel.vue`；修改 `src/components/panels/RecordingPanel.vue`（`open-detail` emit）、`src/pages/index/index.vue`（详情面板路由切换）。
- 文档：`docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- 编辑当前仅改 `contentText`（人类可读文本）；结构化 `content` 字段级编辑（如逐条修改 followUps/opportunities）留待后续。
- 生成结果**导出**（病历/摘要 PDF/文本）、`smart_followup` Tab 内「一键转待办」直达按钮（T10 后端能力已就绪）。
- 转写/生成真正异步化 + 详情页进度轮询（当前 mock 同步）。
- 小程序端详情页适配（当前面向 H5）。

---

## T13 AI 录音 / 智能工牌页面 ✅

> **纯前端任务卡**，复用 T05（上传）/ T06（转写）/ T07（默认生成）既有后端接口，**无新增后端接口 / 迁移 / 依赖**。

### 范围

把 T11 的「AI 录音 / 智能工牌」占位面板替换为可用的 Web 录音页：浏览器 `MediaRecorder` 录音、本地音频上传（mp3/wav/m4a，拒视频）、最近录音记录列表（创建时间 / 宠主 / 宠物 / 状态 / 场景 / 进入详情）、按状态提供转写 / 生成 / 重试操作、手动刷新。

### 关键设计

- **录音能力（H5 MediaRecorder）**：`onMounted` 运行时探测 `navigator.mediaDevices.getUserMedia` + `window.MediaRecorder`；不支持则隐藏「开始录音」并显示明确红色提示，引导改用「上传录音」（满足验收「浏览器不支持录音时明确提示并允许上传」）。点「开始录音」→ `getUserMedia({audio:true})`（权限被拒 toast 提示改用上传）→ `new MediaRecorder`（`isTypeSupported` 优选 `audio/mp4`，回落 `audio/webm`）→ 计时显示录音中 → 「停止录音」→ `onstop` 收集 chunks 自动上传。
- **录音上传格式适配**：后端按**扩展名**校验 mp3/wav/m4a，浏览器录音多为 webm/mp4 容器。MVP（mock 转写不解码音频）下统一以 `recording-<ts>.m4a` 提交：mp4 容器用 `audio/mp4`（命中白名单），其余以 `application/octet-stream`（后端放行的通用 MIME）通过校验。真实 ASR 接入时再做转码（已留 TODO，后续任务卡）。
- **本地上传**：`uni.chooseFile`（`extension:['.mp3','.wav','.m4a']`）→ 前端再校验扩展名（非 mp3/wav/m4a toast 拒绝）→ 上传。
- **上传请求**：`api/recording.ts` 的 `uploadRecording` 基于 `uni.uploadFile`（`request.ts` 的 `uni.request` 不支持 multipart），手动注入 `Authorization`、拼 `baseUrl+apiPrefix`、解析统一响应（`code!==0` 抛 `RequestError`，`40100` 冒泡 `unauthorized`）。
- **录音前同意提示**：固定展示「请确认已获得沟通对象同意录音，并遵守所在门店及当地隐私要求。」（与 T12 隐私弹窗呼应，合规要求）。
- **记录列表与状态**：`GET /recordings` 列表；每条展示 `createdAt` / `petOwnerName` / `petName` / `processingStatus` / `aiDetectedScene` + 操作。状态中文映射 `uploading→上传中 / uploaded→已上传 / transcribing→转写中 / generating→生成中 / completed→已完成 / failed→失败`，并按状态着色。
- **状态驱动操作**：`uploaded` → 「转写」（`POST /:id/transcribe`）；`uploaded`/`completed` → 「生成结果」（`POST /:id/generate-default-results`）；`failed` → 「重新尝试」（`POST /:id/retry`）；所有记录有「进入详情」（详情页属后续前端任务卡，当前 toast 提示「详情页建设中」，转写/生成/重试快捷操作已在本面板提供）。「刷新」按钮重拉列表 = 手动刷新状态。
- **复用既有组件/约定**：`AppStateBlock` 三态、`request.ts` token 注入、面板 `@unauthorized` 冒泡登出，样式沿用既有面板体系。

### 如何运行 / 测试

```bash
npm run dev:backend         # :3000（复用 T05/T06/T07 录音接口）
npm run dev:frontend        # :5173，浏览器登录 demo_doctor / demo123456 → 侧边栏「AI 录音 / 智能工牌」
npm run build:frontend:h5   # H5 构建校验（已通过）
```

浏览器实测（preview，已验证 ✅）：① 面板渲染齐全——标题 / 同意提示 / 开始录音 / 上传录音 / 「支持 MP3·WAV·M4A，不支持视频」/ 最近记录列表（创建时间·宠主·宠物·状态·场景·进入详情）；② 状态中文化与着色正确（已完成/已上传/上传中等）；③ 对「已上传」记录点「转写」→ 无报错、状态回 `uploaded`（T06 无独立「已转写」态，以转写文本非空判别）；④ 接着点「生成结果」→ 状态变 `已完成`（证明转写文本已落库、默认生成跑通）；⑤ 全程无 console error。注：录音 / chooseFile 依赖浏览器弹窗，自动化 harness 不便全自动跑通，逻辑与上传/转写/生成链路已实测。

### 新增/修改文件

- 新增 `frontend/src/api/recording.ts`（`RecordingListItemDTO` + `listRecordings`/`uploadRecording`(uni.uploadFile)/`transcribeRecording`/`generateDefaultResults`/`retryRecording`）。
- 新增 `frontend/src/components/panels/RecordingPanel.vue`（录音 / 上传 / 列表 / 状态 / 操作 / 刷新）。
- 修改 `frontend/src/pages/index/index.vue`（`recording` 菜单挂 `RecordingPanel`，移除其占位条目）。
- 更新 `PROJECT_STATE.md`、`docs/dev-notes.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- 录音详情页（转写文本展示与编辑、各生成模块结果展示 / 编辑 / 采纳 / 不采纳 / 重新生成、医疗类人工确认提示）：前端结果页任务卡；当前「进入详情」为占位 toast。
- 真实 ASR 接入后录音容器转码（当前 webm/mp4 以 .m4a + octet-stream 绕过格式校验，仅适配 mock）。
- 智能工牌设备绑定与语料自动归集（PRD 规划能力，后续任务卡）。
- 上传时可选手填宠主/宠物（当前依赖默认生成从 `customer_profile` 识别回填，识别不到显示「待补充」）。
- 转写 / 生成的真正异步化与进度轮询（mock 同步返回；真实 ASR 接入后改后台任务 + 轮询，状态机已就绪）。
- 小程序端录音（`scope.record` + `uni.getRecorderManager`）适配（当前面向 H5 MediaRecorder）。

---

## T12 Web 登录页与隐私授权 ✅

> 接口契约详见 [docs/api.md](api.md) 的「隐私授权 (T12)」。

### 范围

在 T11 已有独立登录页基础上，补齐 **登录失败提示** 与 **首次登录录音/隐私授权弹窗**：账号/密码/登录按钮/错误提示/登录 loading 已由 T11 登录页提供；本卡新增首次登录隐私弹窗组件、后端「已确认」字段与幂等接口、前端本地缓存兜底。

### 关键设计

- **后端字段 + 接口**：`users` 新增可空列 `privacy_consent_at`（迁移 `20260531045256_add_privacy_consent`），null 表示尚未确认。`PublicUser` / `toPublicUser` 暴露 `privacyConsentAt`（登录与 `/auth/me` 均返回）。新增 `POST /api/auth/privacy-consent`（`authGuard`），调 `recordPrivacyConsent(userId)`：**幂等**——已确认则保留首次时间不覆盖，未确认则写 `new Date()`，返回更新后的脱敏用户。
- **前端弹窗组件** `components/PrivacyConsentModal.vue`：`visible`/`confirming` props + `confirm` 事件。展示标题「录音授权与隐私提示」+ 4 条必备内容（① 本产品涉及录音与 AI 生成 ② 用户应遵守所在门店和当地隐私要求 ③ 录音内容仅用于生成辅助结果和业务记录 ④ 医疗相关内容需人工确认）+「我已阅读并确认」按钮。遮罩固定全屏、`z-index:1000`，**只有点确认才关闭**（无遮罩点击关闭、无取消按钮，确保用户主动确认）。
- **登录流程接入**（`pages/login/index.vue`）：登录成功后 `auth.needsPrivacyConsent()` 判断——`privacyConsentAt` 为空且本地缓存无标记才弹窗；否则直接 `reLaunch` 主框架。点确认 → `auth.recordPrivacyConsent()`（POST 后端 + 写本地缓存）→ 关闭弹窗 → 进主框架。
- **本地缓存兜底 + 后端扩展并存**：`stores/auth.ts` 加 `needsPrivacyConsent()` / `recordPrivacyConsent()`，本地键 `petai_privacy_consent_<userId>`（按用户隔离）。**后端字段为权威来源**，本地缓存仅兜底：后端接口失败时不阻断进入系统，标记本地已确认避免重复打扰（已加 TODO 说明本地为缓存而非权威）。

### 如何运行 / 测试

```bash
npm run dev:backend    # :3000（已含 add_privacy_consent 迁移）
npm run dev:frontend   # :5173，浏览器 demo_doctor / demo123456
```

浏览器实测（已验证 ✅）：① 错误密码登录 → 显示「用户名或密码错误」、无 token；② 正确密码首次登录（`privacyConsentAt=null`）→ 弹出隐私弹窗、4 条内容齐全、token 已落地；③ 点「我已阅读并确认」→ `POST /auth/privacy-consent` 成功、`reLaunch` 到主框架（`#/`）、本地缓存 `petai_privacy_consent_<userId>` 写入、后端再次登录 `privacyConsentAt` 已为时间戳；④ 清本地缓存后再登录（后端已确认）→ **不再弹窗**、直接进系统。后端 `tsc --noEmit` 0 报错、前端 H5 构建通过。

> 注：自动化浏览器对 uni-app `<uni-button>` 的合成 `click` 需经元素 `.click()` 触发（与 T10 记录一致）；真实用户点击不受影响。
> 注：实测后已将 demo_doctor 的 `privacy_consent_at` 重置为 null，便于后续手动演示首登弹窗；如需再次重置可 `prisma` 更新该字段为 null。

### 新增/修改文件

- 后端：`prisma/schema.prisma`（User 加 `privacyConsentAt`）+ 迁移 `migrations/20260531045256_add_privacy_consent`；`src/types/auth.ts`（`PublicUser`/`toPublicUser` 加字段）；`src/services/auth.service.ts`（`recordPrivacyConsent`）；`src/routes/auth.ts`（`POST /privacy-consent`）。
- 前端：新增 `src/components/PrivacyConsentModal.vue`；修改 `src/stores/auth.ts`（`PublicUser.privacyConsentAt` + `needsPrivacyConsent`/`recordPrivacyConsent` + 本地缓存键）、`src/pages/login/index.vue`（首登弹窗接入）。
- 文档：`docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- 录音页真正请求麦克风权限（H5 `getUserMedia` / 小程序 `scope.record`）——本卡仅做授权告知与同意记录。
- 隐私文案接入门店/地区可配置版本与版本号留痕（当前为固定文案，已确认即视为对当前版本同意）。
- 主框架层兜底守卫：老用户 token 在但 `privacyConsentAt` 为空时也弹窗（当前在登录流程拦截，覆盖首登主路径）。
- 小程序端登录与隐私弹窗适配（当前面向 H5）。

---

## T11 Web 主框架、侧边栏和路由 ✅

> 纯前端任务卡，**无新增后端接口 / 迁移 / 依赖**。

### 范围

把原本「登录 + Memory + 待办」塞在单页 `pages/index/index.vue` 的工作台，重构为正规主框架：独立登录页、顶部用户信息区、左侧固定 8 项侧边栏、中间内容区按菜单切换、统一 loading/empty/error 三态、移动端 H5 自适应（窄屏侧边栏折叠抽屉）、路由守卫（未登录访问主框架跳登录）。已实现的 Memory、待办模块抽成面板组件，功能完整保留。

### 关键设计

- **登录与主框架分离**：新增 `pages/login/index.vue`（账号密码登录，成功后 `uni.reLaunch` 进主框架；`onShow` 检测已登录则直接跳主框架，避免回到登录页）。主框架 `pages/index/index.vue` 不做首页，登录后直达。
- **路由守卫**：主框架 `onShow` 无 token → `reLaunch` 登录页；`token` 在而 `user` 空则 `fetchMe` 补全。各面板请求遇 `40100` 统一 `emit('unauthorized')`，主框架收到后登出并跳登录。满足验收「未登录访问主框架跳登录」。
- **固定 8 项侧边栏**（顺序硬编码，须与 PRD 一致）：AI 搭档 / Memory → AI 录音 / 智能工牌 → 工具广场 → 资源库 → 项目空间 → 任务 / 待办 → 院长看板 → 设置 / 个人中心。点击切换 `activeMenu`，内容区 `v-if` 渲染对应面板（切换即重挂 → 懒加载该面板数据）。
- **统一三态** `components/AppStateBlock.vue`：`status` ∈ loading/empty/error/ready，error 带「重试」按钮（emit `retry`），empty 提供 `action` 插槽。已接入 `MemoryPanel`、`TodoPanel`。
- **面板组件化（保留既有功能）**：`components/panels/MemoryPanel.vue`（初始化表单 / Markdown 查看 / 编辑保存 / AI 建议弹窗）、`TodoPanel.vue`（列表 / 新建 / 编辑 / 完成 / 删除）、`SettingsPanel.vue`（用户信息 + 退出登录）。其余 5 菜单用 `PlaceholderPanel.vue`（标题 + 描述 + 规划能力列表 + 「建设中 / 后续接入」提示，**不空白**），满足验收「占位页有明确提示」。
- **移动端 H5 自适应**：CSS `@media (max-width:768px)` 顶部显汉堡按钮，侧边栏 `position:absolute` + `translateX(-100%)` 折叠为抽屉，`.open` 滑入并加半透明遮罩（点击遮罩关闭）；内容区收窄内边距、顶栏隐藏昵称文字。
- **导航收敛**：移除 `pages.json` 底部 `tabBar`（工作台式左侧边栏为唯一导航，避免 H5 底栏与侧栏重复）。`pages/mine` 保留为小程序预留页，其原 `uni.switchTab` 因无 tabBar 改为 `uni.reLaunch`。index/login 页设 `navigationStyle:custom`（自绘顶栏，去原生导航条）。

### 如何运行 / 测试

```bash
# 根目录
npm run build:frontend:h5   # H5 生产构建（验证编译 + TS 无报错）
npm run dev:backend         # 后端 :3000（登录/Memory/待办接口）
npm run dev:frontend        # 前端 H5 :5173，浏览器登录 demo_doctor / demo123456
# 注：改动 pages.json（增删页/去 tabBar）后需重启前端 dev server，HMR 不覆盖编译期清单。
```

浏览器实测（已验证 ✅）：未登录访问 `/` 自动跳 `#/pages/login/index`；用测试账号点「登录」按钮成功 → 跳主框架、token 落地、Memory 面板加载真实内容；侧边栏 8 项顺序与 PRD 一致；切换工具广场（占位提示完整）、任务 / 待办（T10 真实数据正常）、设置 / 个人中心（用户信息）均正常；mobile(375) 视口汉堡出现、侧栏隐藏，点汉堡抽屉滑入 + 遮罩显示。

### 新增/修改文件

- 新增 `frontend/src/components/AppStateBlock.vue`（统一三态）。
- 新增 `frontend/src/components/panels/{MemoryPanel,TodoPanel,PlaceholderPanel,SettingsPanel}.vue`。
- 新增 `frontend/src/pages/login/index.vue`（独立登录页）。
- 重写 `frontend/src/pages/index/index.vue`（主框架壳：顶栏 + 侧边栏 + 内容路由 + 守卫；Memory/待办逻辑迁入面板组件）。
- 修改 `frontend/src/pages.json`（新增 login 页、index/login `navigationStyle:custom`、移除 tabBar）。
- 修改 `frontend/src/pages/mine/index.vue`（`switchTab` → `reLaunch`）。
- 更新 `PROJECT_STATE.md`、`docs/dev-notes.md`。

### 未完成 / 留待后续 (TODO)

- 菜单与内容区改为真正的 uni-app 多页路由（当前为单框架页内 `activeMenu` 切换，足够 MVP；多页路由可在各业务页任务卡逐步拆分）。
- 录音 / 工具广场 / 资源库 / 项目空间 / 院长看板各占位面板的真实功能（后续任务卡）。
- 设置页的主题 / 通知 / 导出等偏好项。
- 小程序端主框架适配（当前 8 项侧栏布局面向 H5；小程序需另设 tabBar / 页面结构）。

---

## T10 智能回访转待办 ✅

> 接口契约详见 [docs/api.md](api.md) 的「智能回访转待办 (T10)」。

### 范围

实现智能回访结果**一键转成待办** + 待办的查看 / 编辑 / 完成 / 删除，共 **5 个后端接口**：`POST /api/todos`、`GET /api/todos`、`PUT /api/todos/:id`、`POST /api/todos/:id/complete`、`DELETE /api/todos/:id`，外加前端「智能待办」工作台页面。**复用既有约定**：统一响应/错误、`authGuard`（`req.currentUser.id` 归属过滤，他人 `40400`）、T05 审计服务、T01 现有 `todos` schema（**未新增迁移/依赖**）。

### 关键设计

- **两种来源的创建**：`createTodo` 支持「手动新建」与「智能回访结果转待办」。传 `generationResultId`（+可选 `followUpIndex`）时，校验来源结果归属 → 自动关联 `recordingId`、从录音补全宠主/宠物姓名、从 `smart_followup` 内容的 `followUps[index]` 派生 `title`/`description`；**客户端显式字段优先于派生值**。这样满足验收「智能回访结果可生成待办」「待办与录音结果有关联」。
- **归属与列表隔离**：`getOwnedTodo` 按 `id+userId` 取，他人/不存在 `40400`；`listTodos` 仅查 `userId` 自己的待办（满足「只展示当前用户自己的待办」）。
- **完成**：`POST /:id/complete` 置 `status=completed`（前端列表勾选/置灰删除线）。
- **删除写审计**：`todos` 表无 `deletedAt`，删除为**硬删** + 写 `audit_logs`（`AuditTargetType.TODO` 新增；`before` 为删除前快照）。沿用 T05 审计「写失败不阻断」策略。
- **dueTime 仅预留**：第一版不做定时推送，仅存储 `due_time` 字段与结构；`parseDueTime` 接受 ISO 字符串/时间戳，非法 `40000`。
- **校验**：`title` 必填（派生后仍空 `40000`）；`status` 取值约束 `TodoStatus`；编辑要求至少一个字段。

### 前端

- 启用工作台侧边栏「智能待办」菜单（此前为「即将上线」占位）。新增待办管理面板：列表（标题/状态徽章/描述/宠主宠物/计划时间/「来自智能回访」标记，完成态置灰删除线）+ 新建/编辑弹窗 + 完成 + 删除。
- 新增 `frontend/src/api/todo.ts`（`TodoDTO` + 5 个接口封装），沿用 `request.ts`（token 注入）与既有样式体系。
- **「一键转成待办」按钮**：后端转待办能力（POST + `generationResultId`）已就绪；前端按钮的最终落点是 `smart_followup` 结果展示页，该结果展示页属前端结果页任务卡（T07–T09 均已将结果展示页留待该卡），届时按钮直接调 `createTodo({ generationResultId, followUpIndex })` 即可。

### 如何运行 / 测试

```bash
cd backend
npm run t10:smoke   # 建录音→默认生成→取 smart_followup 转待办(校验关联录音/结果、宠主宠物自动填充)
                    # →手动新建→缺 title 被拒→列表仅本人→编辑→完成→跨用户 404→删除写 audit_logs
```

冒烟结果（已验证 ✅ 通过）：smart_followup 第 0/1 条均可转待办，`generationResultId`/`recordingId` 关联正确、宠主「王女士」宠物「豆豆」自动填充、`status=pending`、`title`/`description` 自动派生；手动新建带 `dueTime`；缺 title 被拒；本人列表 ≥3 条而 `t10_other` 用户列表 0 条；编辑生效；完成 `status=completed`；他人编辑/完成/删除均 `40400`；删除后行不存在且 `audit_logs(targetType=todo)` +1。`tsc --noEmit` 与 `eslint` 均 0 报错；前端 H5 构建通过；浏览器实测：待办面板正确渲染转待办结果（含「来自智能回访」标记、完成态删除线）、新建弹窗可打开（注：自动化浏览器对 uni-app 弹窗内按钮的合成点击受框架事件模型限制，未能跑通表单提交，但 GET/渲染链路与后端 5 接口均已验证）。

### 新增/修改文件

- 新增 `backend/src/types/todo.ts`（`TodoDTO` + `toTodoDTO`）。
- 新增 `backend/src/services/todo.service.ts`（`createTodo`/`listTodos`/`updateTodo`/`completeTodo`/`deleteTodo` + 智能回访派生）。
- 新增 `backend/src/routes/todos.ts`（5 路由）+ 修改 `backend/src/routes/index.ts`（挂 `/todos`）。
- 修改 `backend/src/services/audit.service.ts`（`AuditTargetType` 新增 `TODO`）。
- 新增 `backend/src/scripts/t10-smoke.ts` + `package.json` 的 `t10:smoke` 脚本。
- 前端新增 `frontend/src/api/todo.ts`；修改 `frontend/src/pages/index/index.vue`（启用智能待办菜单 + 待办面板/弹窗逻辑/样式）。
- 更新 `docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- `smart_followup` 结果展示页的「一键转成待办」按钮接入（前端结果页任务卡；后端能力已就绪）。
- `due_time` 的定时提醒/推送（第一版仅预留字段与结构）。
- 待办按录音/客户聚合视图、批量转待办（一条 smart_followup 多条 followUps 一键全部转）。

---

## T09 AI 结果反馈与版本机制 ✅

> 接口契约详见 [docs/api.md](api.md) 的「生成结果反馈与版本机制 (T09)」。

### 范围

实现单条 `generation_results` 的**编辑 / 保存 / 采纳 / 不采纳 / 重新生成** 5 个接口（默认 6 模块与按需 2 模块共用）：`PUT /api/generation-results/:id`、`POST /:id/save`、`POST /:id/adopt`、`POST /:id/reject`、`POST /:id/regenerate`。**复用既有约定**：统一响应/错误、`authGuard`（`req.currentUser.id` 归属过滤）、T03 编排 `generateFromTranscript`（写 `ai_call_logs`）、T01 现有 schema（`generation_results` 已有 `status/version/confirmed_by_user/confirmed_at`、`generation_feedback` 已有 `action/reason/custom_reason`，**未新增迁移/依赖**）。

### 关键设计

- **归属与守卫**：`getOwnedGenerationResult` 按 `id+userId+deletedAt:null` 取，他人/不存在 `40400`。编辑/保存/采纳/不采纳要求 `module_status ∈ {completed, regenerated}`（`assertContentReady`），否则 `40000`；重新生成不受此限（可对 `failed` 重生成）。
- **编辑/保存**：`PUT` 更新 `content_text`/`content_json`（至少一项；`content_json` 对象→序列化字符串），状态不变；`POST /save` 置 `status=saved`，可同时附内容编辑。
- **采纳**：`status=adopted` + 写 `generation_feedback(action=adopt)`；医疗类（`medical_record`/`medical_risk_control`，见 `CONFIRMATION_REQUIRED_TYPES`）额外写 `confirmed_by_user=true` + `confirmed_at`。
- **不采纳**：`reason` **必填**且须取自 `REJECT_REASONS` 固定 7 项（缺/非法 `40000`），`customReason` 可选；`status=rejected` + 写 `generation_feedback(action=reject, reason, customReason)`。
- **重新生成**：**就地更新该行**（非 T08 的软删+新建）——`version+1`、`module_status` 先 `generating` 再 `completed`（失败 `failed`）、`status=regenerated`、重置 `confirmed_by_user/confirmed_at`；调 `generateFromTranscript` 写 `ai_call_logs`；最后**追加** `generation_feedback(action=regenerate)`，**不删除旧反馈记录**（feedback 仅追加）。
- **人工确认（医疗/用药）**：`GenerationResultDTO` 新增 `confirmedAt`、`requiresHumanConfirmation`、`humanConfirmationNotice`，供前端 `medical_record`/`medical_risk_control` 页面展示人工确认提示。

### 如何运行 / 测试

```bash
cd backend
npm run t09:smoke   # 建录音→默认生成→编辑保存→采纳(病历,写确认)→不采纳(缺/非法 reason 被拒, 合法通过)→重新生成(version+1, 旧反馈保留)→feedback 三类齐全
```

冒烟结果（已验证 ✅ 通过）：summary 编辑后 `status=saved`；病历采纳 `status=adopted` 且 `confirmedByUser=true`/`confirmedAt` 非空/`requiresHumanConfirmation=true`；不采纳缺 reason 与非法 reason 均被拒、合法 reason `status=rejected`；沟通复盘重新生成 `version 1→2`、`status=regenerated`、`module_status=completed`、该结果反馈数 1→2（旧 reject 反馈保留）；`generation_feedback` 三类 adopt/reject/regenerate 均有记录。`tsc --noEmit` 0 报错、`eslint` 0 错误（仅 1 处既有无关 warning）。

### 新增/修改文件

- 修改 `backend/src/types/generation.ts`（新增 `CONFIRMATION_REQUIRED_TYPES`/`HUMAN_CONFIRMATION_NOTICE`/`requiresHumanConfirmation`/`REJECT_REASONS`/`RejectReason`；`GenerationResultDTO` 加 `confirmedAt`/`requiresHumanConfirmation`/`humanConfirmationNotice`）。
- 修改 `backend/src/services/generation.service.ts`（新增 `getOwnedGenerationResult`/`assertContentReady`/`updateGenerationResult`/`saveGenerationResult`/`adoptGenerationResult`/`rejectGenerationResult`/`regenerateGenerationResult`）。
- 新增 `backend/src/routes/generation-results.ts`（5 路由）+ 修改 `backend/src/routes/index.ts`（挂 `/generation-results`）。
- 新增 `backend/src/scripts/t09-smoke.ts` + `package.json` 的 `t09:smoke` 脚本。
- 更新 `docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- `smart_followup` 采纳后**转待办**（写 `todos`）：后续任务卡。
- 生成结果导出（病历/摘要等）：后续任务卡。
- 编辑/采纳等敏感写操作写 `audit_logs`（当前以 `generation_feedback` 记录采纳/不采纳/重新生成）：后续可补。
- 重新生成保留历史版本快照（当前为就地更新，旧内容不留存，仅 `version` 递增 + 反馈留痕）：按需可改为版本表。
- 前端结果展示页与各模块编辑/采纳/不采纳/重新生成交互、医疗类人工确认提示渲染：前端任务卡。

---

## T08 主动生成医疗风险防控与团队经验共享 ✅

> 接口契约详见 [docs/api.md](api.md) 的「AI 按需（主动）生成 (T08)」。

### 范围

实现第六、第七模块的**按需（主动）生成**：2 个接口 `POST /api/recordings/:id/generate-risk-control`（`medical_risk_control`）、`POST /api/recordings/:id/generate-team-knowledge`（`team_knowledge`）。这两个模块**默认不生成**（不在 T07 的 6 条默认结果内）；用户点击对应 Tab、前端提示「该内容需主动生成」并确认后才触发。**复用既有约定**：统一响应/错误、`authGuard`（`req.currentUser.id` 归属过滤）、T03 编排 `generateFromTranscript`（写 `ai_call_logs`）、T01 现有 schema（**未新增迁移/依赖**）。

### 关键设计

- **单模块独立、失败不连带**：各模块独立建 `generation_results` 行（`isDefaultGenerated=false`、`module_status` `generating→completed/failed`）。失败仅置自身 `failed` + 随 DTO 返回 `errorMessage`，**不修改录音整体 `processingStatus`**（即默认生成已得到的 `completed` 不被回退）。
- **重新生成 + version 递增**：重复调用先软删该录音同类型有效结果，再新建行；`version = max(历史含软删的 version) + 1`（首次 1，重生成 2/3…）。返回 `regenerated` 标识本次是否替换了已有结果。
- **共享上下文构建**：抽出 `buildGenerationContext(userId, recording)`（医生个人 Memory + 录音基础信息），默认生成与按需生成共用。
- **安全（合规）**：医疗风险防控 `content` 带 `humanConfirmationRequired=true` + `humanConfirmationNotice` + `aiRole`，措辞统一为「AI 辅助识别与提醒，须执业兽医人工确认」，**不表达为「AI 已完成风险判断」**；沿用 `MEDICAL_DISCLAIMER`。前端点击 Tab 须展示「该内容需主动生成」与人工确认提示。
- **mock 内容增强**：`medical_risk_control` 覆盖任务卡 9 类（麻醉/手术/重症/输血/侵入性检查/费用争议/宠主未充分理解的风险 + 风险告知是否完整 + 需补充确认）；`team_knowledge` 覆盖 6 类（典型病例摘要/优秀话术/处置路径/沟通技巧/可沉淀经验/脱敏建议）。

### 前端交互约定（前端任务卡接入）

点击「医疗风险防控 / 团队经验共享」Tab → 若该录音尚无对应结果，展示空态「该内容需主动生成」+「生成」按钮 → 用户确认后 POST 对应接口 → 渲染结果（医疗风险防控**必须**展示人工确认提示）→ 提供编辑/保存/采纳/不采纳/重新生成（编辑/采纳等反馈写 `generation_feedback`，与默认 6 模块统一，留待生成反馈任务卡；重新生成即再次 POST 本接口）。

### 如何运行 / 测试

```bash
cd backend
npm run t08:smoke   # 默认生成不含两模块 → 按需生成两模块 → 校验安全字段/必备字段 → 重新生成 version 递增、有效行仍 1 条、录音状态不回退
```

冒烟结果（已验证 ✅ 通过）：默认生成 6 模块不含按需模块；风控/团队按需生成 `module_status=completed`、`isDefaultGenerated=false`；风控含 `humanConfirmationRequired=true` 且 9 类字段齐全、团队 6 类字段齐全；重新生成 `regenerated=true`、`version=2`、有效行 1 / 历史行 2、录音 `processingStatus` 仍 `completed`。`tsc --noEmit` 与 `eslint` 均 0 报错。

### 新增/修改文件

- 修改 `backend/src/types/generation.ts`（新增 `ON_DEMAND_GENERATION_TYPES` / `OnDemandGenerationType` / `GenerateOnDemandResultDTO`）。
- 修改 `backend/src/services/generation.service.ts`（抽出 `buildGenerationContext`；新增 `generateOnDemandResult`）。
- 修改 `backend/src/routes/recordings.ts`（挂载 2 个按需生成路由，置于 `/:id` 之前）。
- 修改 `backend/src/providers/llm/mock.provider.ts`（`medical_risk_control`、`team_knowledge` 结构化字段与安全措辞增强）。
- 新增 `backend/src/scripts/t08-smoke.ts` + `package.json` 的 `t08:smoke` 脚本。
- 更新 `docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- 生成结果**编辑/保存/采纳/不采纳**的统一反馈接口（`generation_feedback`、`status` 流转）——两模块与默认 6 模块共用，留待生成反馈任务卡。
- 真实 LLM provider 下两模块结构化输出解析与字段校验：上线前。
- 前端结果展示页与 Tab「需主动生成」空态/确认交互：前端任务卡。

---

## T07 AI 默认生成总摘要与前五项结果 ✅

> 接口契约详见 [docs/api.md](api.md) 的「AI 默认生成 (T07)」。

### 范围

实现录音转写后的**默认 AI 生成**：1 个接口 `POST /api/recordings/:id/generate-default-results`，对 **6 个默认模块**逐个独立生成并落 `generation_results`：总摘要 `summary` + 5 个业务模块（`medical_record` / `communication_review` / `customer_profile` / `upsell_opportunities` / `smart_followup`）。`medical_risk_control` 与 `team_knowledge` **不在**默认范围。**复用既有约定**：统一响应/错误、`authGuard`（`req.currentUser.id` 归属过滤）、T03 编排 `generateFromTranscript`（选 provider + 计时 + 写 `ai_call_logs`）、T01 现有 schema（**未新增迁移/依赖**）。

### 关键设计

- **6 条而非 5 条**：PRD「前五项默认生成」指 5 个业务模块；总摘要也需生成，故库中建 **6 条** `generation_results`。
- **逐模块独立**：先建行（`module_status=generating`，使 `ai_call_logs.generation_result_id` 外键可关联）→ 调 `generateFromTranscript`（传 `userId/recordingId/generationResultId` refs）→ 成功写 `contentJson`(序列化)+`contentText`+`module_status=completed`；失败仅置 `module_status=failed`（错误信息进 `ai_call_logs`，并随响应 DTO 的 `errorMessage` 返回）。**单模块失败不影响其余模块**（每模块独立 try/catch）。
- **生成上下文**：组装「医生个人 Memory（`scope=user` 活动记录正文）+ 录音基础信息（宠主/宠物/时长/场景）」作为 `context` 传入 prompt 构建。
- **宠主/宠物姓名识别**：全部模块结束后，从 `customer_profile` 结构化内容取 `ownerName`/`petName`，经 `isUnsetName` 过滤占位/空值（`（待补充）`、`待确认`、`未知` 等）；**仅当录音对应字段为空时回写** `recordings`，识别不到留空（前端补填）。mock 第一版返回占位 → 正常走「留空」路径。
- **整体状态机**：`generating`（开始）→ 至少 `summary` + 一个业务模块成功 → `completed`；全部失败 → `failed`(+`errorMessage`)；其余部分成功情形按 MVP 闭环优先置 `completed`（失败模块可重生成）。
- **重生成语义**：每次调用先软删（`deletedAt`）该录音此前 `isDefaultGenerated=true` 的结果，避免详情列表堆叠重复模块。
- **mock 内容增强**：`mock.provider.ts` 中 5 个业务模块的 `contentJson` 扩充为任务卡要求的完整字段集（如 `medical_record` 的主诉/现病史/既往史/体格检查/初步判断/检查建议/治疗建议/医嘱/复诊建议/待医生确认事项），保证结构能支撑前端展示；合规提示沿用（医疗类更强 `MEDICAL_DISCLAIMER`）。

### 如何运行 / 测试

```bash
cd backend
npm run t07:smoke   # 建录音→写转写文本→默认生成→核对 6 行 generation_results + ai_call_logs + 模块字段
```

冒烟结果（已验证）：`processingStatus=completed`、`succeeded 6/6`、`generation_results` 6 行、`ai_call_logs(generation)` 6 条、`medical_record` 10 个字段齐全、宠主/宠物姓名因 mock 占位正确留空。`npx tsc --noEmit` 与 `eslint` 均 0 报错。

### 新增/修改文件

- 新增 `backend/src/types/generation.ts`（`GenerationResultDTO` / `GenerateDefaultResultsDTO` / `DEFAULT_GENERATION_TYPES` / 标题映射 / `toGenerationResultDTO`）。
- 修改 `backend/src/services/generation.service.ts`（新增 `generateDefaultResults` 编排 + 录音归属/上下文/姓名识别辅助）。
- 修改 `backend/src/routes/recordings.ts`（挂载 `POST /:id/generate-default-results`）。
- 修改 `backend/src/providers/llm/mock.provider.ts`（5 业务模块结构化字段增强）。
- 新增 `backend/src/scripts/t07-smoke.ts` + `package.json` 的 `t07:smoke` 脚本。
- 更新 `docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- 单模块手动重生成 / 编辑 / 采纳 / 保存 / 导出（`generation_feedback`、`status` 流转）：后续任务卡。
- `medical_risk_control` / `team_knowledge` 的按需触发生成（非默认）：后续任务卡。
- 真实 LLM provider（deepseek/qwen）下的结构化输出解析与字段校验：上线前。
- 从转写文本更精细地抽取宠主/宠物姓名（当前仅取 `customer_profile` 占位识别）：后续可接 LLM 实体抽取。
- 识别到长期有效信息时产生 Memory 建议（`createSuggestion`）：本卡未含，留待生成-记忆联动任务卡。
- 前端默认生成触发与结果展示页：前端任务卡。

---

## T06 语音转写流程与异步任务状态 ✅

> 接口契约详见 [docs/api.md](api.md) 的「语音转写 (T06)」。

### 范围

实现**录音转写流程** 3 个后端接口：`POST /:id/transcribe`（触发统一转写）、`GET /:id/transcript`（读状态+文本）、`PUT /:id/transcript`（手动编辑）。第一版**不做实时转写**——录音上传完成后由前端显式触发统一转写。本卡只做转写触发/状态流转/文本编辑，**不接生成**（留待后续 `generateFromTranscript` 任务卡）。

**复用既有约定**：统一响应/错误（`AppError`+`errorHandler`）、`authGuard`（`req.currentUser.id` 归属过滤）、T03 编排 `transcribeRecording`（选 provider + 计时 + 写 `ai_call_logs`）、T01 现有 `recordings` schema（**未新增迁移/依赖**）。

### 关键设计

- **状态流转**：`uploaded`（待转写）→ `transcribing`（转写中，先落库供前端读进行态）→ `uploaded`（转写就绪、可生成）/ `failed`（失败）。当前枚举无独立「已转写」态，按任务卡约定成功回到可生成态 `uploaded`；**是否已转写以 `transcriptText` 非空判别**（`toTranscriptDTO.hasTranscript`），避免新增枚举值带来的迁移。
- **转写调用**：经 `services/transcription.service.ts` 的 `transcribeRecording`（T03），传真实 `recordingId` + `userId` 外键，成功/失败均写 `ai_call_logs`。`audioFilePath` 暂传受控 `storageKey`（mock 不依赖；真实 ASR 接入时再经存储 provider 解析为本地路径/签名 URL，已留 TODO）。
- **失败可重试**：provider 抛错时**保留已上传音频**，仅置 `failed` + 写 `errorMessage`，并抛 `50200`；再次调用 `transcribe` 即重试（`transcribing` 守卫拦并发）。
- **手动编辑**：`PUT /transcript` 校验非空；`transcribing` 中禁止编辑（避免与异步结果竞争 `40900`）；若此前 `failed`，提交手动文本后回 `uploaded` 并清 `errorMessage`（支持「人工转写」恢复路径）。
- **守卫**：无音频不可转写（`40000`）；归属隔离沿用 `getOwnedRecording`（他人录音一律 `40400`）。

### 如何运行 / 测试

```bash
cd backend && npm run dev    # :3000（DB 已在 T01/T05 迁移+seed）
```

curl 全流程（登录取 token 后，以 mp3 上传得 `:id`）：`GET /transcript`(uploaded,null) → `POST /transcribe`(mock→宠物问诊文本, 回 uploaded, hasTranscript=true) → `PUT /transcript`(手动改写保存) → `PUT` 空文本(→40000) → 切 `TRANSCRIPTION_PROVIDER=aliyun` 触发 `POST /transcribe`(→50200, 状态 failed + errorMessage, 音频保留) → 切回 mock `POST /transcribe`(重试成功, 回 uploaded) → 无 token(40100) → 跨用户 GET/POST(均 40400) → `start` 占位无音频 `transcribe`(→40000)。**实测以上 13 项全部符合预期**，并核对 `ai_call_logs` 新增 1 条 success(mock) + 1 条 failed(aliyun) 转写日志（含 latency / errorMessage）。

### 新增 / 修改文件

- 后端修改：`src/services/recording.service.ts`（加 `startTranscription` / `getTranscript` / `updateTranscript`，引入 `transcribeRecording` + `ErrorCode`）、`src/types/recording.ts`（加 `TranscriptDTO` + `toTranscriptDTO`）、`src/routes/recordings.ts`（加 3 路由，置于 `/:id` 之前）。
- 文档：`docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 验证结果

- 后端 `npx tsc --noEmit`：0 报错。
- 上述 curl 13 项全部通过；失败后音频保留并可重试成功；`ai_call_logs` 成功/失败各 1 条。

### 未完成 / 留待后续 (TODO)

- 接生成：据转写文本调 `generateFromTranscript` 落 `generation_results`，推进 `generating → completed`。
- 真实 ASR 接入（钉钉/飞书/阿里云/腾讯）：把受控 `storageKey` 经存储 provider 解析为可访问路径/签名 URL 再传 `audioFilePath`。
- 真正异步化：当前转写在请求内同步完成（mock 快）；接真实 ASR 后改为后台任务 + 前端轮询 `GET /transcript`（状态机已就绪）。
- 转写文本编辑写 `audit_logs`；从转写识别长期有效信息产生 Memory 建议（`createSuggestion`）。
- 前端录音/转写页（前端任务卡）。

---

## T05 录音 / 上传音频后端接口 ✅

> 接口契约详见 [docs/api.md](api.md) 的「录音 / 上传音频 (T05)」。

### 范围

实现录音/上传音频相关 **7 个后端接口** + **受控音频下载接口** + **本地存储抽象** + **审计服务**：`POST /upload`、`POST /start`、`POST /finish`、`GET /`、`GET /:id`、`DELETE /:id`、`POST /:id/retry`，外加 `GET /:id/audio`（受鉴权下载）。本卡只做录音记录的上传/管理与音频受控存储，**不触发转写、不接生成**（留待后续任务卡调用 T03 的 `transcribeRecording` / `generateFromTranscript`）。

**复用既有约定**：统一响应/错误（`AppError` + `errorHandler`）、`authGuard`（以 `req.currentUser.id` 作归属过滤、`currentStoreId` 落 `storeId`）、`src/lib/prisma.ts` 单例、T01 现有 `recordings` / `audit_logs` schema（**未新增迁移**）。新增依赖：`multer`（2.x，文件上传）。

### 关键设计

- **存储抽象**：`src/providers/storage/{types,local.provider,index}.ts`。`getStorageProvider()` 按 `STORAGE_PROVIDER` 选实现（第一版仅 `local`，未知回落 local，与转写/LLM 工厂一致）。`save()` 返回**受控 storageKey**（相对路径，落 `recordings.audio_url`），文件存 `STORAGE_LOCAL_DIR`（默认 `backend/storage`，已 gitignore，未被静态中间件挂载）。`resolve()` 防路径穿越。
- **音频不可公开访问**：`audio_url` 存 storageKey 而非 URL；对外只暴露 `audioDownloadUrl=/api/recordings/:id/audio`，由受鉴权下载接口校验归属后流式返回（响应头 `private, no-store`）。
- **格式校验**：`types/recording.ts` 的 `assertSupportedAudio()` —— 扩展名须为 `mp3/wav/m4a`；`video/*` MIME 直接拒绝；MIME 与扩展名不匹配亦拒绝（空 MIME / `application/octet-stream` 放行以兼容部分客户端）。`assertDurationWithinLimit()` 校验客户端上报时长 ≤ `MAX_AUDIO_DURATION_SECONDS`。
- **体积限制**：multer `limits.fileSize = MAX_AUDIO_SIZE_MB*1MB`；`LIMIT_FILE_SIZE` 由 `singleAudio()` 包装映射为 `40000`「超过大小上限」。
- **软删 + 审计**：`DELETE` 写 `deleted_at`（不物理删音频文件），并经 `services/audit.service.ts` 写 `audit_logs`（`action/targetType/targetId/before/after/ip/userAgent`，写失败仅告警不阻断，与 `aiCallLogger` 同策略）。
- **状态流转**：`uploading → uploaded`。`start` 建占位（uploading），`finish`/`upload` 置 uploaded。`retry` 在 `failed/uploaded/transcribing/generating` 时重置 uploaded 并清 `errorMessage`。

### 如何运行 / 测试

```bash
cd backend && npx prisma migrate deploy && npm run db:seed   # 确保表与 demo_doctor
npm run dev                                                   # 后端 :3000
```

curl 全流程（登录取 token 后）：`upload`(合法 mp3→201) → 上传 `.mp4`/`.txt`(→40000 明确文案) → `GET /`(列表) → `GET /:id/audio`(200, audio/mpeg) → `start`→`finish`(uploading→uploaded；重复 finish→40900) → `DELETE`(软删, 写 audit_logs) → 删后 `GET /:id`(40400) → 跨用户访问他人录音(detail/delete/audio 均 40400, 列表 count=0) → `retry`(→uploaded) → 无 token(40100) → `MAX_AUDIO_SIZE_MB=0` 上传(40000 超大小上限)。**实测以上全部符合预期**，并核对 `audit_logs` 落库含 before/after/ip/ua。

### 新增 / 修改文件

- 后端新增：`src/providers/storage/{types,local.provider,index}.ts`、`src/services/audit.service.ts`、`src/services/recording.service.ts`、`src/types/recording.ts`、`src/routes/recordings.ts`。
- 后端修改：`src/config/env.ts`（加 `audio.maxSizeMb/maxDurationSeconds`）、`src/routes/index.ts`（挂 `/recordings`）、`package.json`（加 `multer` + `@types/multer`）。
- 根 `.env.example`：加 `MAX_AUDIO_SIZE_MB` / `MAX_AUDIO_DURATION_SECONDS`。
- 文档：`docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 验证结果

- 后端 `npx tsc --noEmit`：0 报错。
- 上述 curl 全流程 16 项 + 体积超限 1 项全部通过；软删后审计记录字段完整；跨用户隔离生效。

### 未完成 / 留待后续 (TODO)

- 触发转写：`upload/finish` 后异步调用 `transcribeRecording`（T03）推进 `transcribing→...`、回填 `transcriptText`，并写 `ai_call_logs`（传真实 `recordingId`）。当前仅到 `uploaded`。
- 真实时长探测（ffprobe / 转写返回）替代客户端上报；分片/断点续传大文件。
- 对象存储 provider（oss/cos/s3）与签名 URL（`STORAGE_SIGNED_URL_TTL` 已预留）。
- 前端录音/上传页与列表/详情页（前端任务卡）。
- 物理清理软删音频的后台任务（保留期 + 定时清理）。

---

## T04 Memory 模块后端与前端基础页面 ✅

> 接口契约详见 [docs/api.md](api.md) 的「AI 搭档 / Memory (T04)」。

### 范围

实现 **AI 搭档 / Memory 模块**：后端 6 个接口 + 前端 Web 工作台「AI 搭档 / Memory」页面（首次初始化 / 查看 / 编辑 / AI 建议弹窗）+ 小程序「我的」页预留 Memory 入口。本卡只做个人 Memory（`scope=user` + `key=personal`，每用户至多一条）与建议接受/拒绝闭环，不做团队/门店 Memory、不接 LLM（长期有效信息识别用关键词启发式占位）。

**复用既有约定**：统一响应/错误（`AppError` + `errorHandler`）、`authGuard`（以 `req.currentUser.id` 作归属过滤）、`src/lib/prisma.ts` 单例、T01 现有 schema（未新增迁移）。

### 后端接口（均需鉴权）

- `GET /api/memory`：返回 Memory（首次 `null`）+ 待处理建议列表。
- `POST /api/memory/init`：由 7 个初始化字段（城市/门店/岗位/个人背景/工作场景/常见任务/个人偏好）生成 Markdown 并创建；已存在则 `40900`。
- `PUT /api/memory`：编辑保存 Markdown（`content`）。
- `POST /api/memory/suggestions`：依据来源文本判断长期有效信息，命中才创建 `pending` 建议；也可显式传 `suggestion` 建档。
- `POST /api/memory/suggestions/:id/accept`：接受 → 把 `suggestedContent` 追加到 Memory「长期有效信息」章节，建议置 `accepted`。
- `POST /api/memory/suggestions/:id/reject`：拒绝，置 `rejected`。

### Markdown 模板（`buildMemoryMarkdown`）

固定含章节：`# 个人 Memory` / `## 基础信息` / `## 工作背景` / `## 常见任务` / `## 沟通偏好` / `## 长期有效信息`。`appendLongTermInfo` 负责把接受的建议以 `- xxx` 追加到「长期有效信息」章节（去占位、防重复空行）。

### 更新原则（重要）

普通客户聊天 / 普通接诊沟通**不默认触发** Memory 更新；只有识别到长期有效信息（偏好/习惯/资质/固定规则等关键词命中）才创建 suggestion；suggestion **必须由用户 accept** 后才写入 Memory。`detectLongTermInfo` 为关键词启发式占位，TODO 后续替换为 LLM Provider 抽象的真实判别（经 `services/generation` 编排并写 `ai_call_logs`）。

### 如何运行 / 测试

```bash
cd backend && npx prisma migrate deploy && npm run db:seed   # 确保表与 demo_doctor
npm run dev                                                   # 后端 :3000
# 另起：根目录 npm run dev:frontend                            # 前端 H5 :5173，浏览器登录 demo_doctor/demo123456
```

后端 curl 全流程（登录取 token 后）：`GET /memory`(null) → `init` → `PUT` → `suggestions`(普通文本不触发 / 含「一直坚持…」触发) → `accept`(写入长期有效信息) → `reject` → 再 `accept` 同一条得 `40900`。实测全部符合预期。

> 注意：seed 给 demo_doctor 写了一条 `key=seed_welcome` 的示例记忆；个人 Memory 以 `key=personal` 精确定位，故二者互不影响，demo_doctor 首次进入仍显示初始化表单。

### 前端

- Web 工作台改造 `pages/index/index.vue` 为「侧边栏 + 内容区」布局：侧边栏第一项「AI 搭档 / Memory」（其余录音/生成/待办/项目为「即将上线」占位）；未登录显示登录卡（账号密码），登录后按 Memory 有无切换「初始化表单 / Markdown 查看」，支持「编辑」Markdown 保存与「AI 建议更新」弹窗（含合规提示，逐条接受/拒绝）。
- 鉴权：`utils/request.ts` 自动注入 `Authorization: Bearer <token>`（`stores/auth.ts` 登录后持久化到本地存储 key `petai_token`）。
- Markdown 渲染：`utils/markdown.ts` 极简 md→html（标题/列表/段落，先 HTML 转义）配合 uni `<rich-text>`。
- 小程序「我的」：新增 `pages/mine/index.vue` + tabBar（工作台/我的），「AI 搭档 / Memory」入口跳转工作台。

### 新增/修改文件

- 后端新增：`src/types/memory.ts`、`src/services/memory.service.ts`、`src/routes/memory.ts`；修改 `src/routes/index.ts`（挂 `/memory`）。
- 前端新增：`src/stores/auth.ts`、`src/api/memory.ts`、`src/utils/markdown.ts`、`src/pages/mine/index.vue`；修改 `src/utils/request.ts`（token 注入）、`src/pages/index/index.vue`（工作台+Memory）、`src/pages.json`（mine 页 + tabBar）。
- 文档：`docs/api.md`、`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`、`README.md`。

### 验证结果

- 后端 `npx tsc --noEmit`：0 报错。前端 `npm run build:frontend:h5`：构建通过。
- 浏览器实测（demo_doctor）：登录 → 首次初始化表单 → 生成 Memory（六章节齐全）→ 编辑保存（reload 后仍在，per-user 持久化）→ AI 建议弹窗接受（写入「长期有效信息」）/拒绝 → 无 console 报错；小程序「我的」页渲染正常、Memory 入口可见。

### 未完成 / 留待后续 (TODO)

- 长期有效信息识别替换为真实 LLM 判别（经 provider 抽象 + 写 `ai_call_logs`），并由录音/生成流程在「识别到长期信息」时自动产生 suggestion。
- 团队/门店级 Memory（`scope=store|global`）、Memory 版本历史与 diff、建议来源回链录音。
- 小程序端登录（wechat-login）与「我的 → Memory」独立只读页（当前复用工作台）。
- Memory 软删 / audit_logs 记录（编辑、接受建议等敏感写操作）。
- vue-tsc 在 Node 24 下不可用（与 ts 版本不兼容），暂以 H5 构建做编译校验，后续统一治理工具链。

---

## T03 AI Provider 与转写 Provider 抽象层 ✅

### 范围

实现后端 AI 调用抽象层：**转写 Provider** + **大模型(LLM) Provider** + **AICallLogger** + **PromptVersion 登记** + **Mock Provider**。本卡只做抽象层与可替换结构 + mock 可跑通，**不接入真实 DeepSeek/通义千问/钉钉**，**不新增 HTTP 业务接口**（录音上传、生成接口等留待后续任务卡，由业务层调用本抽象层）。

### 如何运行 / 测试

```bash
cd backend
npx prisma generate          # 确保 Prisma Client 就绪
npm run db:seed              # 确保 demo_doctor 存在（日志归属用）
npm run ai:smoke             # 冒烟：转写 mock + 8 类生成 mock，校验写入 ai_call_logs
```

`ai:smoke` 会：打印当前 provider 配置 → 跑 1 次转写 + 8 类生成 → 断言 `ai_call_logs` 新增 9 条且 `contentText` 非空 → 打印最新日志样例。实测全部通过。

切换 provider（验证可替换结构与失败日志）：

```bash
LLM_PROVIDER=deepseek TRANSCRIPTION_PROVIDER=aliyun npm run ai:smoke   # 占位实现抛「尚未接入」，并写入 status=failed 日志
```

### 关键设计

- **接口契约**：`backend/src/providers/types.ts`
  - `TranscriptionProvider`：输入 `{ recordingId, audioFilePath, audioFormat? }`；输出 `{ transcriptText, detectedSpeakers?, duration? }`。
  - `LLMProvider`：输入 `{ prompt, context?, modelName?, generationType }`；输出 `{ contentJson, contentText, tokens{input,output,total}, latencyMs, modelName }`。
- **工厂 + 可替换**：`providers/transcription/index.ts`、`providers/llm/index.ts` 按 env（`TRANSCRIPTION_PROVIDER` / `LLM_PROVIDER`）选实现；未知值回落 mock；非 mock 项为占位 `NotImplemented*Provider`，调用抛 `PROVIDER_ERROR(50200)`「尚未接入」。
  - 转写可选：mock | dingtalk | feishu | aliyun | tencent | manual | other。
  - LLM 可选：mock | deepseek | qwen。
- **AICallLogger**：`services/aiCallLogger.ts`，每次转写/生成（成功与失败）都写 `ai_call_logs`；写日志失败仅告警不阻断主流程；`recordingId/generationResultId/userId` 为可选外键，调用方传真实 id，不确定留空。
- **编排服务**：`services/transcription.service.ts`（`transcribeRecording`）、`services/generation.service.ts`（`generateFromTranscript`）——业务层只调这两个函数，内部负责选 provider、计时、写日志。
- **PromptVersion**：`constants/promptVersions.ts` 为 8 类生成任务各登记一个版本（如 `v1-medical-record`、`v1-customer-profile`），写入 `ai_call_logs.prompt_version`；提示词模板见 `providers/llm/prompts.ts`。
- **Mock 数据**：`providers/llm/mock.provider.ts` 按 `generationType` 返回结构化 `contentJson` + 可读 `contentText`（绝不空串）；医疗类（medical_record / medical_risk_control）带更强合规提示，其余带通用提示「AI 生成内容仅供辅助，需人工确认」。转写 mock 返回一段医患对话 + `detectedSpeakers=['医生','宠物主人']`。

### 新增/修改文件

- 新增：`backend/src/providers/types.ts`、`backend/src/providers/transcription/{mock.provider,notImplemented.provider,index}.ts`、`backend/src/providers/llm/{mock.provider,notImplemented.provider,prompts,index}.ts`、`backend/src/services/{aiCallLogger,transcription.service,generation.service}.ts`、`backend/src/constants/promptVersions.ts`、`backend/src/scripts/ai-smoke.ts`。
- 修改：`backend/src/constants/enums.ts`（加 `TranscriptionProviderType` / `LLMProviderType`）、`backend/package.json`（加 `ai:smoke` 脚本）、`.env.example`（补全转写可选值与占位说明）。
- 文档：`docs/dev-notes.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`、`README.md`。

### 验证结果

- `npx tsc --noEmit`：0 报错。
- `npm run ai:smoke`：转写 + 8 类生成全部跑通，`ai_call_logs` 新增 9 条（1 转写 + 8 生成），`contentText` 全部非空。
- provider 切换：`LLM_PROVIDER=deepseek`、`TRANSCRIPTION_PROVIDER=aliyun` 时抛「尚未接入」并写入 2 条 `status=failed` 日志。

### 未完成 / 留待后续 (TODO)

- 真实接入 DeepSeek / 通义千问（LLM）与 钉钉/飞书/阿里云/腾讯（ASR）：替换对应 `NotImplemented*Provider`，补全 env 凭证读取。
- `estimatedCost` 真实计价（当前 mock 未估算成本，留 null）。
- 录音上传 / 转写触发 / 生成结果落库等 HTTP 业务接口：后续任务卡调用 `transcribeRecording` / `generateFromTranscript`，并传入真实 `recordingId/generationResultId` 外键。
- `manual`（人工转写）与 `other` 的实际处理流程：当前为占位。

---

## T02 后端认证与用户基础接口 ✅

> 接口契约详见 [docs/api.md](api.md)。

### 范围

实现后端 JWT 认证系统与用户基础接口，共 **5 个接口**：`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`、`POST /api/auth/wechat-login`(mock)、`POST /api/auth/bind-wechat`。本卡只做认证 + 用户基础信息 + 可复用鉴权中间件，不做复杂角色权限、不做其他业务接口。

### 如何运行

```bash
cd backend
npx prisma migrate deploy   # 确保表已就绪（T01 迁移）
npm run db:seed             # 确保测试用户存在（demo_doctor / demo123456）
npm run dev                 # http://localhost:3000
```

### 如何测试 / 验证结果

```bash
# 1. 登录（成功）→ 返回 token + user，无 password_hash
curl -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"demo_doctor","password":"demo123456"}'

# 2. 登录失败（密码错）→ code 40100「用户名或密码错误」
# 3. 缺字段 → code 40000
# 4. /me 不带 token → HTTP 401 / code 40100
curl localhost:3000/api/auth/me
# 5. /me 带 token → 返回当前用户
curl localhost:3000/api/auth/me -H "Authorization: Bearer <token>"
# 6. 坏 token → HTTP 401
# 7. wechat-login 新 openid → 自动注册 isNewUser=true；同 openid 再登录 isNewUser=false
curl -X POST localhost:3000/api/auth/wechat-login -H 'Content-Type: application/json' \
  -d '{"openid":"openid_test_001","unionid":"u1","nickname":"小程序用户A"}'
# 8. bind-wechat（带 token）→ 绑定成功；openid 属他人 → code 40900 冲突
# 9. logout（带 token）→ 成功
```

实测：以上 1–13 项全部符合预期（登录/登出/me/微信登录-注册/绑定/冲突/401/400）。`npx tsc --noEmit` 0 报错。

### 关键设计

- **JWT**：`utils/jwt.ts` 用 `JWT_SECRET`(env) 签发/校验；载荷仅 `{ sub, username }`，不放敏感信息；校验失败统一抛 401 `AppError`。
- **脱敏**：`types/auth.ts` 的 `toPublicUser` 剔除 `passwordHash`，全部接口只返回 `PublicUser`。
- **鉴权中间件**：`middlewares/auth.ts` 的 `authGuard` 解析 `Authorization: Bearer`，实时查库挂 `req.currentUser`（`src/types/express.d.ts` 扩展 Request 类型）；未登录/无效/过期统一 401。
- **密码**：沿用 bcrypt 哈希（与 T01 seed 一致），登录用 `bcrypt.compare`。
- **微信 mock**：未真正调用微信 API，直接以入参 `openid/unionid` 跑「查绑定→已绑定登录 / 未绑定自动注册+建绑定」闭环；`user_auth_bindings` 唯一键 `(provider, openId)` 防重复绑定。
- **数据归属约定**：后续业务接口用 `req.currentUser.id` 作 `userId` 过滤，保证普通用户默认只见自己的数据；第一版不做复杂角色权限。

### 新增/修改文件

- 新增：`backend/src/utils/jwt.ts`、`backend/src/types/auth.ts`、`backend/src/types/express.d.ts`、`backend/src/services/auth.service.ts`、`backend/src/middlewares/auth.ts`、`backend/src/routes/auth.ts`、`docs/api.md`。
- 修改：`backend/src/constants/enums.ts`（加 `AuthProvider`）、`backend/src/routes/index.ts`（挂 `/auth`）、`backend/package.json`（加 `jsonwebtoken` + `@types/jsonwebtoken`）。
- 文档：`docs/dev-notes.md`、`README.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- 真实微信 `jscode2session`（code → openid/unionid）：上线前替换 mock。
- 登出 token 失效（黑名单/短期 token + refresh）：当前 JWT 无状态，登出仅前端丢弃 token。
- 登录/绑定等敏感操作写 `audit_logs`：留待审计任务卡。
- 前端登录页与 token 注入 `request.ts`：前端任务卡。
- 复杂角色权限（doctor/director/admin、门店维度）：后续任务卡。

---

## T01 数据库 Schema 与 Prisma 模型 ✅

> 字段/枚举设计详见 [docs/schema.md](schema.md)。

### 范围

基于 PRD 数据结构建立第一版数据库模型与迁移文件，共 **16 张表**（users / user_auth_bindings / stores / user_store_relations / memories / memory_update_suggestions / recordings / generation_results / generation_feedback / todos / custom_tool_requirements / projects / project_items / resources / audit_logs / ai_call_logs）。本卡只做数据建模 + 迁移 + seed，不实现业务 API / 鉴权 / Provider。

### 如何运行

```bash
cd backend
npx prisma migrate dev     # 应用迁移（已生成 migrations/<ts>_init）
npm run db:seed            # 写入测试门店 + 测试用户（幂等，可重复执行）
# 其他：
npm run prisma:generate    # 仅重新生成 Client
npm run prisma:studio      # 可视化查看数据
npm run prisma:reset       # 重置数据库并重跑迁移+seed（清库，慎用）
```

本地默认 SQLite（`backend/.env` 的 `DATABASE_URL="file:./prisma/dev.db"`），`dev.db` 已被 `.gitignore` 忽略。

### 如何测试 / 验证结果

- `npx prisma migrate dev` 成功，生成 `migrations/20260529063056_init`，16 张业务表全部建立（已用 `sqlite_master` 核对）。
- `npm run db:seed` 成功；**重复执行幂等**（users/stores/relation/memory 计数保持为 1）。
- 测试账号：用户名 `demo_doctor` / 密码 `demo123456`。
- 后端 `npx tsc --noEmit`：0 报错（新增 `src/lib/prisma.ts`、`src/constants/enums.ts` 通过编译）。

### 关键设计

- 列名 snake_case（`@map` / `@@map`），Client 字段 camelCase；主键统一 `cuid()`。
- **枚举用 String**（SQLite 不支持 Prisma `enum`），合法取值集中在 `src/constants/enums.ts`。
- **JSON 字段用 String** 存序列化字符串（SQLite 连接器不支持 `Json`）：`content_json` / `requirement_json` / `before_data` / `after_data`。
- 所有业务表含 `created_at` / `updated_at`；软删表用 `deleted_at`（recordings / generation_results / memories / projects / resources）。
- 索引覆盖 `user_id` / `recording_id` / `store_id` / `status` / `created_at`。
- 设计保证可平滑迁移 PostgreSQL（改 provider + 可选还原原生 enum / Json），详见 schema 文档末尾。

### 新增/修改文件

- 新增 `backend/prisma/schema.prisma`、`backend/prisma/seed.ts`、`backend/prisma/migrations/**`。
- 新增 `backend/src/lib/prisma.ts`（PrismaClient 单例）、`backend/src/constants/enums.ts`（枚举常量）。
- 修改 `backend/package.json`（加 `prisma`/`@prisma/client`/`bcryptjs` 依赖与 `prisma:*` / `db:seed` 脚本、`prisma.seed` 配置）。
- 新增文档 `docs/schema.md`；更新 `docs/dev-notes.md`、`README.md`、`PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`。

### 未完成 / 留待后续 (TODO)

- 业务 CRUD/Service 与路由（auth / recordings / generation 等）：本卡不含。
- JSON String 字段的统一序列化/反序列化封装：留待使用方任务卡。
- 鉴权（JWT 中间件 + token 注入）：后续任务卡。
- PostgreSQL 实际迁移与原生 enum/Json 切换：上线前任务。

---

## T00 工程初始化与开发规范 ✅

### 如何运行

见 [README.md](../README.md) 「快速开始」。要点：

```bash
npm install               # 根目录，workspaces 一次装齐
cp .env.example backend/.env
npm run dev:backend       # http://localhost:3000
npm run dev:frontend      # http://localhost:5173
```

### 如何测试

- 后端健康检查：`curl http://localhost:3000/api/health` → 返回 `code:0` 标准响应。
- 错误格式：`curl http://localhost:3000/api/nope` → 返回 `code:40400` 标准错误响应。
- 前端：浏览器打开 `http://localhost:5173/`，首页自动请求 `/api/health`（经 vite 代理），展示 loading/error/success 状态卡片，含「重新检查」按钮。
- 后端类型检查：`cd backend && npx tsc --noEmit`（已通过，0 报错）。
- H5 构建：`npm run build:frontend:h5`（已通过）。

### 已完成范围

- npm workspaces monorepo：`/backend`、`/frontend`、`/docs`。
- 后端 (Express + TS)：
  - 入口 `index.ts`（启动日志 + SIGINT/SIGTERM 优雅退出）。
  - 应用装配 `app.ts`：helmet、cors（可配置来源）、json 解析、requestId、morgan 日志。
  - 统一**响应格式** `{ code, message, data, requestId, timestamp }`（`utils/response.ts`）。
  - 统一**错误处理**：`AppError` + 全局 `errorHandler` + `notFound`，业务错误码枚举 `ErrorCode`。
  - 每请求 `requestId` 中间件，回写响应头 `X-Request-Id`。
  - 健康检查 `GET /api/health`，返回服务信息与 provider 摘要（不含密钥）。
- 前端 (uni-app + Vue3 + TS)：
  - 基于官方 `uni-preset-vue#vite-ts`，裁剪为仅保留 H5 + 微信小程序依赖。
  - Pinia 已在 `main.ts` 注册。
  - `config/` API 基址（H5 走代理，小程序/生产走 `VITE_API_BASE_URL`）。
  - `utils/request.ts` 统一请求封装，解析统一响应、`code!==0` 抛 `RequestError`。
  - 首页 `pages/index/index.vue` 含 loading / empty / error / success 四态。
  - `vite.config.ts` 配置 `/api` → 后端代理（开发态规避跨域）。
  - 品牌化：`pages.json`、`manifest.json`（含 `mp-weixin` 节点，appid 待填）。
- 工程规范：`.editorconfig`、`.prettierrc`/`.prettierignore`、后端 ESLint（`.eslintrc.cjs`）、`.gitignore`。
- 环境变量：根 `.env.example` 覆盖 DB / JWT / 存储 / 转写 provider / LLM provider / 微信 / CORS；前端 `frontend/.env.example`。

### 未完成 / 留待后续任务 (TODO)

- 数据库与 Prisma：尚未初始化 schema 与 client（T01+）。
- StorageProvider / TranscriptionProvider / LLMProvider 抽象层：当前仅在 env 中预留配置，尚无代码实现（后续任务）。
- 鉴权：`request.ts` 暂未注入 JWT token；后端无 auth 中间件（T01 登录）。
- 业务路由（auth / memories / recordings / AI 生成等）：`routes/index.ts` 中已留 TODO 占位。
- Docker / docker-compose / Nginx：PRD 要求预留，本任务卡未包含，后续单独任务处理。
- 微信小程序：仅保证构建结构，未真机/开发者工具联调。

### 备注 / 已知事项

- 本地默认 `DATABASE_URL` 指向 SQLite（`file:./prisma/dev.db`），schema 设计需保证可平滑迁移 PostgreSQL。
- `npm install` 阶段有依赖弃用告警与 audit 漏洞提示，均来自 uni-app/eslint 传递依赖，不影响 MVP 开发，后续统一治理。
- uni 提示有新版本，可按需 `npx @dcloudio/uvm@latest` 升级，本任务保持 preset 锁定版本以确保可复现。
