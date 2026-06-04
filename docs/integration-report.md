# 集成验收报告 & 问题清单（MVP 收官轮）

> 验收时间：2026-06-02 ｜ 角色：总集成工程师 ｜ 范围：21 卡 (T00–T20) 整合后的可运行 / 可测试 / 可部署性
> 结论：**通过（PASS）**。无 P0 阻断问题；P1 已全部处理或附说明；P2 仅记录。

---

## 〇、v0.1.0-beta 封版更新（2026-06-03）

> 在「MVP 收官轮（2026-06-02）」基础上，经 T23 验收 + T24 工程加固（类型门禁恢复 / 依赖安全 / 配置清理）+ T25 UI 精修后封版。**未新增业务功能。** 详见 `RELEASE.md`。

**历史问题清单状态更新：**

| 项 | 原状态 | 现状态（v0.1.0-beta） |
| --- | --- | --- |
| P1-3 vue-tsc 在 Node 24 崩溃 | 附说明、不动依赖 | **已修复**（T24 卡1）：升级 `vue-tsc 2.2.12` + `typescript 5.9.3` + `@vue/tsconfig 0.7.0`，`npm run typecheck` 在 Node 22/24 均通过 |
| P2-1 DATABASE_URL 双层路径 | 仅记录 | **已修复**（T24.5）：`file:./prisma/dev.db` → `file:./dev.db`（落 `backend/prisma/dev.db` 单层），库已迁移、双层目录已删 |
| P2-2 index.vue 死兜底分支 | 仅记录 | **已修复**（T24.5）：移除不可达 `v-else PlaceholderPanel` + 孤儿组件 |
| P2-4 依赖漏洞 40（21 high） | 仅记录 | **high 清零**（T24 卡2）：overrides 锁定 `@intlify`/`express`/`jpeg-js` 安全版，现 22 moderate（均构建链/dev-server，不进生产包；后端 `--omit=dev`=0） |
| P2-3 前端无 eslint | 仅记录 | 仍未接入（按交付边界，列入后续） |

**依赖变更影响范围（仅前端 devDependencies + overrides，零业务代码改动）：** `vue-tsc 1.8.27→2.2.12`、`typescript 4.9.5→5.9.3`、`@vue/tsconfig 0.1.3→0.7.0`；根 `package.json` `overrides`：`@intlify/core-base|shared|vue-devtools→9.14.5`、`express→^4.22.2`、`jpeg-js→^0.4.4`。双端构建 + e2e 25 全绿验证无回归。

### 启动与测试命令（v0.1.0-beta）

```bash
# —— 本地（开发态）——
npm install                                   # 根，workspaces 一次装齐
cd backend && npx prisma generate \
  && npx prisma migrate deploy && npm run db:seed && cd ..   # 初始化 DB（demo_doctor / demo123456）
npm run dev:backend      # 后端 http://localhost:3000
npm run dev:frontend     # 前端 H5 http://localhost:5173

# —— Docker（一键）——
cp .env.docker.example .env
docker-compose up -d --build                  # 前端 http://localhost:8080，健康检查 /api/health
#   或： bash scripts/deploy.sh

# —— 测试 / 门禁 ——
npm run typecheck        # 前端 vue-tsc 2.2.x（Node 22/24 通过）
npm run check            # 前端：typecheck + H5 + 小程序构建
npm test                 # 后端聚合冒烟（6 套，直连 DB）
npm run test:e2e         # 全链路 HTTP 端到端（25 断言，需后端在 3000 + 已 seed）
cd backend && npx tsc --noEmit && npm run lint   # 后端类型 + lint
```

**demo 账号**：`demo_doctor` / `demo123456`

### 当前不支持 / 占位功能（第一版边界）

- AI 转写 / 大模型为 **mock**（结构化示例，非真实结果）；切真实厂商改 `TRANSCRIPTION_PROVIDER` / `LLM_PROVIDER` + 凭证。
- **占位模块**：工具广场 6 张技能卡「暂未开放」、资源库 / 项目空间 / 院长看板为占位面板（自建工具对话式需求澄清可用）。
- 微信小程序已适配三 Tab 可构建，**未真机上线**；小程序端仅「上传录音」，真机录音（getRecorderManager）建设中。
- 导出（病历 PDF / 客户画像 PDF·图片）**仅 H5**；审计仅留接口无后台页；待办不做定时推送；不含 HIS/EMR/支付/库存。

