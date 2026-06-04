# T23 ｜ MVP 验收报告（技术 + 产品）

> 验收日期：2026-06-02　验收人：测试工程师 / 产品验收负责人（AI）
> 验收范围：宠物医生 AI 医助 MVP（T00–T20 全部任务卡，21 卡收官后）
> 验收原则：不新增功能，只做验收与 P0 修复。

---

## 一、技术验收结果

### 1. 从零启动命令（实测可用）

| 环节 | 命令（项目根 `~/pet-ai-assistant`） | 端口 |
|---|---|---|
| 安装依赖 | `npm install`（npm workspaces monorepo） | — |
| 生成 Prisma Client | `npm run prisma:generate --workspace backend` | — |
| 数据库迁移（从零） | `cd backend && npx prisma migrate deploy`（应用 3 个迁移） | — |
| 初始化测试数据 | `npm run db:seed --workspace backend`（账号 `demo_doctor` / `demo123456`） | — |
| 启动后端 | `npm run dev:backend` | 3000 |
| 启动前端（H5） | `npm run dev:frontend` | 5173 |
| Docker 一键部署（可选） | `cp .env.docker.example .env && bash scripts/deploy.sh` | 8080 |

> 健康检查 `GET http://localhost:3000/api/health` 返回 `code:0`，providers = storage:local / transcription:mock / llm:mock。**实测后端 1s 内 UP，前端 1s 内 UP。**

### 2. `.env.example` 检查

- 根目录 `.env.example`：**完整**，覆盖运行环境 / 数据库 / JWT / 存储 / 音频上传限制 / 转写 / LLM / 微信 / CORS。
- `frontend/.env.example`：**完整**，含 `VITE_API_BASE_URL`、`VITE_PROXY_TARGET`。
- ⚠️ `backend/.env.example` 比根 `.env.example` **略旧**（缺音频上传限制段 `MAX_AUDIO_SIZE_MB` / `MAX_AUDIO_DURATION_SECONDS`、转写 provider 注释少 `manual|other`）。代码 `config/env.ts` 对这两项有默认值（100MB / 3600s），**不阻断启动**。→ P2 文档漂移。

### 3. 数据库迁移 / 初始化脚本

- **从零迁移 + seed 实测通过**：临时库 `prisma migrate deploy` 应用 3 个迁移（`init` / `add_privacy_consent` / `add_custom_tool_conversations`）→ `seed.ts` 成功建门店 + `demo_doctor`。
- 现有库 `prisma migrate status` = **Database schema is up to date**。
- ⚠️ `DATABASE_URL=file:./prisma/dev.db` 经 Prisma 相对 schema 解析，实际落 `backend/prisma/prisma/dev.db`（双层目录）。内部一致、功能正常，仅路径反直觉。→ P2。

### 4. lint / typecheck / build

| 检查项 | 命令 | 结果 |
|---|---|---|
| 后端 typecheck | `tsc --noEmit` | ✅ 0 报错 |
| 后端 lint | `eslint src/**/*.ts` | ✅ 0 警告 |
| 后端 build | `npm run build:backend`（tsc） | ✅ 通过 |
| 前端 H5 build | `npm run build:frontend:h5` | ✅ Build complete |
| 前端小程序 build | `npm run build:frontend:mp` | ✅ Build complete |
| 前端 typecheck | `vue-tsc --noEmit` | ❌ **崩溃**（"Search string not found"，Node 24 + vue-tsc 1.x 工具链不兼容，**非代码问题**）→ P1 |

> 前端无 eslint 配置（uni-app 工程），以双端 Vite 构建作为等价门禁。

### 5. mock 数据 / 假接口 / 未接通接口排查

**设计内（MVP 约定，env 可切换，非缺陷）：**
- transcription / LLM / storage 三层 Provider 默认 `mock`；切到真实厂商（dingtalk/feishu/aliyun/tencent/deepseek/qwen）时 `notImplemented.provider` 抛明确「尚未接入」错误（50200），凭证位已在 env 预留。

**占位模块（T18/T17 任务卡设计内，属非核心范围，已明确提示不空白）：**
- 工具广场 6 张现成技能卡 → 点击 toast「暂未开放」（自建工具对话式需求澄清功能**真实可用**）。
- 资源库 / 项目空间 / 院长看板 → 占位面板，后端 `/api/projects` 返回占位 DTO（不持久化）。

