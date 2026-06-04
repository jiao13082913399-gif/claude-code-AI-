# Release Notes — 宠物医生 AI 医助

## v0.1.0-beta（2026-06-03）

> **封版状态：MVP 验收通过（PASS）。** 一键验收 `bash scripts/acceptance.sh` 实测 **11/11 PASS、退出码 0**（复用后端 / 自起+收尾两条路径均通过）。无封版阻断问题。

首个封版交付。基于已通过集成验收的 MVP 代码（T00–T20 全部任务卡），叠加 T23 验收 + T24 工程加固 + T25 UI 精修。**本版不新增任何业务功能**，聚焦可运行 / 可测试 / 可部署 / 视觉一致。

---

### 一、功能范围

**核心闭环（端到端可用，转写/大模型为 mock provider）**
录音 / 上传音频 → 语音转写 → AI 生成结果（默认 6 + 按需 2，共 8 类）→ 编辑 / 采纳 / 不采纳 / 重新生成（版本机制）→ 查看（详情七大结果 Tab 差异化展示）→ 导出（H5 病历 PDF / 客户画像 PDF·图片）→ 智能回访一键转待办。

**模块清单**
- 账号与鉴权：JWT 登录、`/auth/*`、首登隐私授权弹窗。
- AI 搭档 / Memory：个人 Memory 初始化 / 查看 / 编辑 + AI 建议（人工确认后写入）。
- AI 录音 / 智能工牌：H5 录音 + 上传（mp3/wav/m4a，校验拒视频）+ 录音列表与状态机。
- 录音结果详情：基础信息 / 宠主宠物绑定 / 转写编辑 / 七大结果 Tab（病历·沟通复盘·客户画像·增项机会·智能回访·医疗风险防控·团队经验）+ 合规与人工确认。
- 任务 / 待办：手动新建 + 回访转待办，完成 / 删除（硬删 + 审计）。
- 工具广场：自建工具对话式需求澄清（可用）+ 现成技能卡（占位）。
- 安全合规：全 AI 结果显「仅供辅助，需人工确认」、医疗更强提示；软删 / 硬删写 `audit_logs`；音频受控鉴权下载。

**端**：Web H5 首发；微信小程序三 Tab 结构已适配、可构建产物（未真机上线）。

**技术栈**：后端 Express + TypeScript + Prisma（SQLite，默认；可迁移 PostgreSQL）；前端 uni-app + Vue3 + TS + Pinia；Provider 三层抽象（Storage / Transcription / LLM）默认 mock，env 可切真实厂商。

**UI**：统一 Theme A（Refined Blue）设计令牌体系（`frontend/src/styles/tokens.css` 单一来源；可一处调色 / 整套切换备选 B/C）。

---

### 二、已验证命令（2026-06-03，Node 22.22.3 LTS）

| # | 命令 | 结果 |
|---|---|---|
| 从零迁移+seed（临时库，验证单层路径） | `prisma migrate deploy` + `seed.ts` | ✅ 3 迁移应用 + seed 成功，库落 `backend/prisma/dev.db`（单层） |
| 现有库迁移状态 | `prisma migrate status` | ✅ Database schema is up to date |
| 前端类型检查 | `npm run typecheck` | ✅ PASS（vue-tsc 2.2.12） |
| 前端构建门禁 | `npm run check`（typecheck + H5 + 小程序） | ✅ PASS |
| 后端类型检查 | `tsc --noEmit` | ✅ 0 报错 |
| 后端 Lint | `npm run lint --workspace backend` | ✅ 0 警告 |
| 后端构建 | `npm run build:backend` | ✅ PASS |
| 后端聚合冒烟 | `npm test`（ai/t07/t08/t09/t10/t17） | ✅ PASS |
| 健康检查 | `GET /api/health` | ✅ status=ok，providers=local/mock/mock |
| 全链路 HTTP 端到端 | `npm run test:e2e` | ✅ **PASS=25 / FAIL=0** |
| 后端 production 依赖审计 | `npm audit --omit=dev` | ✅ **0 vulnerabilities** |

> 双 Node 验证：前端 `npm run check` 在 **Node 22.22.3 LTS 与 Node 24.14.0** 均通过（`.nvmrc`=22）。
>
> **一键复跑**：`bash scripts/acceptance.sh`（串起上表全部步骤 + 自起后端跑 e2e + H5 前端冒烟 + 收尾，输出 PASS/FAIL 汇总；失败非 0 退出）。实测 **14/14 PASS**（含 H5 构建 + 首页/入口资源可达）。

**启动命令**
```bash
# 本地
npm install
cd backend && npx prisma generate && npx prisma migrate deploy && npm run db:seed && cd ..
npm run dev:backend     # http://localhost:3000
npm run dev:frontend    # http://localhost:5173

# Docker（一键）
cp .env.docker.example .env && docker-compose up -d --build   # http://localhost:8080
```
**demo 账号**：`demo_doctor` / `demo123456`

---

### 三、已知问题 / 当前边界

**占位 / 未开放（界面可见）**
- AI 转写、大模型为 **mock**（结构化示例，非真实结果）；切真实厂商改 `TRANSCRIPTION_PROVIDER`/`LLM_PROVIDER` + 凭证。
- 工具广场 6 张现成技能卡点击「暂未开放」；资源库 / 项目空间 / 院长看板为占位面板。
- 微信小程序未真机审核上线；小程序端仅「上传录音」，真机录音（getRecorderManager + scope.record）建设中。
- 导出仅 H5；审计仅留接口 `/api/audit-logs` 无管理后台页；待办不做定时推送。
- 不含 HIS/EMR / 支付 / 库存。

**工程债（不影响运行 / 上线）**
- `npm audit` 22 项 moderate：均来自前端构建链 / dev-server 工具（vite/esbuild/ws/postcss/jimp/phin），**不进生产打包产物、不影响线上运行**；后端 production 树 0 漏洞。详见 `docs/t24-card2-dependency-security.md`。
- 前端未接入 ESLint（以双端构建 + typecheck 为门禁）。
- 导出文档（PDF/图片）9 处内联色值为字面值（print/canvas 不解析 CSS 变量，须字面值）；可选后续同步 Theme A 取值。
- 前端无组件级单测（受 uni-app H5 合成事件限制，以双端构建 + 浏览器冒烟 + 后端 e2e 组合覆盖）。

---

### 四、下一阶段计划（v0.2 候选，未排期）

- 接入真实转写 / 大模型 provider（deepseek/qwen + 任一 ASR），录音真机转码。
- 占位模块功能化：资源库 / 项目空间 / 院长看板、工具广场技能卡。
- 微信小程序真机录音 + 提审上线；小程序端导出方案。
- 管理员审计后台（分页/筛选/导出留痕）+ 真实角色权限体系。
- 智能回访定时推送 / 到期提醒。
- 前端 ESLint 接入 + 依赖漏洞随 uni-app 上游升级清零。
- 异常上报 / 监控；可选运行时主题切换（A/B/C）。

---

### 五、相关文档

- `docs/local-run.md` — 本地 / Docker 运行说明
- `docs/integration-report.md` — 集成验收报告（含 v0.1.0-beta 封版更新）
- `docs/t23-acceptance-report.md` / `docs/t24-card2-dependency-security.md` / `docs/t24.5-config-cleanup-report.md` / `docs/t25-ui-signoff-report.md` — 各阶段专项报告
- `docs/api.md` / `docs/schema.md` / `docs/dev-notes.md` — 接口 / 数据模型 / 开发笔记