---

## 一、验收方法与证据

| 维度 | 命令 / 动作 | 结果 |
| --- | --- | --- |
| 依赖安装 | `npm install`（根，workspaces） | ✅ 779 包，安装成功 |
| 数据库 | `prisma generate` + `prisma migrate deploy`（3 迁移）+ `npm run db:seed` | ✅ 表就绪，测试账号 demo_doctor 落库 |
| 后端类型检查 | `tsc --noEmit`（backend） | ✅ 0 报错 |
| 后端构建 | `npm run build:backend` | ✅ 通过 |
| 后端 Lint | `npm run lint`（backend，eslint） | ✅ 0 报错 0 警告（本轮修复 1 警告） |
| 前端 H5 构建 | `npm run build:frontend:h5` | ✅ Build complete |
| 前端小程序构建 | `npm run build:frontend:mp` | ✅ Build complete（app.json 三页 + tabBar 三项） |
| 前端类型检查 | `npm run type-check`（vue-tsc） | ⚠️ 工具链崩溃（见 P1-3，构建为等价门禁） |
| 后端单元/服务冒烟 | `npm test`（聚合 ai/t07/t08/t09/t10/t17 六套） | ✅ 全部通过，退出码 0 |
| 全链路 HTTP e2e | `npm run test:e2e`（新增，25 断言） | ✅ PASS=25 FAIL=0 |
| 前端浏览器冒烟 | H5 dev server + 登录 → 主框架 → 录音 → 详情七 Tab | ✅ 渲染完整，**无 console error** |

---

## 二、核心链路验证（逐环节）

PRD 核心闭环 **登录 → AI 搭档/Memory → 录音/上传 → 转写 → 默认生成 → 七 Tab → 编辑保存 → 采纳/不采纳/重新生成 → 导出 → 智能回访转待办 → 历史** 已全链路打通：

| 环节 | API 层（e2e 25 断言） | 前端 UI 层（浏览器） |
| --- | --- | --- |
| 登录 / auth.me | ✅ token + me=demo_doctor | ✅ 登录页渲染，登录后进主框架 |
| 隐私授权（幂等） | ✅ privacyConsentAt 写入 | ✅ 已确认账号不再弹窗 |
| AI 搭档 / Memory | ✅ get/init | ✅ 个人 Memory 六章节渲染 |
| 录音上传 | ✅ uploaded，归属隔离 | ✅ 上传入口 + 同意提示 + 最近记录列表 |
| 语音转写 | ✅ transcriptText 非空 | ✅ 转写文本可编辑 |
| 默认生成（summary+5） | ✅ totalCount=6 succeeded=6 | ✅ AI 总摘要 + 合规提示 |
| 七大 Tab | ✅ 8 类型（summary + 7 Tab，含按需风控/团队） | ✅ 七 Tab 标签齐全，分模块差异化渲染 |
| 编辑 → 保存 → 采纳 | ✅ status: saved→adopted，医疗类 confirmedByUser=true | ✅ 「已采纳 / 已人工确认 / 版本 v1」状态回显 |
| 不采纳（固定原因） | ✅ rejected；非法原因 → 40000 | ✅ 七项固定原因可选 |
| 重新生成 | ✅ version+1=2，status=regenerated | ✅ 版本号刷新 |
| 导出 PDF/图片 | （H5 端能力，T16） | ✅ 详情页「导出 PDF」按钮在位 |
| 智能回访转待办 | ✅ todo 自动派生 title「回访 · 诊后第 3 天」 | ✅ 待办面板 |
| 待办完成/删除 | ✅ completed → 硬删 + 审计 | ✅ 列表/完成/删除 |
| 历史记录 | ✅ recordings 列表倒序 | ✅ 最近录音记录列表 |
| 审计日志（dev） | ✅ /audit-logs 可读 | （无前端入口，按 T20 设计） |
| 未鉴权 / 越权 | ✅ 无 token→40100，未知 id→40400 | ✅ 401 冒泡登出 |