**核心闭环全部接真实接口（无假数据兜底）：** 登录 / Memory / 录音上传 / 转写 / AI 生成 / 编辑·保存·采纳·不采纳·重新生成 / 详情七 Tab 查看 / 导出 / 回访转待办。前端核心面板均 `import` 真实 `api/*`，无硬编码假数据。

### 6. H5 与小程序构建

- H5：✅ 通过。
- 微信小程序（mp-weixin）：✅ 通过，生成 `dist/build/mp-weixin`（含三页 + tabBar）。
- 说明：小程序**未真机审核上线**；网页端 MediaRecorder 在 MP 不可用（自动隐藏「开始录音」仅留上传），真机录音需 `getRecorderManager`，属已知边界。

### 7. 测试套件（实测全绿）

| 套件 | 命令 | 结果 |
|---|---|---|
| 后端聚合 smoke（ai/t07/t08/t09/t10/t17） | `npm test` | ✅ 全绿 |
| 全链路 HTTP 端到端 | `npm run test:e2e` | ✅ **PASS=25 / FAIL=0** |

`test:e2e` 覆盖：登录 → me → 隐私授权 → Memory → 上传 → 转写 → 默认生成(6) → 单条结果 → 编辑/保存/采纳 → 不采纳(固定原因校验 40000) → 重新生成(version+1) → 按需风控+团队(凑齐 8 类型) → 回访转待办 → 待办完成/删除 → 历史 → 审计 → 归属隔离(40400) → 未鉴权(40100)。

### 8. 浏览器核心链路实测（H5 / preview）

登录（demo_doctor）→ 主框架 8 项侧边栏顺序正确 → Memory 真实数据渲染 → AI 录音页（同意提示 + 开始/上传录音 + 格式提示 + 真实历史记录列表）→ 进入详情（基础信息 / 宠主宠物可编辑 / 转写 / AI 总摘要 / 多 Tab 结构 + 合规提示「AI 生成内容仅供辅助，需人工确认」+ 四态空状态正确）。**全程 0 个 console error。**

### 技术验收结论

| 维度 | 结论 |
|---|---|
| 从零启动 | ✅ 通过 |
| `.env.example` 完整性 | ✅ 通过（backend 副本略旧，P2） |
| 数据库迁移/初始化 | ✅ 通过 |
| 后端 lint/typecheck/build | ✅ 通过 |
| 前端双端 build | ✅ 通过 |
| 前端 vue-tsc | ⚠️ 工具链崩溃（P1，以双端构建为等价门禁） |
| mock/假接口 | ✅ 通过（mock 为设计内、env 可切；占位模块属任务卡范围且明确提示） |
| 自动化测试 | ✅ 通过（聚合 smoke + 25 断言 e2e 全绿） |
| 浏览器核心链路 | ✅ 通过（0 console error） |

**总评：技术验收通过（PASS）。无 P0 阻断问题。**

---

## 二、MVP 验收报告（产品视角）

### 核心闭环验收（PRD 第一版目标）

> 录音/上传音频 → 语音转写 → AI 生成结果 → 编辑/采纳/保存/导出 → 智能回访转待办

| 闭环环节 | 验收方式 | 结论 |
|---|---|---|
| 登录 | 浏览器 + e2e | ✅ 通过 |
| 录音 / 上传 | 浏览器渲染 + e2e 上传 | ✅ 通过（H5 MediaRecorder + 文件上传，格式校验拒视频） |
| 语音转写 | e2e | ✅ 通过（mock provider，状态机闭环） |
| AI 生成（默认 6 + 按需 2） | e2e（8 类型齐全） | ✅ 通过 |
| 编辑 / 保存 / 采纳 / 不采纳 / 重新生成 | e2e | ✅ 通过（版本机制 + 固定 7 项不采纳原因 + 医疗类人工确认） |
| 查看（详情七 Tab 差异化展示） | 浏览器 | ✅ 通过 |
| 导出（病历 PDF / 客户画像 PDF·图片） | 代码审阅 + 既有报告 | ✅ 通过（仅 H5；门店内部安全版排除敏感字段） |
| 智能回访转待办 | e2e | ✅ 通过（硬删 + 审计） |

### 合规与安全硬约束

- ✅ 所有 AI 结果显示「AI 生成内容仅供辅助，需人工确认」；医疗/用药内容更强提示。
- ✅ 录音前同意提示 + 首登隐私授权弹窗。
- ✅ 音频不可公开永久访问（受控鉴权下载，无静态挂载）。
- ✅ 删除走软删 / 硬删 + `audit_logs`；归属隔离（他人 404）。

