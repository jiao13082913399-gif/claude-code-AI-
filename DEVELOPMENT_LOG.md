# 开发日志 (DEVELOPMENT_LOG)

按时间倒序记录每个任务卡的开发过程、产出与验证。最新在最上。

---

## T20 异常处理、审计日志与安全提示统一加固

- **日期**：2026-06-01
- **状态**：✅ 已完成
- **目标**：系统级加固——① 八类失败场景（录音失败/上传失败/文件格式不支持/转写失败/AI 生成失败/导出失败/网络中断/登录过期）均有明确提示 + 重试 + 允许重新处理 + 不丢已成功结果；② 删除录音/待办、`generation_result` 删除或重要修改写 `audit_logs`（含 before/after），`GET /api/audit-logs` 仅管理员或开发环境可访问；③ 安全提示统一（AI 通用 / 医疗强提示 / 录音同意 / 隐私授权）。

### 本次完成内容

**前端 · 异常处理统一**
- 新增 `frontend/src/utils/errors.ts`：`UNAUTHORIZED_CODE=40100`、`NETWORK_ERROR_CODE=-1`、`isUnauthorized`/`isNetworkError`、`formatError(e, fallback)`——把 `request:fail` 等底层 errMsg 归一化为「登录已过期，请重新登录」「网络连接中断，请检查网络后重试」或后端 message，各面板统一引用。
- `RecordingPanel.vue`：新增持久错误条（`actionError` + 「重新尝试」/「关闭」）。**录音失败**（getUserMedia 拒绝/初始化失败）、**上传失败**（`doUpload` 重试复用内存中同一份 Blob/File，不丢音频）、**转写失败**/**AI 生成失败**（`onTranscribe`/`onGenerate` 传 retry → 持久错误条 + 重跑同一录音，后端按模块隔离不回退已成功结果）均落错误条 + 重试；**文件格式不支持**在 `chooseAndUpload` 选择即校验扩展名 toast 拒绝、不发请求；**登录过期** `isUnauthorized` → 冒泡 `unauthorized` 登出。
- `RecordingDetailPanel.vue`：`msgOf`→`formatError`、`handleErr` 用 `isUnauthorized`，移除遗留 `RequestError` 引用。
- **导出失败**：`MedicalRecordView`/`CustomerProfileView` 导出已 try/catch toast（沿用 T16）。

**后端 · 审计**
- `generation.service.ts`：`regenerateGenerationResult(userId, id, ctx?)` 重新生成（重要修改、就地覆盖旧版本）前后捕获快照，经 `writeAuditLog` 写 `audit_logs`（`action=update`、`targetType=generation_result`、before/after 含 version/status/moduleStatus/confirmedByUser/contentText/contentJson）；`generation-results.ts` regenerate 路由传 `auditContextFromReq(req)`。删除录音（T05 软删）、删除待办（T10 硬删）此前已写审计。
- `audit.service.ts`：新增 `deserialize`、`AuditLogDTO`、`ListAuditLogsFilter`、`listAuditLogs(filter)`（按 targetType/targetId/action 过滤、`limit` 1–500、倒序、反序列化 before/after）。
- 新增 `routes/audit-logs.ts`：`authGuard` + `adminOrDevGuard`（`role=admin` 或 `!env.isProd` 放行，否则 `AppError.forbidden`）；`GET /` 支持 `targetType/targetId/action/limit`，返回 `{ logs }`。第一版无管理员后台，仅留接口 + TODO，不向普通前端暴露。挂载于 `routes/index.ts` `/audit-logs`。

**前端 · 安全提示统一**
- 新增 `frontend/src/constants/notices.ts`：`AI_GENERIC_NOTICE`/`MEDICAL_STRONG_NOTICE`/`RECORDING_CONSENT_NOTICE`/`STORE_INTERNAL_EXPORT_NOTICE` + `MEDICAL_RESULT_TYPES`/`isMedicalResultType`。
- `RecordingPanel`（录音同意）、`RecordingDetailPanel`（AI 通用 + 医疗强提示 + `isMedical` 委托 `isMedicalResultType`）、`MedicalRecordView`（导出双提示）、`CustomerProfileView`（门店内部导出提示）改引用常量，消除硬编码漂移。隐私授权（首登 `PrivacyConsentModal` + 后端 `privacyConsentAt`）沿用 T12。

### 验证

- 后端 `npx tsc --noEmit`：0 报错。
- 前端 `build:frontend:h5`：构建成功（修复 `RecordingDetailPanel` 遗留 `RequestError` 引用后）。
- curl 链路实测（dev、seed `demo_doctor`）：
  - `GET /api/audit-logs`（dev + doctor）→ `code:0`，列出 todo 删除、recording 软删（均含 before/after）。
  - `POST /generation-results/:id/regenerate` → version 1→2、status=regenerated；`GET /api/audit-logs?targetType=generation_result` → 1 条 `update`（before.v=1 / after.v=2）。
  - `NODE_ENV=production` + role=doctor → `GET /api/audit-logs` 返 `HTTP 403`、`code:40300`「仅管理员可访问审计日志」。
- **验收对照**：常见失败场景都有 UI 状态 ✅；删除操作有审计日志 ✅；医疗安全提示不遗漏 ✅。

### 留待后续

- 管理员审计后台页面（当前仅接口 + TODO）+ 分页 / 时间范围 / 操作人筛选 / 导出留痕；敏感写操作（编辑/采纳/导出）审计扩面；真实管理员角色与权限体系（当前 dev 对 doctor 放行审计查询仅为排查便利）；异常上报 / 监控告警接入。

---

## T19 微信小程序三页结构适配

- **日期**：2026-06-01
- **状态**：✅ 已完成
- **目标**：基于 uni-app 在保留 Web H5 工作台不变的前提下，为微信小程序端补齐三 Tab（首页/AI/我的）页面结构与接口适配。第一版只做结构与接口适配，不要求真实审核上线；与 Web 同一用户 ID、同一套后端 API。

### 本次完成内容

- **pages.json**：`// #ifdef MP-WEIXIN` 仅小程序端注册 `pages/home/index`、`pages/ai/index` 并启用 `tabBar`（首页/AI/我的）；H5 端不含这两页与 tabBar，沿用 `pages/index/index` 侧边栏，Web 行为零变更。
- **三 Tab 页**：`pages/home/index.vue`（复用 `ToolsPanel`：技能分类卡 + 未开放 toast + 自建工具入口 + 需求文档列表）；`pages/ai/index.vue`（复用 `RecordingPanel`+`RecordingDetailPanel`：录音/上传/最近记录/结果查看/七结果 Tab，`detailRecordingId` 切详情）；`pages/mine/index.vue`（重写：个人信息 + cell 切换子视图 Memory `MemoryPanel` / 口述 AI 生成助手 `CustomToolBuilderPanel` / 院长看板占位 `DashboardPanel` / 账号设置 `SettingsPanel`）。三 Tab 各自 `onShow` 登录守卫。
- **微信授权登录**：`stores/auth.ts` 新增 `wechatLogin({openid,unionid?,nickname?,avatar?})` 对接 mock `POST /auth/wechat-login`；`pages/login/index.vue` `// #ifdef MP-WEIXIN` 加「微信授权登录」按钮（`uni.login` 取 code → 第一版以 code 当 openid，真实环境后端 `jscode2session` 换取，已注释）；微信登录同样过隐私授权弹窗。
- **平台感知跳转**：登录落地 MP `switchTab('/pages/home/index')`、H5 `reLaunch('/pages/index/index')`；`pages/index/index.vue` MP 已登录 `onShow` 切 Tab 首页。
- **录音权限说明**：`RecordingPanel.vue` 加 MP 专属提示条 + `// #ifdef MP-WEIXIN` 注释（真机录音须 `getRecorderManager`+`scope.record`，第一版仅上传）；`chooseAndUpload` MP 端用 `uni.chooseMessageFile`（走 `filePath`），H5 仍用 `uni.chooseFile`。
- **MP 兼容修复**：`RecordingDetailPanel.vue` 七结果 Tab 原动态 `<component :is>`（小程序不支持）改为按 `activeTab` 显式 `v-if/v-else-if` 组件分发，移除 `VIEW_MAP`/`viewComponent`/`viewBindings`，H5 等价。

### 验证

- `npm run build:frontend:mp`（微信小程序）：DONE Build complete ✅；生成 `app.json` `pages` 含 home/ai/mine、`tabBar.list` 三项「首页/AI/我的」。
- `npm run build:frontend:h5`：DONE Build complete ✅（Web 回归未破坏）。
- **验收对照**：① uni-app 可编译小程序端 ✅；② 三个 Tab 页面存在 ✅；③ 页面入口与 Web 模块逻辑一致 ✅（全复用 Web 面板与 `api/*`，同一用户与后端）。
- 注：`vue-tsc` 在本机 Node 24 因旧版自身不兼容报错（与本卡无关），以双端 `uni build` 通过为准。

### 留待后续

- 真实微信登录（code → 后端 jscode2session）、填 `mp-weixin.appid`；小程序真机录音；小程序端导出；真机审核上线与微信侧隐私/录音合规；tabBar 图标。

---

## T18 占位模块页面（资源库 / 项目空间 / 院长看板）

- **日期**：2026-06-01
- **状态**：✅ 已完成
- **目标**：实现资源库、项目空间、院长看板的占位页面与接口结构预留。三模块在侧边栏可进入、页面不空白、清楚标注占位状态；不展示真实业务数据。

### 本次完成内容

- **后端接口预留**（`/api/projects` 6 个，**无新增表/迁移/依赖**）：`backend/src/types/project.ts`（`ProjectDTO`/`ProjectItemDTO`/`ProjectItemType`/`PROJECT_PLACEHOLDER_NOTICE`）、`backend/src/services/project.service.ts`（`listProjects`/`createProject`/`getProject`/`updateProject`/`addProjectItem`/`listProjectItems` 全部返回占位结构）、`backend/src/routes/projects.ts`（6 路由，挂 `authGuard`），`routes/index.ts` 挂载 `/projects`。GET 列表返回空数组 + `{placeholder,notice}`，写接口返回 null + 占位提示，**不持久化**。
- **前端 api**：`frontend/src/api/project.ts`（6 函数 + DTO + `PlaceholderMeta`）；`frontend/src/api/resource.ts`（`ResourceType`/`ResourceDTO`/`FUTURE_RESOURCE_TYPES`，保留 resources 数据结构、不接后端）。
- **前端面板**：`ResourcesPanel.vue`（固定文案「资源库暂未开放，未来用于存放工具生成内容。」+ 5 类未来资源类型）、`ProjectsPanel.vue`（list/detail 两态：列表占位 + 新建项目入口 toast + 调 `GET /api/projects` 验证契约；详情占位列 6 类未来可关联内容）、`DashboardPanel.vue`（6 指标卡值「—」+「数据统计能力即将上线」）。
- **挂载**：`pages/index/index.vue` 为 `resources`/`projects`/`dashboard` 接入专属面板，移除 `placeholders` map 中三者条目（通用 `PlaceholderPanel` 仅作未知菜单兜底）。

### 验证

- 后端 `tsc --noEmit` 0 报错；前端 `npm run build:frontend:h5` 构建通过。
- 后端 6 接口 curl 实测：带 token 均 `code=0` 返回占位结构；无 token `GET /projects` `40100`。
- 浏览器实测（preview，demo_doctor，无 console error）：资源库固定提示 + 5 类型；项目空间列表占位 + 新建入口 + 详情占位（6 类关联）；院长看板 6 指标卡 +「数据统计能力即将上线」。三模块侧边栏可进入、不空白、占位标注清楚。

### 未完成 / 留待后续

- 项目空间真实持久化与关联（录音/对话/文件/工具生成物/待办/Memory）；资源库真实存储检索；院长看板真实统计聚合；小程序端适配。

---

## T17 工具广场与自建工具

- **日期**：2026-06-01
- **状态**：✅ 已完成
- **目标**：工具广场展示技能分类卡（现有技能点击提示「暂未开放」）+ 自建工具入口；自建工具页对话式收集需求 → AI 逐步追问 → 生成结构化需求文档 → 可保存查看。第一版 AI 追问允许 mock。

### 本次完成内容

- **数据库**：新增 `CustomToolConversation` 模型（`custom_tool_conversations` 表，`messages_json` 存序列化消息、`status` active/completed、`requirement_id` 关联），User 加反向关系；迁移 `20260601013329_add_custom_tool_conversations`。需求文档复用既有 `custom_tool_requirements`（`requirement_json` 存 `{markdown, sections, conversationId}`）。
- **类型/工具** `backend/src/types/custom-tool.ts`：`REQUIREMENT_SECTIONS`（9 维度 key/title/question：使用者角色/想解决的问题/使用场景/当前流程/期望输入/期望输出/触发频率/需要调用的数据或资料/验收标准）+ 开场白/就绪提示 + DTO + `parseMessages`/`toConversationDTO`（`readyToGenerate` = 已追问维度 ≥9）/`toRequirementDTO`/`buildRequirementMarkdown`（`# 工具需求文档` + 一句话描述 + 9 个 `##`，缺失填「（待补充）」）。
- **服务** `backend/src/services/custom-tool.service.ts`：`getOwnedConversation`/`getOwnedRequirement`（他人 404）、`createConversation`（写开场白）、`addConversationMessage`（追加用户消息 + mock 按顺序追问下一未问维度，首条设标题）、`generateRequirement`（收集答案映射 sections + 首条作描述、建需求文档、会话置 completed + requirementId）、`listRequirements`/`getRequirement`/`updateRequirement`（仅改 sections 时重建 Markdown）。
- **路由** `backend/src/routes/custom-tools.ts`：6 路由挂 `/custom-tools`，全部 `authGuard` + `asyncHandler`，`index.ts` 挂载。
- **前端** `frontend/src/api/custom-tool.ts`（DTO + 6 函数）；`CustomToolBuilderPanel.vue`（聊天气泡 + 开场白 + composer 发送 + `readyToGenerate` 显「生成需求文档」+ emit back/unauthorized/generated）；`ToolsPanel.vue`（plaza/builder/view 三态：6 张 `readySkills` 卡点击 toast「暂未开放」+ 自建入口 + 需求文档列表；view 显 Markdown + 编辑标题/Markdown 保存）；`pages/index/index.vue` 接入 `ToolsPanel`，移除 `tools` 占位。
- **冒烟** `backend/src/scripts/t17-smoke.ts`（`npm run t17:smoke`）。

### 验证

- 后端 `tsc` 0 报错；`npm run t17:smoke` 全绿（建会话→9 答→ready→空消息拒绝→生成校验 10 标题与 h1→会话 completed/关联→列表/详情→编辑重建 Markdown→跨用户 404）。
- 前端 H5 构建通过；浏览器实测（preview，demo_doctor）：工具广场渲染 6 技能卡 + 自建入口 + 文档列表；自建对话开场白→逐维度追问 9 轮至 `readyToGenerate`；「生成需求文档」产出含 `# 工具需求文档` + 9 个 `##` 标题，8 维答案正确归位、未答的验收标准正确显「（待补充）」；编辑标题 + 补全验收标准保存生效、占位消失；无 console error。

### 备注 / TODO

- AI 追问目前为 mock（固定 9 维顺序）：接真实 LLM 后应按回答动态追问、判断信息充分度，并写 `ai_call_logs`。
- 需求文档目前仅产出文档，尚未生成可运行「自建工具」；工具广场「暂未开放」技能待逐个接入。
- 需求文档可后续加版本/历史 + 导出（复用 T16）+ 与项目空间/资源库关联。

---

## T15 七大结果模块前端差异化展示结构

- **日期**：2026-06-01
- **状态**：✅ 已完成
- **目标**：把详情页七大模块结果从「一大段纯文本」改为按 `result_type` 差异化的结构化展示组件；保留编辑 JSON/text 兜底能力。**纯前端，无新增后端接口/迁移/依赖。**

### 本次完成内容

- **共享工具** `frontend/src/utils/result-display.ts`：`RESULT_FIELD_LABELS` 字段中文字典 + `fieldLabel()`/`asContent()`/`primToStr()`/`rowsOf()`/`buildDisplay()`（兜底通用渲染，跳过 `disclaimer`）；导出能力 `exportAsPdf()`（隐藏 iframe + `window.print()`，无依赖）、`exportAsImage()`（SVG foreignObject→canvas→PNG，无依赖）、`copyText()`（`uni.setClipboardData`）、`triggerDownload()`/`ensureH5()`。
- **8 个展示组件** `frontend/src/components/result-modules/`：
  - `MedicalRecordView`：字段块（主诉/现病史/既往史/体格检查含子项/初步判断/检查·治疗建议列表/医嘱/复诊建议）+ 待医生确认事项高亮 + 工具栏「导出 PDF」「人工确认」。
  - `CommunicationReviewView`：综合评分 + 分析字段网格 + 宠主疑虑/价格敏感列表 + 可改进话术高亮可复制。
  - `CustomerProfileView`：4 张模块卡片（基础信息/病史与禁忌/沟通与偏好/需求与回访），每卡「修改」按钮 emit `request-edit`，工具栏「导出 PDF」「导出图片」。
  - `UpsellOpportunitiesView`：每机会一卡（触发依据/推荐理由/注意事项/推荐话术 + 复制话术 + 需医生确认徽标）。
  - `SmartFollowupView`：回访计划卡（对象/时间/目的/注意/话术），复制话术 + 一键转待办（emit `add-todo`）+ 需复诊提醒徽标。
  - `MedicalRiskControlView`：7 风险点列表（已识别高亮/本次未涉及）+ 风险告知完整度（遗漏项高亮）+ 待补充确认内容高亮 + 强人工确认提示。
  - `TeamKnowledgeView`：典型病例摘要 / 优秀话术（可复制）/ 处置路径（带序号）/ 沟通技巧 / 可沉淀经验 / 脱敏建议（高亮）。
  - `GenericResultView`：兜底，用 `buildDisplay()` 渲染任意结构化 content + contentText。
- **详情页改造** `RecordingDetailPanel.vue`：总摘要改用 `GenericResultView`；七大 Tab 用 `<component :is="viewComponent" v-bind="viewBindings">` 按 `result_type` 分发，`viewBindings` 计算属性按类型只传声明的 props（规避属性透传）；编辑区改为「文本 / JSON」双模式（`editMode`/`textDraft`/`jsonDraft`，JSON 模式 `JSON.parse` 校验、非法提示），新增 `startEditJson()`（接 `request-edit`）与 `onAddTodo(index)`（接 `add-todo`，调 `createTodo`）。移除面板内原 `LABELS`/`buildDisplay`，统一走共享工具。`rm-*` 全局样式在面板 `<style>` 定义一次，子组件保持无样式。

### 验证

- 前端 `npm run build:frontend:h5` 构建通过（`vue-tsc` 为环境内 TS 版本不兼容的预存问题，与本卡代码无关；Vite 构建已转译全部 .ts/.vue）。
- 浏览器实测（preview，demo_doctor，王女士/豆豆记录）：逐一切换七大 Tab 均渲染各自结构化组件——病历字段块、沟通复盘评分+话术高亮可复制、客户画像 4 卡片+导出按钮、升单/回访卡片、风控（点「立即生成」后渲染风险列表+遗漏项+待补充高亮+强提示）、团队经验六段（话术可复制、处置路径带序号）；「编辑」打开文本/JSON 双模式，JSON 模式显示格式化 JSON，取消正常；全程无 console error。

### 备注 / TODO

- 结构化 content **字段级**编辑（当前编辑仍整体改 text/JSON）；导出 PDF/图片在真实打印/下载链路已用无依赖方案，复杂样式后续可优化；小程序端展示组件适配。

---

## T14 录音结果详情页与七大结果 Tab

- **日期**：2026-05-31
- **状态**：✅ 已完成
- **目标**：实现录音结果详情页——录音基础信息 + 宠主/宠物绑定（可编辑保存）+ 转写文本（可编辑保存）+ AI 总摘要 + 七大结果 Tab（病历自动生成/沟通复盘/客户全景画像/升单机会挖掘/智能回访/医疗风险防控/团队经验共享），每 Tab 四态 + 编辑/保存/采纳/不采纳/重新生成；医疗风险防控与团队经验共享默认不生成、提供「立即生成」；全程合规与医疗人工确认提示。前端为主，复用 T05–T09 接口，**新增 2 个轻量后端接口**。

### 本次完成内容

- **后端**：① `generation.service.getGenerationResult(userId,id)` + 路由 `GET /api/generation-results/:id`（返回单条结果**完整 content**——录音详情仅给精简列表无内容，前端按 Tab 懒加载需要本接口）；② `recording.service.updateRecordingBinding(userId,id,{petOwnerName?,petName?})` + 路由 `PUT /api/recordings/:id/binding`（空串清空、非字符串 40000、至少一项）。均沿用 `authGuard` + 归属过滤（他人 40400）、统一响应。无新增迁移/依赖。
- **前端 API**：新增 `frontend/src/api/generation.ts`（`GenerationResultDTO` + `getGenerationResult`/`updateGenerationResult`/`saveGenerationResult`/`adoptGenerationResult`/`rejectGenerationResult`/`regenerateGenerationResult`/`generateRiskControl`/`generateTeamKnowledge` + `REJECT_REASONS`/`RESULT_TYPE_TITLES`）；`api/recording.ts` 增 `RecordingDetailDTO`/`TranscriptDTO` + `getRecordingDetail`/`getTranscript`/`updateTranscript`/`updateRecordingBinding`。
- **详情页**：新增 `frontend/src/components/panels/RecordingDetailPanel.vue`。数据流：`GET /recordings/:id` → slim 映射 → 总摘要与当前 Tab 按需 `GET /generation-results/:id` 缓存（`results`/`tabStatus`/`tabError`+`loadedTabs` 去重）。七大 Tab 状态机 loading/empty/error/completed/generating；按需模块（风控/团队）缺结果 → empty「该模块需主动生成」+「立即生成」。编辑改 contentText、保存/采纳/不采纳（弹窗选固定 7 项原因+其他可补充）/重新生成均就地刷新缓存。合规提示固定展示，病历与医疗风险防控额外强提示 + 后端 `humanConfirmationNotice` + 待/已确认徽标。通用 `buildDisplay()`+`LABELS` 字典渲染任意结构化 content。
- **接线**：`RecordingPanel` 「进入详情」改为 `emit('open-detail', id)`；`pages/index/index.vue` 用 `detailRecordingId` 在录音菜单内切换列表↔详情，详情 `back`/切换其他菜单清空。

### 验证

- 后端 `npx tsc --noEmit` 0 报错；前端 `npm run build:frontend:h5` 构建通过。
- 后端接口 curl 链路实测（demo_doctor）：`GET /recordings/:id` 详情含宠主「王女士」宠物「豆豆」+ summary 与 5 业务模块六条、**无 risk/team（按需默认不生成）**；`GET /generation-results/:id`（病历）返回完整 11 字段 + `requiresHumanConfirmation=true` + 人工确认提示；`PUT /:id/binding` 改宠主/宠物成功并回滚；`POST /:id/generate-team-knowledge` 主动生成 `team_knowledge`、`moduleStatus=completed`、内容字段齐全。
- 注：uni-app 弹窗按钮合成点击在自动化 harness 受限（与 T10/T12 一致），真实用户点击不受影响；本卡以构建通过 + 后端 curl 实测为主验收。

### 备注 / TODO

- 结构化 content 字段级编辑（当前仅 contentText）；生成结果导出；smart_followup Tab 内「一键转待办」直达按钮（T10 后端就绪）；转写/生成异步化 + 详情页轮询；小程序端详情页适配。

---

## T13 AI 录音 / 智能工牌页面

- **日期**：2026-05-31
- **状态**：✅ 已完成
- **目标**：把 T11「AI 录音 / 智能工牌」占位面板替换为可用 Web 录音页——MediaRecorder 录音 + 本地上传 mp3/wav/m4a（拒视频）+ 录音前同意提示 + 最近记录列表（创建时间/宠主/宠物/状态/场景/进入详情）+ 按状态转写/生成/重试 + 手动刷新。**纯前端，复用 T05/T06/T07 接口，无新增后端接口/迁移/依赖**。

### 本次完成内容

- **API**：新增 `frontend/src/api/recording.ts`——`RecordingListItemDTO` + `listRecordings`/`transcribeRecording`/`generateDefaultResults`/`retryRecording`（走 `request.ts`）+ `uploadRecording`（基于 `uni.uploadFile`：手动注入 `Authorization`、拼 `baseUrl+apiPrefix`、解析统一响应，`code!==0` 抛 `RequestError`）。
- **面板**：新增 `frontend/src/components/panels/RecordingPanel.vue`。录音：运行时探测 `getUserMedia`+`MediaRecorder`，不支持隐藏「开始录音」+ 红色提示引导上传；录音用 `isTypeSupported` 优选 `audio/mp4` 回落 `audio/webm`，计时显示「录音中 mm:ss」，停止后 `onstop` 收集 chunks 自动上传。格式适配：浏览器录音多为 webm/mp4，统一以 `recording-<ts>.m4a` 提交（mp4→`audio/mp4`、其余→`application/octet-stream` 通过后端校验）。上传：`uni.chooseFile`（限 mp3/wav/m4a）+ 前端再校验扩展名。列表：状态中文化着色（上传中/已上传/转写中/生成中/已完成/失败），按状态出「转写 / 生成结果 / 重新尝试 / 进入详情」按钮，「刷新」手动重拉。
- **接线**：`frontend/src/pages/index/index.vue` 的 `recording` 菜单挂 `RecordingPanel`（`@unauthorized` 冒泡登出），移除原 `placeholders.recording` 占位条目。
- **范围边界**：录音详情页（转写/各模块结果展示编辑采纳）属后续前端任务卡，本卡「进入详情」为占位 toast，但转写/生成/重试快捷操作已在面板提供，满足验收「上传成功后可触发转写和生成」。

### 验证

- 前端 `npm run build:frontend:h5` 构建通过。
- 浏览器实测（preview，demo_doctor）：面板渲染齐全（标题/同意提示/开始录音/上传录音/格式提示/最近记录列表含创建时间·宠主·宠物·状态·场景·进入详情）；状态中文化与着色正确；对「已上传」记录点「转写」无报错（状态按 T06 回 `uploaded`），随后点「生成结果」→ 状态变 `已完成`（证明转写文本落库 + 默认生成跑通）；全程无 console error。录音 / chooseFile 依赖浏览器弹窗，自动化 harness 不便全自动，逻辑与上传/转写/生成链路已实测。

### 备注 / TODO

- 录音详情页（前端结果页任务卡）；真实 ASR 接入后录音容器转码（当前 .m4a+octet-stream 仅适配 mock）；转写/生成异步化 + 进度轮询；智能工牌设备绑定；上传时可选手填宠主/宠物；小程序端 `getRecorderManager` 适配。

---

## T12 Web 登录页与隐私授权

- **日期**：2026-05-31
- **状态**：✅ 已完成
- **目标**：登录页（账号/密码/登录按钮/错误提示/loading/成功进主框架，沿用 T11）+ **首次登录录音/隐私授权弹窗**（4 条必备内容，点确认才关闭并进系统）。已确认记录到后端用户字段 + 本地缓存兜底（保留后端扩展，非临时方案）。

### 本次完成内容

- **后端**：`prisma/schema.prisma` User 加 `privacyConsentAt DateTime? @map("privacy_consent_at")`，迁移 `20260531045256_add_privacy_consent`。`src/types/auth.ts` 的 `PublicUser`/`toPublicUser` 暴露 `privacyConsentAt`（登录与 `/auth/me` 均返回）。`src/services/auth.service.ts` 新增 `recordPrivacyConsent(userId)`（幂等：已确认保留首次时间）。`src/routes/auth.ts` 新增 `POST /api/auth/privacy-consent`（`authGuard`）。
- **前端**：新增 `src/components/PrivacyConsentModal.vue`（标题 + 4 条必备内容 + 确认按钮，全屏遮罩、仅确认关闭）。`src/stores/auth.ts` 的 `PublicUser` 加 `privacyConsentAt`，新增 `needsPrivacyConsent()`（`privacyConsentAt` 空且本地缓存无标记才弹）与 `recordPrivacyConsent()`（POST 后端 + 写本地键 `petai_privacy_consent_<userId>`，接口失败兜底本地标记）。`src/pages/login/index.vue` 登录成功后据 `needsPrivacyConsent()` 弹窗，确认后记录并 `reLaunch` 主框架。
- **范围边界**：本卡仅做授权告知与同意记录，麦克风权限留待录音页任务卡；隐私文案为固定单版本；主框架兜底守卫（老用户 token 在但未确认）留待后续，当前在登录流程拦截覆盖首登主路径。

### 验证

- 后端 `npx tsc --noEmit` 0 报错；前端 H5 构建通过。
- 浏览器实测（preview）：错误密码 → 「用户名或密码错误」、无 token；正确密码首登 → 弹窗 4 条齐全、token 落地；点确认 → `POST /auth/privacy-consent` 成功、跳主框架（`#/`）、本地缓存写入、后端再次登录 `privacyConsentAt` 为时间戳；清本地缓存后再登录（后端已确认）→ 不再弹窗、直接进系统。
- 实测后将 demo_doctor 的 `privacy_consent_at` 重置为 null，便于后续演示首登弹窗。

### 备注 / TODO

- 录音页真正请求麦克风权限（H5 `getUserMedia` / 小程序 `scope.record`）；隐私文案门店/地区可配置 + 版本号留痕；主框架层兜底守卫；小程序端登录与弹窗适配。

---

## T10 智能回访转待办

- **日期**：2026-05-31
- **状态**：✅ 已完成
- **目标**：实现 `smart_followup` 结果**一键转待办** + 待办 5 个接口：`POST /api/todos`、`GET /api/todos`、`PUT /api/todos/:id`、`POST /api/todos/:id/complete`、`DELETE /api/todos/:id`。待办仅展示本人；可勾选完成；第一版只预留 `dueTime` 不做定时推送；删除写 `audit_logs`；待办与录音/生成结果关联。

### 本次完成内容

- **类型**：`src/types/todo.ts` 新增 `TodoDTO` + `toTodoDTO(t)`（`dueTime`→ISO 字符串或 null）。
- **服务**：`src/services/todo.service.ts`：`getOwnedTodo`（归属 404）、`parseDueTime`（非法时间 40000）、`deriveFromFollowUp`（从 `smart_followup` 的 `followUps[]` 派生 `title`=`回访 · ${followUpStage}`、`description` 汇总回访目的/建议时间/参考话术/备注、`petName`）、`createTodo`（两模式：手动 `title` 必填，或传 `generationResultId` 校验归属+类型并按 `followUpIndex` 派生、回填宠主/宠物/`recordingId`，客户端字段可覆盖；独立传 `recordingId` 也校验归属）、`listTodos`（`userId`+可选 `status`，按 status/createdAt 排序）、`updateTodo`（编辑 title/description/宠主/宠物/dueTime/status，至少 1 字段）、`completeTodo`（`status=completed`）、`deleteTodo`（硬删 + `writeAuditLog` action=delete/targetType=todo/before 快照）。
- **审计**：`src/services/audit.service.ts` 的 `AuditTargetType` 增 `TODO: 'todo'`。
- **路由**：新增 `src/routes/todos.ts`（5 路由，`authGuard` + `asyncHandler`，POST 返 201，DELETE 传 `auditContextFromReq(req)`）；`src/routes/index.ts` 挂 `/todos`。
- **前端**：`frontend/src/api/todo.ts`（5 个接口 + DTO/Input 类型）；`frontend/src/pages/index/index.vue` 启用「智能待办」侧边栏菜单，新增待办面板（列表 + 状态徽标 + 「来自智能回访」标记 + 新建/编辑弹窗 + 完成/删除）。
- **范围边界**：第一版不做定时推送（仅 `dueTime` 字段/结构）；`smart_followup` 结果页直达「转待办」按钮待后续接（当前面板经 `generationResultId` 转入）。未新增迁移/依赖（`todos` 表 + `TodoStatus` 自 T01 已就绪）。

### 验证

- `npx tsc --noEmit` + `eslint` 0 报错；前端 H5 构建通过。
- `npm run t10:smoke` 通过：录音生成默认结果 → 取 `smart_followup` → `followUpIndex` 0/1 转待办（自动回填宠主/宠物/关联 recording）→ 手动建待办（含 dueTime）→ 缺 title 被拒 → 列表仅本人（另建 `t10_other` 用户断言 0）→ 更新 → 完成 `status=completed` → 跨用户访问 404 → 删除 + `audit_logs` 计数 +1。
- 浏览器实测：待办面板正确渲染（转待办项含自动回填 + 标记、完成项删除线、状态徽标），弹窗可开。交互式表单提交在自动化浏览器 harness 下受 uni-app H5 合成事件限制未能触发 POST（同样的 @click/v-model 模式在已验证的 Memory 模块正常），非代码缺陷；GET/渲染 + 后端层均已实测通过。

### 备注 / TODO

- 待办定时推送 / 到期提醒（`dueTime` 已预留，调度待做）；`smart_followup` 结果页侧「一键转待办」按钮直达；待办与导出/通知联动：后续任务卡。

---

## T09 AI 结果反馈与版本机制

- **日期**：2026-05-31
- **状态**：✅ 已完成
- **目标**：实现 `generation_results` 的编辑保存与反馈机制 5 个接口（默认 6 模块与按需 2 模块共用）：`PUT /api/generation-results/:id`、`POST /:id/save`、`POST /:id/adopt`、`POST /:id/reject`、`POST /:id/regenerate`。采纳/不采纳/重新生成写 `generation_feedback`；不采纳 reason 必填；重新生成 version+1 且不删旧反馈；医疗类（病历/风险）采纳写人工确认。

### 本次完成内容

- **类型/常量**：`src/types/generation.ts` 新增 `CONFIRMATION_REQUIRED_TYPES`（`medical_record`/`medical_risk_control`）、`HUMAN_CONFIRMATION_NOTICE`、`requiresHumanConfirmation()`、`REJECT_REASONS`（7 项固定不采纳原因）；`GenerationResultDTO` 增 `confirmedAt`/`requiresHumanConfirmation`/`humanConfirmationNotice`。
- **服务**：`src/services/generation.service.ts` 新增 `getOwnedGenerationResult`（归属 404）、`assertContentReady`（仅 completed/regenerated 可编辑/采纳/不采纳）、`updateGenerationResult`（编辑 content_text/json）、`saveGenerationResult`（status=saved）、`adoptGenerationResult`（status=adopted + feedback；医疗类写 confirmed_by_user/confirmed_at）、`rejectGenerationResult`（reason 必填且白名单校验 + feedback）、`regenerateGenerationResult`（就地更新：version+1、status=regenerated、调 LLM 写 ai_call_logs、重置确认标记、追加 feedback 不删旧）。
- **路由**：新增 `src/routes/generation-results.ts`（5 路由，`authGuard` + 统一响应/错误）；`src/routes/index.ts` 挂 `/generation-results`。
- **范围边界**：本卡只做编辑/保存/反馈/版本；`smart_followup` 转待办、导出、audit_logs、版本快照、前端展示页留待后续。未新增迁移/依赖。

### 验证

- `npx tsc --noEmit` 0 报错；`eslint` 0 错误（仅 1 处既有无关 warning）。
- `npm run t09:smoke` 通过：编辑保存 `status=saved`；病历采纳 `adopted`+`confirmedByUser=true`/`confirmedAt`/`requiresHumanConfirmation=true`；不采纳缺/非法 reason 均被拒、合法 reason `rejected`；沟通复盘重新生成 `version 1→2`、`status=regenerated`、`module_status=completed`、该结果反馈数 1→2（旧 reject 反馈保留）；feedback 三类 adopt/reject/regenerate 齐全。

### 备注 / TODO

- `smart_followup` 转待办（写 `todos`）、结果导出、敏感写操作写 `audit_logs`、重新生成历史版本快照、前端展示与人工确认提示渲染：后续任务卡。

---

## T08 主动生成医疗风险防控与团队经验共享

- **日期**：2026-05-31
- **状态**：✅ 已完成
- **目标**：实现第六、第七模块的**按需（主动）生成** 2 个接口 `POST /api/recordings/:id/generate-risk-control`（`medical_risk_control`）、`POST /api/recordings/:id/generate-team-knowledge`（`team_knowledge`）。这两个模块默认不生成；用户点击 Tab 提示「该内容需主动生成」并确认后触发；失败不影响其他模块；支持重新生成；医疗风险防控强制人工确认提示、仅辅助识别不下判断。

### 本次完成内容

- **类型**：`src/types/generation.ts` 新增 `ON_DEMAND_GENERATION_TYPES`（`medical_risk_control`/`team_knowledge`）、`OnDemandGenerationType`、`GenerateOnDemandResultDTO`（`recordingId/resultType/regenerated/result`）。
- **编排服务**：`src/services/generation.service.ts` 抽出共享 `buildGenerationContext(userId, recording)`（医生 Memory + 录音基础信息，默认/按需共用）；新增 `generateOnDemandResult(userId, recordingId, resultType)`：校验类型白名单 + 录音归属 + `transcriptText` 非空；按历史（含软删）计算 `version` 并对有效旧行软删（重生成语义）；建行（`isDefaultGenerated=false`、`module_status=generating`）→ `generateFromTranscript`（写 `ai_call_logs`）→ 成功 `completed`/失败 `failed`；**不修改录音整体 `processingStatus`**（不回退默认已得 `completed`）。
- **路由**：`src/routes/recordings.ts` 挂 `POST /:id/generate-risk-control`、`POST /:id/generate-team-knowledge`（置于 `/:id` 之前），沿用 `authGuard` + 统一响应/错误。
- **mock 增强 + 安全**：`src/providers/llm/mock.provider.ts` 将 `medical_risk_control` 扩为 9 类（麻醉/手术/重症/输血/侵入性检查/费用争议/宠主未充分理解的风险 + 风险告知是否完整 + 需补充确认），并加 `humanConfirmationRequired/humanConfirmationNotice/aiRole`，措辞统一为「AI 辅助识别与提醒，须执业兽医人工确认」（不表达 AI 已完成判断）；`team_knowledge` 扩为 6 类（典型病例摘要/优秀话术/处置路径/沟通技巧/可沉淀经验/脱敏建议）。
- **范围边界**：本卡只做两模块的按需生成与重新生成；编辑/保存/采纳/不采纳的统一反馈接口（`generation_feedback`）与前端展示页留待后续。未新增迁移/依赖。

### 验证

- `npx tsc --noEmit` + `eslint` 0 报错。
- `npm run t08:smoke` 通过：默认生成 6 模块不含两按需模块；风控/团队按需生成 `completed`、`isDefaultGenerated=false`；风控含 `humanConfirmationRequired=true` 且 9 类字段齐全、团队 6 类齐全；重新生成 `regenerated=true`、`version=2`、有效行 1 / 历史行 2、录音 `processingStatus` 仍 `completed`（未被回退）。

### 备注 / TODO

- 生成结果编辑/保存/采纳/不采纳统一反馈接口（`generation_feedback`、`status` 流转，两模块与默认 6 模块共用）、前端 Tab「需主动生成」空态与人工确认交互：后续任务卡。
- 真实 LLM provider 下两模块结构化输出解析/校验：上线前。

---

## T07 AI 默认生成总摘要与前五项结果

- **日期**：2026-05-30
- **状态**：✅ 已完成
- **目标**：实现录音转写后的默认 AI 生成 `POST /api/recordings/:id/generate-default-results`，对 6 个默认模块（总摘要 + 5 业务模块）逐个独立生成落 `generation_results`，允许部分成功/失败，写 `ai_call_logs`，识别宠主/宠物姓名回写录音，整体状态进入 `completed`/`failed`。

### 本次完成内容

- **编排服务**：`src/services/generation.service.ts` 新增 `generateDefaultResults(userId, recordingId)`。校验录音归属 + `transcriptText` 非空；先软删上一轮 `isDefaultGenerated` 结果（重生成语义）；置 `recording.processingStatus=generating`；组装上下文（医生 Memory + 录音基础信息）。遍历 `DEFAULT_GENERATION_TYPES`（summary/medical_record/communication_review/customer_profile/upsell_opportunities/smart_followup）：先建 `generation_results` 行（`module_status=generating`）→ 调 `generateFromTranscript`（传 `generationResultId` 外键，写 `ai_call_logs`）→ 成功写 `contentJson/contentText` + `completed`，失败置 `failed`（单模块 try/catch 互不影响）。
- **姓名识别回写**：从 `customer_profile` 结构化内容取 `ownerName/petName`，经 `isUnsetName` 过滤占位（`（待补充）` 等），仅录音对应字段为空时回写；识别不到留空（前端补填）。
- **整体状态机**：至少 `summary`+一业务模块成功→`completed`；全部失败→`failed`(+errorMessage)；其余部分成功按 MVP 闭环置 `completed`。
- **DTO**：新增 `src/types/generation.ts`（`GenerationResultDTO`/`GenerateDefaultResultsDTO`/`DEFAULT_GENERATION_TYPES`/标题映射/`toGenerationResultDTO`，含 `contentJson` 反序列化与失败 `errorMessage` 透传）。
- **路由**：`src/routes/recordings.ts` 挂 `POST /:id/generate-default-results`，沿用 `authGuard` 归属过滤与统一响应/错误。
- **mock 增强**：`src/providers/llm/mock.provider.ts` 将 5 业务模块 `contentJson` 扩充为任务卡要求字段集（如 medical_record 的主诉/现病史/既往史/体格检查/初步判断/检查建议/治疗建议/医嘱/复诊建议/待医生确认事项），合规提示沿用。
- **范围边界**：本卡只做默认生成；不含编辑/采纳/保存/导出、单模块重生成、转待办、medical_risk_control/team_knowledge 触发、Memory 建议联动（均留 TODO）。未新增迁移/依赖。

### 验证

- `npx tsc --noEmit` + `eslint` 0 报错。
- `npm run t07:smoke`（建录音→写转写文本→默认生成）通过：`processingStatus=completed`、`succeeded 6/6`、`generation_results` 落库 6 行、`ai_call_logs(generation)` 6 条、`medical_record` 10 个结构化字段齐全、宠主/宠物姓名因 mock 占位正确留空（走前端补填路径）。

### 备注 / TODO

- 生成结果编辑/采纳/保存/导出 + `status` 流转（写 `generation_feedback`）、单模块手动重生成（`version` 递增）、`smart_followup` 转待办（`todos`）、按需 medical_risk_control/team_knowledge、生成-Memory 建议联动、前端展示页：后续任务卡。
- 真实 LLM provider 下结构化输出解析/校验、从转写更精细抽取实体姓名：上线前/后续。

---

## T06 语音转写流程与异步任务状态

- **日期**：2026-05-30
- **状态**：✅ 已完成
- **目标**：实现录音转写流程的 3 个后端接口（`POST /:id/transcribe` 触发统一转写 + `GET /:id/transcript` 读状态/文本 + `PUT /:id/transcript` 手动编辑）。第一版不做实时转写；调用 `TranscriptionProvider`；状态流转清晰可读；失败保留音频可重试；转写调用写 `ai_call_logs`。

### 本次完成内容

- **转写服务**：`src/services/recording.service.ts` 新增 `startTranscription` / `getTranscript` / `updateTranscript`。复用 T03 `transcribeRecording`（选 provider + 计时 + 写 `ai_call_logs`，传真实 `recordingId`+`userId`）。状态机：`uploaded → transcribing`（先落库）`→ uploaded`（成功，回填 `transcriptText`）/ `failed`（失败，写 `errorMessage`、保留音频、抛 `50200`）。手动编辑非空校验、`transcribing` 中禁编辑、`failed` 改写后恢复 `uploaded`。
- **转写 DTO**：`src/types/recording.ts` 新增 `TranscriptDTO` + `toTranscriptDTO`（`processingStatus/transcriptText/errorMessage/hasAudio/hasTranscript`）；以 `transcriptText` 非空（`hasTranscript`）判别可生成态，避免新增枚举值/迁移。
- **路由**：`src/routes/recordings.ts` 新增 `POST/:id/transcribe`、`GET/:id/transcript`、`PUT/:id/transcript`（置于 `/:id` 之前），沿用 `authGuard` 归属过滤与统一响应/错误。
- **范围边界**：本卡只做转写触发/状态/编辑，**未接生成**（留待 `generateFromTranscript`）；未新增迁移/依赖。

### 验证

- `npx tsc --noEmit` 0 报错。
- curl 13 项全通过：转写前 `GET`(uploaded,null) → `transcribe`(mock 返回宠物问诊文本，回 uploaded、hasTranscript) → 手动 `PUT` 改写 → `PUT` 空文本(40000) → 切 `aliyun` provider `transcribe`(50200，状态 failed+errorMessage，音频保留) → 切回 mock 重试成功(回 uploaded) → 无 token(40100) → 跨用户 GET/POST(均 40400) → 无音频记录 transcribe(40000)。核对 `ai_call_logs` 新增 success(mock) + failed(aliyun) 各 1 条。

### 备注 / TODO

- 接生成：据转写文本调 `generateFromTranscript` 落 `generation_results`，推进 `generating→completed`。
- 真实 ASR 接入时把受控 `storageKey` 经存储 provider 解析为可访问路径/签名 URL 再传 `audioFilePath`；并将同步转写改为后台任务 + 前端轮询 `GET /transcript`（状态机已就绪）。
- 转写文本编辑写 `audit_logs`；从转写识别长期有效信息产生 Memory 建议。前端录音/转写页留待前端任务卡。

---

## T05 录音 / 上传音频后端接口

- **日期**：2026-05-30
- **状态**：✅ 已完成
- **目标**：实现录音/上传音频的后端 7 接口（`upload/start/finish` + `GET 列表/详情` + `DELETE 软删` + `retry`）+ 受控音频下载接口，含本地存储抽象、音频格式/体积/时长限制、软删写审计、归属隔离。

### 本次完成内容

- **存储抽象**：`src/providers/storage/`（`types` + `LocalStorageProvider` + 工厂 `getStorageProvider`）。`save` 返回受控 storageKey 存 `audio_url`，文件落私有目录（gitignore，无静态挂载），`resolve` 防路径穿越；`read/remove/exists` 幂等。
- **审计服务**：`src/services/audit.service.ts`（`writeAuditLog` + `auditContextFromReq` 取 ip/ua；before/after 序列化 JSON；写失败仅告警）。
- **录音类型**：`src/types/recording.ts`（`assertSupportedAudio` 仅 mp3/wav/m4a、拒视频；`assertDurationWithinLimit`；`audioDownloadPath`；列表/详情 DTO 与 mapper）。
- **录音服务**：`src/services/recording.service.ts`（`upload/start/finish/list/detail/softDelete/retry/getAudio`，全程 userId 归属过滤 + deletedAt 过滤，状态 `uploading→uploaded`）。
- **路由**：`src/routes/recordings.ts`（multer 内存存储 + 体积限制 + 错误映射；7 接口 + `GET /:id/audio` 受控下载；`:id/audio` 置于 `:id` 之前）。挂载到 `routes/index.ts`。
- **配置**：`env.audio.{maxSizeMb,maxDurationSeconds}` + `.env.example` 新增项；`package.json` 加 `multer`(2.x)/`@types/multer`。

### 验证

- `npx tsc --noEmit` 0 报错。
- curl 全流程 16 项 + 体积超限 1 项全通过：合法上传(201)、视频/非法格式(40000 明确文案)、列表、受控下载(audio/mpeg)、start→finish(uploading→uploaded，重复 finish 40900)、软删(写 audit_logs，字段完整 before/after/ip/ua)、删后详情 40400、跨用户访问他人录音全 40400 且列表 count=0、retry→uploaded、无 token 40100、`MAX_AUDIO_SIZE_MB=0` 超限 40000。

### 备注 / TODO

- 本卡只到 `uploaded`，**未触发转写**；后续接 T03 `transcribeRecording` 异步推进并回填 `transcriptText` + 写 `ai_call_logs`。
- multer 选 2.x（1.x 有已知漏洞告警）。时长暂由客户端上报，后续 ffprobe/转写探测校正。对象存储与签名 URL、前端页面、软删音频物理清理留待后续。

---

## T04 Memory 模块后端与前端基础页面

- **日期**：2026-05-30
- **状态**：✅ 已完成
- **目标**：实现个人 Memory 模块——后端 6 个 `/api/memory/*` 接口（查看 / 初始化 / 编辑 / 建议 / 接受 / 拒绝）+ 前端 Web 工作台「AI 搭档 / Memory」页（登录 → 初始化表单 / Markdown 查看 / 编辑保存 / AI 建议弹窗）+ 小程序「我的」预留 Memory 入口，并在 `request.ts` 注入 JWT token。

### 起点说明

上一会话遗留了一份未编译通过的 T04 草稿（假设了 `contentMd/version/status/MemoryScope.PERSONAL/MemorySuggestionSource/sourceType/beforeData/afterData` 等字段并依赖 `zod`，约 24 处 tsc 报错，路由未挂载）。本次将三处后端文件（types/memory.ts、services/memory.service.ts、routes/memory.ts）重写以**贴合 T01 实际 schema**：Memory 用 `content/scope/key/title/source/deletedAt`，建议表用 `suggestedContent/reason/recordingId/status`。**未新增迁移、未新增依赖**，保留原 Markdown 模板构建逻辑。

### 本次完成内容

**后端**
- `types/memory.ts`：`buildMemoryMarkdown`（六章节模板）、`appendLongTermInfo`（向「长期有效信息」追加 `- xxx`、去占位、折叠多余空行）、DTO（`MemoryDTO` / `MemorySuggestionDTO`）与 `toMemoryDTO` / `toSuggestionDTO`、`MemoryInitInput`（city/store/position/background/workScenarios/commonTasks/preferences）。
- `services/memory.service.ts`：`findActiveMemory`（`scope=user`+`key=personal`+`deletedAt=null`+userId 归属）、`getMemory`（memory + pendingSuggestions）、`initMemory`（已存在 409，source=`manual:init`）、`updateMemory`（source=`manual:edit`）、`detectLongTermInfo`（关键词启发式占位）、`createSuggestion`（命中长期有效信息才建 pending，返回 `{created, reason, suggestion}`）、`acceptSuggestion`（事务：追加 + 置 accepted，source=`suggestion:accept`）、`rejectSuggestion`。
- `routes/memory.ts`：`router.use(authGuard)`；6 路由统一 `req.currentUser!.id`，沿用 `reqStr/asyncHandler` 模式（未引入 zod）。
- `routes/index.ts`：挂载 `/api/memory`。

**前端**
- `utils/request.ts`：注入 `Authorization: Bearer <token>`（storage key `petai_token`）。
- `stores/auth.ts`（新）：Pinia `useAuthStore`（token/user/login/fetchMe/logout）。
- `api/memory.ts`（新）：6 接口封装与类型。
- `utils/markdown.ts`（新）：`markdownToHtml`（标题 / 列表 / 段落，含转义）。
- `pages/index/index.vue`（重写）：工作台外壳——侧边栏（Memory 激活，其余「即将上线」）+ 登录卡 + 初始化表单（7 字段）+ Markdown 查看（rich-text）+ 编辑保存 + AI 建议弹窗（含合规提示「AI 生成内容仅供辅助，需人工确认后才会写入 Memory。」+ 接受 / 拒绝）。
- `pages/mine/index.vue`（新）+ `pages.json`：小程序「我的」页与 tabBar，首格「AI 搭档 / Memory」跳工作台。

### 验证

- 后端 `npx tsc --noEmit` 通过；前端 `npm run build:frontend:h5` 通过。
- curl 全链路：login → GET（null）→ init（生成六章节）→ PUT → suggestions（普通文本不触发 / 长期有效信息触发）→ accept（追加到「长期有效信息」）→ reject → 重复 accept 返回 409。
- 浏览器：登录、初始化、六章节渲染、编辑保存刷新仍在、建议弹窗接受 / 拒绝、小程序「我的」页渲染，无 console 报错；按用户 ID 归属隔离已验证。

### 验收对照

- ✅ 首次进入可建立 Memory（初始化表单）。
- ✅ 可编辑并保存 Memory。
- ✅ Memory 数据与用户 ID 绑定（按 `userId` 过滤）。
- ✅ 建议式更新支持接受 / 拒绝。

### TODO（后续卡）

- `detectLongTermInfo` 第一版为关键词启发式，后续接入 LLM 识别。
- 真实录音 / 转写 / 生成接入后，`createSuggestion` 应携带真实 `recordingId`。

---

## T03 AI Provider 与转写 Provider 抽象层

- **日期**：2026-05-29
- **状态**：✅ 已完成
- **目标**：实现后端 AI 调用抽象层（转写 Provider + LLM Provider + AICallLogger + PromptVersion + Mock Provider），保留可替换结构，不接入真实 DeepSeek/通义/钉钉，不新增 HTTP 业务接口。

### 本次完成内容

**接口契约与类型**
- `backend/src/providers/types.ts`：`TranscriptionProvider` / `LLMProvider` 接口与输入输出类型。
- `backend/src/constants/enums.ts`：新增 `TranscriptionProviderType`（mock|dingtalk|feishu|aliyun|tencent|manual|other）与 `LLMProviderType`（mock|deepseek|qwen）。

**转写 Provider**
- `providers/transcription/mock.provider.ts`：返回医患对话转写 + `detectedSpeakers` + `duration`，非空。
- `providers/transcription/notImplemented.provider.ts`：占位实现，调用抛 `PROVIDER_ERROR(50200)`。
- `providers/transcription/index.ts`：`getTranscriptionProvider()` 按 env 选实现，未知回落 mock。

**大模型 Provider**
- `providers/llm/prompts.ts`：按 `generationType` 构建提示词模板。
- `providers/llm/mock.provider.ts`：按 8 类 `generationType` 返回结构化 `contentJson` + 非空 `contentText`，含合规提示（医疗类更强），并估算 tokens/latency。
- `providers/llm/notImplemented.provider.ts`：deepseek/qwen 占位，调用抛 `PROVIDER_ERROR(50200)`。
- `providers/llm/index.ts`：`getLLMProvider()` 按 env 选实现，未知回落 mock。

**日志与编排**
- `services/aiCallLogger.ts`：`logAiCall`，成功/失败均写 `ai_call_logs`，写日志失败仅告警不阻断。
- `services/transcription.service.ts`：`transcribeRecording`（选 provider → 转写 → 计时 → 写日志）。
- `services/generation.service.ts`：`generateFromTranscript`（构建 prompt → 取 prompt 版本 → 生成 → 写日志，返回含 `promptVersion`）。

**Prompt 版本**
- `constants/promptVersions.ts`：8 类生成各登记一个 `prompt_version`（如 `v1-medical-record`、`v1-customer-profile`），写入日志。

**冒烟脚本与配置**
- `scripts/ai-smoke.ts` + `package.json` 脚本 `ai:smoke`：转写 + 8 类生成 mock，断言写入 `ai_call_logs` 且非空。
- `.env.example`：补全转写可选值与「非 mock 为占位」说明。

### 安全 / 合规要求落实

- 所有生成 mock 文本含「AI 生成内容仅供辅助，需人工确认」；医疗/用药类（medical_record、medical_risk_control）使用更强提示，须执业兽医确认。
- provider 凭证不入库不入日志；切换仅经环境变量。

### 验证结果

- `npx tsc --noEmit`：0 报错。
- `npm run ai:smoke`：1 转写 + 8 生成全部跑通，`ai_call_logs` 新增 9 条，`contentText` 全部非空。
- 切换 `LLM_PROVIDER=deepseek` / `TRANSCRIPTION_PROVIDER=aliyun`：抛「尚未接入」并写入 2 条 `status=failed` 日志，证明可替换结构与失败日志均生效。

### 未完成 / 留待后续 (TODO)

- 真实接入 DeepSeek/通义千问与 钉钉/飞书/阿里云/腾讯 ASR（替换占位 provider + 读 env 凭证）。
- `estimatedCost` 真实计价（当前留 null）。
- 录音上传 / 转写触发 / 生成落库等 HTTP 接口（后续任务卡调用本编排服务并传真实外键）。
- `manual` / `other` 转写的实际处理流程。

---

## T02 后端认证与用户基础接口

- **日期**：2026-05-29
- **状态**：✅ 已完成
- **目标**：实现后端 JWT 认证系统与用户基础接口（5 个接口），提供可复用鉴权中间件，不做复杂角色权限与其他业务接口。

### 本次完成内容

**依赖**
- `backend/package.json` 新增 `jsonwebtoken` 与 `@types/jsonwebtoken`。

**认证能力**
- `backend/src/utils/jwt.ts`：基于 `JWT_SECRET`(env) 的签发/校验；载荷仅 `{ sub, username }`；校验失败统一抛 401 `AppError`。
- `backend/src/types/auth.ts`：`PublicUser` 脱敏结构 + `toPublicUser`（剔除 `passwordHash`）+ `AuthResult`。
- `backend/src/types/express.d.ts`：扩展 Express `Request.currentUser`。
- `backend/src/services/auth.service.ts`：`loginWithPassword` / `getUserById` / `wechatLoginMock` / `bindWechat`。
- `backend/src/middlewares/auth.ts`：`authGuard`，解析 `Authorization: Bearer`，实时查库挂 `req.currentUser`，未登录/无效/过期统一 401。
- `backend/src/constants/enums.ts`：新增 `AuthProvider`（password|wechat|dingtalk|feishu）。
- `backend/src/routes/auth.ts`：5 个接口路由 + 入参校验 + async 异常透传。
- `backend/src/routes/index.ts`：挂载 `/auth`。

**接口范围**
- `POST /api/auth/login`（Web 账号密码登录，返回 token + 脱敏用户，写 `lastLoginAt`）。
- `POST /api/auth/logout`（需鉴权；JWT 无状态，登出由前端丢弃 token）。
- `GET /api/auth/me`（需鉴权，返回当前用户）。
- `POST /api/auth/wechat-login`（mock：openid 已绑定则登录，未绑定自动注册并建绑定）。
- `POST /api/auth/bind-wechat`（需鉴权，绑定 openid 到当前用户，重复绑定他人报 409）。

**文档**
- 新增 `docs/api.md`（认证接口契约）；更新 `docs/dev-notes.md`、`README.md`、`PROJECT_STATE.md`、本文件。

### 安全要求落实

- 密码 bcrypt 哈希保存（沿用 T01）；登录 `bcrypt.compare`。
- JWT 密钥来自环境变量 `JWT_SECRET`。
- 登录失败返回明确错误（`40100` 用户名或密码错误 / `40000` 缺参 / `40300` 停用）。
- 登录过期/无效统一 401（`code 40100`）。
- 任何接口都不返回 `password_hash`（统一走 `toPublicUser`）。

### 验证结果

- `npx tsc --noEmit`：0 报错。
- 实跑后端，curl 覆盖 13 个场景全部符合预期：
  - 登录成功（返回 token + user，响应中 `password_hash` 计数为 0）。
  - 登录错密码 → 40100；缺字段 → 40000。
  - `/me` 无 token → HTTP 401；带 token → 返回当前用户；坏 token → HTTP 401。
  - 微信登录新 openid → `isNewUser=true` 自动注册；同 openid 再登录 → `isNewUser=false`；缺 openid → 40000。
  - 绑定微信成功；绑定他人 openid → 40900；无 token 绑定 → 401。
  - 登出成功。

### 未完成 / 留待后续 (TODO)

- 真实微信 `jscode2session`（code → openid/unionid）替换 mock。
- 登出 token 失效（黑名单 / refresh token）。
- 敏感操作写 `audit_logs`。
- 前端登录页与 `request.ts` token 注入。
- 复杂角色权限（doctor/director/admin、门店维度）。

### 下一步

进入 **T03**（以用户提供的任务卡为准）。

---

## T01 数据库 Schema 与 Prisma 模型

- **日期**：2026-05-29
- **状态**：✅ 已完成
- **目标**：基于 PRD 数据结构建立第一版数据库模型、迁移文件与 seed，不实现业务 API。

### 本次完成内容

**Prisma 接入**
- `backend/package.json` 新增依赖：`prisma` / `@prisma/client` / `bcryptjs`（+ `@types/bcryptjs`）；新增脚本 `prisma:generate` / `prisma:migrate` / `prisma:reset` / `prisma:studio` / `db:seed`，并配置 `prisma.seed`。
- `backend/src/lib/prisma.ts`：PrismaClient 单例（开发态避免 watch 热重载连接泄漏）。

**数据模型 (16 张表)**
- `backend/prisma/schema.prisma`：users、user_auth_bindings、stores、user_store_relations、memories、memory_update_suggestions、recordings、generation_results、generation_feedback、todos、custom_tool_requirements、projects、project_items、resources、audit_logs、ai_call_logs。
- 列名 snake_case（`@map`/`@@map`），Client 字段 camelCase；主键 `cuid()`。
- 枚举用 String（SQLite 限制），取值集中在 `backend/src/constants/enums.ts`。
- JSON 字段（content_json / requirement_json / before_data / after_data）用 String 存序列化字符串（SQLite 不支持 Json）。
- 业务表统一 `created_at`/`updated_at`；软删表（recordings/generation_results/memories/projects/resources）用 `deleted_at`。
- 索引覆盖 user_id / recording_id / store_id / status / created_at。

**枚举常量**
- `backend/src/constants/enums.ts`：覆盖任务卡要求的全部枚举（processing_status / result_type / module_status / generation status / feedback action / todo status / memory suggestion status / custom tool status）+ 共享取值（role / common status / memory scope / ai call type+status）。

**Seed**
- `backend/prisma/seed.ts`：幂等创建测试门店（`DEMO-STORE-001`）+ 测试用户（`demo_doctor` / `demo123456`，bcrypt 哈希）+ 用户-门店默认关系 + 1 条示例记忆。

**文档**
- 新增 `docs/schema.md`（字段/枚举/关系/迁移说明）；更新 `docs/dev-notes.md`、`README.md`、`PROJECT_STATE.md`、`.env.example` 注释。

### 验证结果

- `npx prisma migrate dev --name init`：成功，生成 `migrations/20260529063056_init`。
- `sqlite_master` 核对：16 张业务表全部存在。
- `npm run db:seed`：成功，且重复执行幂等（计数保持 1）。
- 后端 `npx tsc --noEmit`：0 报错。

### 未完成 / 留待后续 (TODO)

- 业务 Service / 路由 / 鉴权（后续任务卡）。
- JSON String 字段的序列化/反序列化封装（使用方任务卡）。
- PostgreSQL 实迁移 + 原生 enum/Json 切换（上线前）。

### 下一步

进入 **T02**（以用户提供的任务卡为准）。

---

## T00 工程初始化与开发规范

- **日期**：2026-05-29
- **状态**：✅ 已完成
- **目标**：初始化 MVP 工程骨架（前后端 monorepo、统一规范、健康检查），不实现业务功能。

### 本次完成内容

**工程结构**
- 创建 npm workspaces monorepo：根 `package.json` 聚合脚本 + `backend` / `frontend` / `docs`。
- 统一规范文件：`.editorconfig`、`.prettierrc` / `.prettierignore`、`.gitignore`。
- 环境变量样例：根 `.env.example`（DB / JWT / 存储 / 转写 provider / LLM provider / 微信 / CORS）+ `frontend/.env.example`。

**后端 (Express + TypeScript)**
- `src/index.ts`：服务启动 + 启动日志 + SIGINT/SIGTERM 优雅退出。
- `src/app.ts`：装配 helmet、cors（来源可配置）、json/urlencoded 解析、requestId、morgan 访问日志、路由、404、错误处理。
- `src/config/env.ts`：类型安全的环境变量加载（带默认值）。
- `src/types/api.ts`：统一响应类型 `ApiResponse` + `ErrorCode` 业务错误码枚举。
- `src/utils/response.ts`：`sendSuccess` / `sendError` 统一响应助手。
- `src/utils/AppError.ts`：业务异常基类 + 静态构造器（badRequest/unauthorized/forbidden/notFound/conflict/validation/internal）。
- `src/middlewares/`：`requestId`（回写 `X-Request-Id`）、`notFound`、`errorHandler`（生产屏蔽堆栈）。
- `src/routes/`：`health.ts`（`GET /api/health`）+ `index.ts` 路由聚合（含后续任务 TODO 占位）。
- ESLint：`.eslintrc.cjs`（@typescript-eslint）。

**前端 (uni-app + Vue3 + TS)**
- 基于官方 `dcloudio/uni-preset-vue#vite-ts` 拉取，裁剪依赖为仅 H5 + 微信小程序（移除 alipay/baidu/jd/harmony 等）。
- `main.ts`：注册 Pinia。
- `src/config/index.ts`：API 基址（H5 走代理，小程序/生产用 `VITE_API_BASE_URL`）。
- `src/types/api.ts`：与后端一致的 `ApiResponse`。
- `src/utils/request.ts`：基于 `uni.request` 的统一封装，解析统一响应，`code!==0` 抛 `RequestError`。
- `src/pages/index/index.vue`：品牌化首页，含 loading / empty / error / success 四态，自动调用 `/api/health`，含「重新检查」按钮。
- `vite.config.ts`：dev server 端口 5173 + `/api` → 后端代理。
- `pages.json` / `manifest.json`：品牌化，`mp-weixin` 节点保留（appid 待填）。

**文档**
- `README.md`：技术栈、目录结构、快速开始、脚本、小程序、统一约定。
- `docs/dev-notes.md`：T00 完成范围 / 未完成范围 / 测试方式。
- `PROJECT_STATE.md`、`DEVELOPMENT_LOG.md`（本文件）。

### 接口约定

- **统一响应**：`{ code, message, data, requestId, timestamp }`，成功 `code=0`、`data` 为载荷；失败 `code` 为业务错误码、`data=null`、可带 `details`。
- **已实现接口**：`GET /api/health` → 返回 `{ status, service, version, env, uptime, providers{storage,transcription,llm}, time }`。
- **错误响应示例**：未知路由 `GET /api/nope` → `{ code:40400, message:"接口不存在: ...", data:null, ... }`。

### 运行方式

```bash
npm install
cp .env.example backend/.env
npm run dev:backend    # http://localhost:3000
npm run dev:frontend   # http://localhost:5173
```

### 验证结果

- 后端 `npx tsc --noEmit`：0 报错。
- 后端 `tsc -p tsconfig.json`：编译到 `dist` 成功。
- `curl /api/health` → `code:0` 标准成功响应（含 requestId）。
- `curl /api/nope` → `code:40400` 标准错误响应。
- 前端 `build:h5`：构建成功。
- 浏览器实测首页：渲染正常，自动请求 `/api/health` 显示「服务正常 + 后端信息卡片」，无 console 报错。

### 未完成 / 留待后续 (TODO)

- Prisma schema 与数据库初始化（T01+）。
- StorageProvider / TranscriptionProvider / LLMProvider 代码实现（目前仅 env 预留）。
- 鉴权（JWT 中间件 + token 注入）。
- 业务路由（auth / memories / recordings / AI 生成等）。
- Docker / docker-compose / Nginx。

### 下一步

进入 **T01**（预期：Web 账号密码登录 + 微信登录结构预留 + Prisma/用户表初始化），以用户提供的任务卡为准。