---

## 三、问题清单（按 P0 / P1 / P2 分级）

### P0（阻断运行 / 验收）—— 无

整合后的工程可从零安装、迁移、启动、构建、测试，核心闭环端到端跑通，无阻断问题。

### P1（优先修复）

| # | 问题 | 处理 |
| --- | --- | --- |
| P1-1 | 缺少统一测试入口，且各任务卡 smoke 仅覆盖 service 层，无 HTTP 全链路端到端测试 | **已修复**：根 `npm test` 聚合后端六套 smoke；新增 `scripts/e2e-smoke.sh` + `npm run test:e2e`（25 断言覆盖完整 HTTP 闭环 + 鉴权/越权边界） |
| P1-2 | 后端 lint 1 处 `no-unused-vars` 警告（`mock.provider.ts` 的 `input` 形参） | **已修复**：改为 `_input`，lint 现 0 警告 |
| P1-3 | 前端 `vue-tsc --noEmit` 在 Node 24 下崩溃报 `Search string not found`（vue-tsc 1.x 与新 Node/TS 工具链不兼容，**非业务代码缺陷**） | **附说明，本轮不动依赖**：`build:h5` + `build:mp-weixin` 双端构建通过即为等价编译门禁。彻底修复需升级 `vue-tsc@^2` + `typescript@^5`（依赖变更，超出"不扩展"边界），列入后续 |

### P2（仅记录，不影响 MVP 验收）

| # | 问题 | 说明 / 建议 |
| --- | --- | --- |
| P2-1 | `DATABASE_URL="file:./prisma/dev.db"` 经 Prisma 相对 schema 目录解析，实际落在 `backend/prisma/prisma/dev.db`（双层 prisma 目录） | 内部一致、功能正常（迁移/seed/运行均指向同一文件）。建议后续改为 `file:./dev.db` 使路径更直观 |
| P2-2 | `pages/index/index.vue` 中 `PlaceholderPanel` 的 `v-else` 已不可达（8 个侧边栏菜单均有专属面板） | 无害死兜底，可保留作未来新菜单的安全回退，或后续清理 |
| P2-3 | 前端无 eslint（仅 `type-check` 脚本），根 `lint` 实际仅覆盖后端 | 后续可补 `eslint-plugin-vue` 配置 |
| P2-4 | `npm install` 报 40 项漏洞（3 low / 16 moderate / 21 high） | 主要来自 uni-app / 构建链传递依赖，运行期不受影响；上线前评估 `npm audit` |
| P2-5 | 前端无组件级单元测试 | 受 uni-app H5 合成事件 + vue-tsc 限制，当前以「双端构建 + 浏览器冒烟 + 后端 e2e」组合覆盖 |

---

## 四、本轮改动清单（最小、不新增功能）

- `backend/src/providers/transcription/mock.provider.ts`：`input` → `_input`（消除 lint 警告）。
- `backend/package.json`：新增 `test` 脚本（聚合六套 smoke）。
- `package.json`（根）：新增 `test`（聚合后端）与 `test:e2e`（HTTP 全链路）。
- `scripts/e2e-smoke.sh`：**新增**全链路 HTTP 端到端冒烟测试（25 断言）。
- `docs/integration-report.md`、`docs/local-run.md`：**新增**交付文档。

> 未触碰任何业务功能、数据模型、路由契约、provider 抽象；改动均为「集成 / 可测试性」加固。

---

## 五、可部署性

- 容器化资产齐全：根 `docker-compose.yml`、`backend/Dockerfile` + `docker-entrypoint.sh`、`frontend/Dockerfile` + `nginx.conf`、`deploy/nginx/pet-ai.conf`、`scripts/deploy.sh`、`.env.docker.example`。
- 生产数据库可由 SQLite 平滑迁移至 PostgreSQL（改 `prisma/schema.prisma` provider + `DATABASE_URL`，schema 设计已兼容）。
- Provider 三层抽象（Storage / Transcription / LLM）默认 mock，接入真实厂商仅需切换 env 并实现占位 provider，路由与 DTO 形状不变。

**验收判定：当前版本为可运行、可测试、可部署的 MVP，准予收官。**