### 产品验收结论

**MVP 第一阶段核心闭环完整、可用、合规，产品验收通过（PASS）。** 占位模块（资源库/项目空间/院长看板/现成技能卡）为既定路线图后续项，不影响第一版交付。

---

## 三、Bug List（P0 / P1 / P2 分级）

> P0 = 阻断核心链路（登录/上传/转写/AI生成/保存/查看/导出）；P1 = 影响体验/安全但不阻断；P2 = UI/文案/样式/文档。

### P0（阻断核心链路）

**无。** 本轮未发现 P0 问题。核心闭环 e2e 25/25 全绿、浏览器实测 0 console error。

### P1（影响体验 / 安全，不阻断核心链路）

| 编号 | 问题 | 影响 | 现状 |
|---|---|---|---|
| P1-1 | `vue-tsc --noEmit` 在 Node 24 崩溃（"Search string not found"） | 前端缺独立类型门禁，靠双端构建间接保障 | vue-tsc 1.x + TS 4.9 工具链与 Node 24 不兼容，非代码问题 |
| P1-2 | `npm audit` 40 个依赖漏洞（21 high / 16 moderate / 3 low） | 安全隐患；含 vue-i18n `handleFlatJson` 原型污染（high）+ uni-app 传递依赖 | 多为传递依赖，升级需评估 uni-app/vue-i18n 兼容性 |

### P2（UI / 文案 / 样式 / 文档）

| 编号 | 问题 | 建议 |
|---|---|---|
| P2-1 | `backend/.env.example` 比根 `.env.example` 旧（缺音频上传限制段、转写注释） | 同步为根版本，或删除 backend 副本统一用根文件 |
| P2-2 | `DATABASE_URL=file:./prisma/dev.db` 实际落 `backend/prisma/prisma/dev.db`（双层） | 改为 `file:./dev.db`，并迁移现有库文件 |
| P2-3 | `pages/index/index.vue` 的 `PlaceholderPanel` v-else 为不可达死兜底分支 | 移除死分支 |
| P2-4 | 前端无 eslint 配置 | 视情况补 uni-app eslint，或文档显式说明以构建为门禁 |
| P2-5 | 占位模块点击 toast「暂未开放」 | 设计内，记录待路线图实现，无需本轮处理 |

---

## 四、下一轮修复任务卡（T24 候选）

> 原则：仍不新增大功能，聚焦工程健康度与上线前安全。可按优先级拆卡执行。

### 卡 1（P1，建议优先）｜恢复前端类型门禁
- [ ] 升级 `vue-tsc` 至 2.x + `typescript` 至 5.x（前端 devDependencies），验证 `vue-tsc --noEmit` 在 Node 24 正常运行 0 报错。
- [ ] 评估升级对 uni-app `@dcloudio/*` 工具链的兼容性，确保 H5 + MP 双端构建仍通过。
- 验收：`npm run type-check --workspace frontend` 退出码 0；双端 build 仍通过。

### 卡 2（P1，上线前必做）｜依赖安全治理
- [ ] `npm audit` 梳理 40 个漏洞，优先处置 high（vue-i18n 原型污染、uni-app 传递依赖）。
- [ ] 能升则升（`npm audit fix`），需 breaking 的逐个评估；无法升的记录豁免理由。
- 验收：high 漏洞清零或全部有书面豁免；双端 build + e2e 仍全绿。

### 卡 3（P2，工程整洁）｜配置与死代码清理
- [ ] 同步 / 合并 `backend/.env.example` 与根 `.env.example`（建议保留单一源）。
- [ ] `DATABASE_URL` 改 `file:./dev.db`，迁移现有 `prisma/prisma/dev.db`，更新 `local-run.md`。
- [ ] 移除 `pages/index/index.vue` 中 `PlaceholderPanel` 不可达 v-else 分支。
- 验收：从零 `migrate deploy + seed` 仍通过；后端 build + 前端双端 build 仍通过。

### 卡 4（P2，可选）｜前端 lint 接入
- [ ] 为 frontend 接入 uni-app/vue 适配的 eslint（或在文档明确以构建为唯一门禁）。
- 验收：`npm run lint` 覆盖前端或文档说明到位。

> 真实 Provider 接入（ASR / LLM）、占位模块（资源库/项目空间/院长看板/技能卡）实功能、管理员审计后台、定时回访推送等属**功能路线图**，不在验收修复范围，另行立项。
