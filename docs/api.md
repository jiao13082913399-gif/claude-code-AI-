# API 文档

> 所有接口遵循统一响应格式（见 [README](../README.md) 与 `backend/src/types/api.ts`）：
> 成功 `{ code:0, message, data, requestId, timestamp }`；失败 `code` 为业务错误码、`data:null`。
> 鉴权接口需在请求头携带 `Authorization: Bearer <token>`。

---

## 认证与用户 (T02)

JWT 无状态鉴权：登录成功返回 `token`，前端持有并在后续请求 `Authorization: Bearer <token>` 携带。
`token` 载荷仅含 `sub`(用户 id) 与 `username`；用户信息由服务端实时查库返回，**绝不返回 `password_hash`**。
JWT 密钥来自环境变量 `JWT_SECRET`，有效期 `JWT_EXPIRES_IN`（默认 7d）。

### 公共用户对象 (PublicUser)

所有返回用户信息的接口均使用该脱敏结构：

```jsonc
{
  "id": "cuid",
  "username": "demo_doctor",
  "phone": "13800000000",      // 可空
  "nickname": "测试医生",       // 可空
  "avatar": null,               // 可空
  "role": "doctor",             // doctor | director | admin
  "position": "主治医师",       // 可空
  "city": "上海",               // 可空
  "currentStoreId": "cuid",     // 可空
  "isDirector": false,
  "status": "active",           // active | disabled
  "privacyConsentAt": null,     // 可空。录音/隐私授权确认时间；null=首次登录尚未确认 (T12)
  "createdAt": "ISO 时间",
  "lastLoginAt": "ISO 时间"     // 可空
}
```

---

### POST /api/auth/login

Web 端账号密码登录。无需鉴权。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| username | string | 是 | 用户名 |
| password | string | 是 | 明文密码（服务端与 bcrypt 哈希比对）|

**成功响应 data**

```jsonc
{ "token": "<jwt>", "user": { /* PublicUser */ } }
```

**错误**

- `40000` 用户名或密码为空。
- `40100` 用户名或密码错误。
- `40300` 账号已停用。

---

### POST /api/auth/logout

退出登录。需鉴权。JWT 无状态，服务端不维护黑名单，登出由前端丢弃 token 完成；本接口仅用于统一交互。

**成功响应 data**：`{ "loggedOut": true }`

**错误**：`40100` 未登录 / token 无效或过期。

---

### GET /api/auth/me

返回当前登录用户信息。需鉴权。

**成功响应 data**：`{ "user": { /* PublicUser */ } }`

**错误**：`40100` 未登录 / token 无效或过期；`40300` 账号已停用。

---

### POST /api/auth/privacy-consent  (T12)

记录当前用户已确认「录音 / 隐私授权」。需鉴权。供首次登录隐私弹窗点确认后调用。**幂等**：重复确认保留首次 `privacyConsentAt`，不覆盖。

**请求体**：无。

**成功响应 data**：`{ "user": { /* PublicUser，含已写入的 privacyConsentAt */ } }`

**错误**：`40100` 未登录 / token 无效或过期；`40300` 账号已停用。

> 前端是否弹窗判据：`privacyConsentAt` 为空且本地缓存 `petai_privacy_consent_<userId>` 无标记 → 弹；任一已记录 → 直接进系统。后端字段为权威来源，本地缓存仅作离线/接口失败兜底。

---

### POST /api/auth/wechat-login  (第一版 mock)

小程序微信登录。无需鉴权。

> **Mock 说明**：真实环境应先用前端 `wx.login` 拿到的 `code` 调用微信 `jscode2session`
> 换取 `openid`/`unionid`。第一版直接接收入参 `openid`/`unionid`，跑通「openid → user_id」绑定闭环。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| openid | string | 是 | 微信 openid |
| unionid | string | 否 | 微信 unionid |
| nickname | string | 否 | 自动注册时写入昵称 |
| avatar | string | 否 | 自动注册时写入头像 |

**行为**

- openid 已绑定 → 直接登录。
- openid 未绑定 → 自动创建用户（用户名 `wx_<openid 前 16 位>`）并建立 wechat 绑定，再登录。

**成功响应 data**

```jsonc
{ "token": "<jwt>", "user": { /* PublicUser */ }, "isNewUser": true }
```

**错误**：`40000` openid 为空；`40300` 账号已停用。

---

### POST /api/auth/bind-wechat

将微信 openid/unionid 绑定到**当前已登录用户**。需鉴权。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| openid | string | 是 | 微信 openid |
| unionid | string | 否 | 微信 unionid |

**成功响应 data**：`{ "user": { /* PublicUser */ } }`

**错误**

- `40000` openid 为空。
- `40100` 未登录 / token 无效或过期。
- `40900` 该微信已绑定其他账号。

---

## 鉴权约定（后续业务接口遵循）

- 需登录的路由统一挂 `authGuard` 中间件（`backend/src/middlewares/auth.ts`），校验通过后将 `PublicUser` 挂到 `req.currentUser`。
- 未携带 / 无效 / 过期 token 一律返回 **401**（`code 40100`）。
- 普通用户默认只能访问自己创建的数据：后续业务查询须用 `req.currentUser.id` 作为 `userId` 过滤条件。第一版不做复杂角色权限（`role` 字段预留）。

---

## AI 搭档 / Memory (T04)

个人 Memory 以 Markdown 文本存储，与用户 ID 绑定（`scope=user` + `key=personal`，每用户至多一条活动记录）。
所有接口需鉴权，并以 `req.currentUser.id` 作数据归属过滤。

**Memory 对象 (MemoryDTO)**：`{ id, userId, scope, title, content, source, createdAt, updatedAt }`，`content` 为 Markdown。
**建议对象 (MemorySuggestionDTO)**：`{ id, memoryId, userId, recordingId, suggestedContent, reason, status, createdAt, updatedAt }`，`status ∈ pending|accepted|rejected`。

Markdown 模板固定包含章节：`# 个人 Memory` / `## 基础信息` / `## 工作背景` / `## 常见任务` / `## 沟通偏好` / `## 长期有效信息`。

### GET /api/memory

返回当前用户 Memory（首次为 `null`）+ 待处理建议列表。

**成功响应 data**：`{ "memory": MemoryDTO | null, "pendingSuggestions": MemorySuggestionDTO[] }`

### POST /api/memory/init

由初始化字段生成 Markdown 并创建 Memory。已存在则 `40900`。

**请求体**（均可选，缺省以「（未填写）」占位）：`city` 城市、`store` 门店、`position` 岗位、`background` 个人背景、`workScenarios` 工作场景、`commonTasks` 常见任务、`preferences` 个人偏好。

**成功响应 data**：`{ "memory": MemoryDTO }`

### PUT /api/memory

编辑保存 Markdown。Memory 不存在则 `40400`。

**请求体**：`{ "content": string }`（非空）

**成功响应 data**：`{ "memory": MemoryDTO }`

### POST /api/memory/suggestions

依据来源文本判断是否包含「长期有效信息」，命中才创建一条 `pending` 建议；也可显式传 `suggestion` 直接建档。
更新原则：普通客户聊天 / 普通接诊沟通不默认触发更新，只有识别到长期有效信息才创建建议，且须用户 accept 后才写入 Memory。

**请求体**（`text` 与 `suggestion` 至少一个）：`text` 来源语料（关键词命中才触发）、`suggestion` 显式建议文本、`reason` 理由、`recordingId` 关联录音。

**成功响应 data**：`{ "created": boolean, "reason": string, "suggestion": MemorySuggestionDTO | null }`（未命中时 `created=false`、`suggestion=null`）。

### POST /api/memory/suggestions/:id/accept

接受建议：将 `suggestedContent` 追加写入 Memory 的「长期有效信息」章节，建议置 `accepted`。须先有 Memory；建议须为 `pending`，否则 `40900`；非本人建议 `40400`。

**成功响应 data**：`{ "suggestion": MemorySuggestionDTO, "memory": MemoryDTO }`

### POST /api/memory/suggestions/:id/reject

拒绝建议（不改 Memory），置 `rejected`。约束同上。

**成功响应 data**：`{ "suggestion": MemorySuggestionDTO }`

---

## 录音 / 上传音频 (T05)

所有接口需鉴权（`Authorization: Bearer <token>`），并以 `req.currentUser.id` 作数据归属过滤：**普通用户只能访问自己的录音**，访问他人录音一律 `40400`（不泄露存在性）。

**音频访问安全**：`audio_url` 列存「受控 storageKey」（本地私有目录 `STORAGE_LOCAL_DIR`，未被任何静态中间件挂载，无法公开访问）。对外**永不**返回公开/永久 URL，只暴露受鉴权下载接口 `GET /api/recordings/:id/audio`（校验归属后流式返回，响应头 `Cache-Control: private, no-store`）。

**格式与限制**：仅支持 `mp3 / wav / m4a`；明确拒绝视频（`video/*`）与其他格式（返回 `40000` + 明确文案）。最大体积 `MAX_AUDIO_SIZE_MB`（默认 100），最长时长 `MAX_AUDIO_DURATION_SECONDS`（默认 3600，时长由客户端上报 `duration`，后续可由转写探测校正）。

**状态流转**：`uploading`（录制中/待传）→ `uploaded`（音频就绪，待转写）。后续转写/生成任务卡推进 `transcribing / generating / completed / failed`。

### 录音对象 DTO

列表项 `RecordingListItemDTO`：`id`、`uploadType`(record|upload)、`audioFormat`、`audioDuration`(秒)、`processingStatus`、`aiDetectedScene`、`petOwnerName`、`petName`、`errorMessage`、`hasAudio`、`audioDownloadUrl`(受控下载路径，无音频为 null)、`createdAt`、`updatedAt`。
详情 `RecordingDetailDTO` 在此基础上增加：`storeId`、`transcriptText`(转写文本)、`generationResults`(生成结果精简列表：`id/resultType/title/moduleStatus/status/version/confirmedByUser/createdAt/updatedAt`)。

### POST /api/recordings/upload

一次性上传音频并创建录音（`uploadType=upload`，状态直接 `uploaded`）。`multipart/form-data`：`file`(必填，音频文件)、`petOwnerName?`、`petName?`、`duration?`(秒)。
成功 `201`，**data**：`{ "recording": RecordingDetailDTO }`。非法格式/视频/超限/超时长 → `40000`。

### POST /api/recordings/start

开始录制：创建占位记录（`uploadType=record`，状态 `uploading`，暂无音频），返回 id 供 finish 回填。`body(JSON)`：`{ petOwnerName?, petName? }`。
成功 `201`，**data**：`{ "recording": RecordingDetailDTO }`。

### POST /api/recordings/finish

结束录制：把音频回填到已 `start` 的记录（`uploading → uploaded`）。`multipart/form-data`：`recordingId`(必填)、`file`(必填)、`petOwnerName?`、`petName?`、`duration?`。
约束：记录须归属本人且处于 `uploading`、未绑定音频，否则 `40900`；记录不存在 `40400`。**data**：`{ "recording": RecordingDetailDTO }`。

### GET /api/recordings

返回**当前用户自己的**、未软删录音列表（按 `createdAt` 倒序）。**data**：`{ "recordings": RecordingListItemDTO[] }`。

### GET /api/recordings/:id

录音详情：基础信息 + 转写文本 + 宠主/宠物绑定 + 生成结果列表。非本人/不存在/已软删 → `40400`。**data**：`{ "recording": RecordingDetailDTO }`。

### PUT /api/recordings/:id/binding  (T14)

更新宠主 / 宠物姓名绑定（结果详情页可编辑保存）。`body(JSON)`：`{ petOwnerName?, petName? }`，至少一项；传空字符串视为清空（置 null）；非字符串 `40000`。非本人/不存在 → `40400`。**data**：`{ "recording": RecordingDetailDTO }`。

### GET /api/recordings/:id/audio

受控音频下载（受鉴权 + 归属校验）。命中返回音频字节流（`Content-Type` 按格式、`Content-Disposition: attachment`、`Cache-Control: private, no-store`）；非本人/无音频/文件丢失 → `40400`。

### DELETE /api/recordings/:id

软删除（写 `deleted_at`，不物理删除音频），并写入 `audit_logs`（`action=delete`、`target_type=recording`、`before/after`、`ip`、`user_agent`）。非本人/不存在 → `40400`。**data**：`{ "id": string }`。

### POST /api/recordings/:id/retry

重试处理：要求已绑定音频，当前状态为 `failed/uploaded/transcribing/generating` 之一时重置为 `uploaded` 并清空 `errorMessage`，供后续转写/生成流程重新拾取；其他状态 `40900`；无音频 `40000`。**data**：`{ "recording": RecordingDetailDTO }`。

## 语音转写 (T06)

录音上传完成后**统一触发**转写（第一版**不做实时转写**）。经 `transcribeRecording`（T03 编排）调用 `TranscriptionProvider`，**成功/失败均写 `ai_call_logs`**。所有接口沿用鉴权 + `req.currentUser.id` 归属过滤，非本人/不存在 → `40400`。

**状态流转**：`uploaded`（待转写）→ `transcribing`（转写中）→ `uploaded`（转写就绪、可生成）/ `failed`（失败）。当前枚举无独立「已转写」态，成功后按任务卡约定回到可生成态 `uploaded`；**是否已转写以 `transcriptText` 非空判别**（DTO 的 `hasTranscript`）。转写失败**保留已上传音频**、记 `errorMessage`，可再次触发转写（重试）。

### 转写 DTO（`TranscriptDTO`）

`recordingId`、`processingStatus`、`transcriptText`(未转写/失败为 null)、`errorMessage`(失败时的错误信息，否则 null)、`hasAudio`、`hasTranscript`(转写文本非空)、`updatedAt`。

### POST /api/recordings/:id/transcribe

触发统一转写：置 `transcribing` → 调用转写 provider → 成功写 `transcriptText` 并回到 `uploaded`；失败置 `failed` + `errorMessage`（保留音频，可重试）。
约束：无音频 `40000`；正在转写中（`transcribing`）`40900`。转写 provider 失败 → `50200`（错误信息已落库，可再次调用本接口重试）。**data**：`{ "transcript": TranscriptDTO }`。

### GET /api/recordings/:id/transcript

读取转写文本与状态（前端轮询/展示用）。**data**：`{ "transcript": TranscriptDTO }`。

### PUT /api/recordings/:id/transcript

用户手动编辑转写文本。`body(JSON)`：`{ transcriptText }`（非空，否则 `40000`）。转写中（`transcribing`）禁止编辑 `40900`；若此前为 `failed`，提交手动文本后视为已恢复，回到 `uploaded` 并清 `errorMessage`。**data**：`{ "transcript": TranscriptDTO }`。

---

## AI 默认生成 (T07)

转写完成后一键生成**默认结果**：**总摘要 `summary` + 5 个业务模块**（`medical_record` / `communication_review` / `customer_profile` / `upsell_opportunities` / `smart_followup`），共 **6 条** `generation_results`。`medical_risk_control` 与 `team_knowledge` **不在**默认生成内。

**逐模块独立生成**：每模块独立 `generation_results` 行与独立 `module_status`（`generating`→`completed`/`failed`），**允许部分成功部分失败**。每次 AI 调用经 `generateFromTranscript` 写入 `ai_call_logs`（`call_type=generation`，含 `prompt_version`、token、latency）。生成上下文由「医生个人 Memory + 录音基础信息」组装传入。

**整体状态**：至少 `summary` 与一个业务模块成功 → `recording.processingStatus=completed`；全部失败 → `failed`（并记 `errorMessage`）。生成结束后尝试从 `customer_profile` 内容识别宠主/宠物姓名，**仅当录音对应字段为空时回写** `recordings`；**识别不到则留空**（由前端提示用户补填）。重复调用会先软删上一轮默认结果再重新生成。

所有 AI 结果均带合规提示（`contentJson.disclaimer`），医疗/用药内容（`medical_record`）使用更强提示。

### 生成结果 DTO（`GenerationResultDTO`）

`id`、`recordingId`、`resultType`、`title`(中文标题)、`content`(结构化内容，`contentJson` 反序列化)、`contentText`(可展示文本)、`moduleStatus`、`status`、`isDefaultGenerated`、`version`、`confirmedByUser`、`errorMessage`(模块失败时的错误，否则 null)、`createdAt`、`updatedAt`。

各模块 `content` 结构（mock 第一版，字段可支撑前端展示）：
- **summary**：`chiefComplaint/assessment/plan/disclaimer`。
- **medical_record**：`chiefComplaint`(主诉)、`presentIllness`(现病史)、`pastHistory`(既往史)、`physicalExam`(体格检查)、`preliminaryDiagnosis`(初步判断)、`examinationSuggestions`(检查建议)、`treatmentSuggestions`(治疗建议)、`doctorOrders`(医嘱)、`followUpAdvice`(复诊建议)、`pendingDoctorConfirmation`(待医生确认事项)。
- **communication_review**：`completeness`(沟通完整度)、`sufficientProbing`(是否充分追问)、`ownerConcerns`(宠主疑虑点)、`priceSensitivityPoints`(价格敏感点)、`riskDisclosure`(风险告知是否充分)、`objectionHandling`(异议处理)、`clarity`(表达清晰度)、`improvedScripts`(可改进话术)、`score`。
- **customer_profile**：`ownerName`(宠主姓名)、`petName`(宠物姓名)、`breed`(品种)、`age`(年龄)、`majorHistory`(主要病史)、`medicationContraindications`(用药禁忌)、`carePhilosophy`(养护理念)、`priceSensitivity`(价格敏感度)、`examAcceptance`(检查接受度)、`communicationPreference`(沟通偏好)、`potentialNeeds`(潜在需求)、`followUpFocus`(回访关注点)。
- **upsell_opportunities**：`opportunities[]`，每项 `item`(机会名称)、`trigger`(触发依据)、`reason`(推荐理由)、`script`(推荐话术)、`notes`(注意事项)、`needsDoctorConfirmation`(是否需要医生确认)。
- **smart_followup**：`followUps[]`，每项 `targetOwner`(回访对象)、`petName`(宠物名)、`followUpStage`(回访节点)、`reason`(回访原因)、`suggestedTime`(建议回访时间)、`script`(回访话术)、`notes`(注意事项)、`needsRevisitReminder`(是否需要复诊提醒)。

### POST /api/recordings/:id/generate-default-results

对指定录音执行默认生成。要求录音归属当前用户且 `transcriptText` 非空（否则 `40000`：请先完成转写）。录音不存在 `40400`。
**data**：`GenerateDefaultResultsDTO` = `{ recordingId, processingStatus, detectedPetOwnerName, detectedPetName, succeededCount, totalCount, results: GenerationResultDTO[] }`。

## AI 按需（主动）生成：医疗风险防控 / 团队经验共享 (T08)

`medical_risk_control`（医疗风险防控）与 `team_knowledge`（团队经验共享）**默认不自动生成**，不在 T07 的 6 条默认结果内。用户在前端点击对应 **Tab** 时，前端先提示「**该内容需主动生成**」，用户确认后才调用下面对应接口。两个模块各自独立落 `generation_results` 行（`isDefaultGenerated=false`），**生成失败仅影响自身**、不写入也不回退录音整体 `processingStatus`（即不会把默认生成已得到的 `completed` 改掉）。每次 AI 调用经 `generateFromTranscript` 写 `ai_call_logs`。

**重新生成**：重复调用同一接口即重新生成——先软删该录音同类型的有效结果，再新建一行，`version` 在历史（含软删）基础上递增（首次 `version=1`，重生成 `2/3/...`）。返回体含 `regenerated`（本次是否替换了已有结果）。生成结果可在后续反馈接口（编辑/保存/采纳/不采纳）中流转（沿用 `generation_feedback`，前端任务卡接入）。

**安全约定（强制）**：
- 医疗风险防控结果**必须由前端展示人工确认提示**；`content` 含 `humanConfirmationRequired=true`、`humanConfirmationNotice`、`aiRole`（声明仅为 AI 辅助识别与提醒）。
- **不得**表达为「AI 已完成风险判断」，措辞一律为「辅助识别 / 提醒 / 须执业兽医人工确认」；医疗内容使用更强合规提示（`MEDICAL_DISCLAIMER`）。

各模块 `content` 结构（mock 第一版）：
- **medical_risk_control**：`aiRole`、`humanConfirmationRequired`、`humanConfirmationNotice`、`anesthesiaRisk`(麻醉风险)、`surgeryRisk`(手术风险)、`criticalIllnessRisk`(重症风险)、`transfusionRisk`(输血风险)、`invasiveExamRisk`(侵入性检查风险)、`costDisputeRisk`(费用争议风险)、`ownerMisunderstandingRisk`(宠主未充分理解的风险)、`riskDisclosureCompleteness`(风险告知是否完整)、`pendingConfirmations`(需要补充确认的内容)、`disclaimer`。每类风险为 `{ identified, reminder }`。
- **team_knowledge**：`typicalCaseSummary`(典型病例摘要)、`excellentScripts`(优秀话术)、`treatmentPathway`(处置路径)、`communicationSkills`(沟通技巧)、`reusableExperience`(可沉淀经验)、`desensitizationSuggestions`(脱敏建议)、`disclaimer`。

### POST /api/recordings/:id/generate-risk-control

主动生成「医疗风险防控」。要求录音归属当前用户且 `transcriptText` 非空（否则 `40000`）；录音不存在 `40400`。
**data**：`GenerateOnDemandResultDTO` = `{ recordingId, resultType:"medical_risk_control", regenerated, result: GenerationResultDTO }`。

### POST /api/recordings/:id/generate-team-knowledge

主动生成「团队经验共享」。约束同上。
**data**：`GenerateOnDemandResultDTO` = `{ recordingId, resultType:"team_knowledge", regenerated, result: GenerationResultDTO }`。

## 生成结果反馈与版本机制 (T09)

默认 6 模块（T07）与按需 2 模块（T08）**共用**这组反馈接口，对单条 `generation_results` 进行编辑 / 保存 / 采纳 / 不采纳 / 重新生成。所有接口均需鉴权（`authGuard`），并以 `req.currentUser.id` 归属过滤——他人结果一律 `40400`（生成结果不存在）。除「重新生成」外，其余操作要求该模块内容已生成完成（`module_status ∈ {completed, regenerated}`），否则 `40000`。

**反馈记录**：采纳 / 不采纳 / 重新生成都会**追加**一条 `generation_feedback`（`action ∈ {adopt, reject, regenerate}`），仅追加、**绝不删除**历史反馈。

**人工确认（医疗 / 用药）**：`medical_record`（电子病历）与 `medical_risk_control`（医疗风险防控）涉及医疗 / 用药判断，**采纳时**写入 `confirmed_by_user=true` + `confirmed_at`；`GenerationResultDTO` 含 `requiresHumanConfirmation`、`humanConfirmationNotice`、`confirmedByUser`、`confirmedAt`，前端这两类页面**必须**展示人工确认提示。重新生成后内容变化，人工确认标记被重置（需重新确认）。

**不采纳原因（reason，必填）**，须取自固定选项：`内容不准确` / `信息不完整` / `表达不符合医院习惯` / `医疗判断不可靠` / `话术不适合客户` / `格式不符合预期` / `其他`。可附 `customReason`（选择「其他」时建议填写）。缺 `reason` 或取值非法 → `40000`。

### GET /api/generation-results/:id  (T14)

读取单条生成结果**完整内容**（含结构化 `content`），供结果详情页各 Tab 展示与重新生成后刷新。归属过滤：他人/不存在 → `40400`。**data**：`{ "result": GenerationResultDTO }`。

> 说明：录音详情 `GET /api/recordings/:id` 仅返回生成结果**精简列表**（`id/resultType/title/moduleStatus/status/version/confirmedByUser`，不含内容）；前端按 Tab 用本接口按需拉取完整内容。

### PUT /api/generation-results/:id

编辑内容。**body(JSON)**：`{ contentText?, contentJson? }`，至少一项；`contentJson` 可传对象（入库序列化）或字符串。状态不变（仍为草稿）。
**data**：`{ result: GenerationResultDTO }`。

### POST /api/generation-results/:id/save

保存 → `status=saved`。可附 `{ contentText?, contentJson? }` 在保存同时落编辑内容。
**data**：`{ result: GenerationResultDTO }`。

### POST /api/generation-results/:id/adopt

采纳 → `status=adopted` + `generation_feedback(action=adopt)`；医疗类同时写人工确认标记。
**data**：`{ result: GenerationResultDTO }`。

### POST /api/generation-results/:id/reject

不采纳 → `status=rejected` + `generation_feedback(action=reject)`。**body(JSON)**：`{ reason（必填，固定选项）, customReason?（可选） }`。
**data**：`{ result: GenerationResultDTO }`。

### POST /api/generation-results/:id/regenerate

重新生成（就地更新该行）：调 `LLMProvider`（经 `generateFromTranscript`，写 `ai_call_logs`）→ `version+1`、`status=regenerated`、成功 `module_status=completed`（失败 `failed` 并随 DTO 返回 `errorMessage`）；追加 `generation_feedback(action=regenerate)`，**不删除旧反馈**。要求录音 `transcriptText` 非空（否则 `40000`）。
**data**：`{ result: GenerationResultDTO }`。

---

## 智能回访转待办 (T10)

智能回访（`smart_followup`）结果「一键转成待办」+ 待办的查看 / 编辑 / 完成 / 删除。所有接口均需鉴权（`authGuard`），并以 `req.currentUser.id` 归属过滤——**待办列表只返回当前用户自己的待办**，对他人待办的读/写一律 `40400`（待办不存在）。

**字段（`TodoDTO`）**：`id` / `title` / `description` / `petOwnerName` / `petName` / `dueTime`（ISO，可空）/ `status`（`pending` | `completed` | `cancelled`）/ `recordingId`（关联录音，可空）/ `generationResultId`（关联智能回访结果，可空）/ `createdAt` / `updatedAt`。

**第一版不做定时推送**，仅保留 `dueTime` 字段与结构。删除为**硬删**（`todos` 表无 `deletedAt`）并写 `audit_logs`（`action=delete`、`targetType=todo`、`before` 为删除前快照）。

### POST /api/todos

新建待办，两种来源：
- **手动新建**：`body` 直接提供 `{ title（必填）, description?, petOwnerName?, petName?, dueTime?, recordingId? }`。`recordingId` 若提供须归属当前用户（否则 `40400`）。
- **智能回访转待办**：`body` 提供 `{ generationResultId, followUpIndex?（默认 0） }`。服务校验来源结果归属当前用户（否则 `40400`），**自动关联** `recordingId`、从录音补全 `petOwnerName`/`petName`、从该条 `followUps[index]` 派生 `title`（如「回访 · 诊后第 3 天」）/ `description`（回访目的 / 建议时间 / 参考话术 / 备注）。客户端显式提供的字段**优先**于自动派生值。

`title` 经派生/入参后仍为空 → `40000`；`dueTime` 非法 → `40000`。
**data**：`{ todo: TodoDTO }`（HTTP 201）。

### GET /api/todos

列出当前用户自己的待办。**query**：`status?`（可选，取值 `pending` | `completed` | `cancelled`，非法 `40000`）。排序：状态升序、其次创建时间倒序。
**data**：`{ todos: TodoDTO[] }`。

### PUT /api/todos/:id

编辑待办。**body(JSON)**：`{ title?, description?, petOwnerName?, petName?, dueTime?, status? }`，至少一项；`title` 传空被拒（`40000`），`status` 取值非法 `40000`。
**data**：`{ todo: TodoDTO }`。

### POST /api/todos/:id/complete

勾选完成 → `status=completed`。
**data**：`{ todo: TodoDTO }`。

### DELETE /api/todos/:id

删除待办（硬删）并写 `audit_logs`。
**data**：`{ deleted: true }`。

## 工具广场 / 自建工具 (T17)

自建工具的「需求澄清对话 → 生成结构化需求文档 → 查看 / 编辑」闭环。所有接口均需鉴权（`authGuard`），以 `req.currentUser.id` 归属过滤——**只返回当前用户自己的会话 / 需求文档**，对他人资源的读/写一律 `40400`（不存在）。第一版 **AI 追问为 mock**：按固定顺序追问 9 个需求维度（使用者角色 / 想解决的问题 / 使用场景 / 当前流程 / 期望输入 / 期望输出 / 触发频率 / 需要调用的数据或资料 / 验收标准）。

**会话 DTO（`ConversationDTO`）**：`id` / `title`（首条用户消息派生，可空）/ `status`（`active` | `completed`）/ `messages`（`{ role: 'user'|'assistant', content, sectionKey?, createdAt }[]`）/ `requirementId`（生成后关联，可空）/ `readyToGenerate`（已追问维度 ≥9 即 true）/ `createdAt` / `updatedAt`。

**需求文档 DTO（`CustomToolRequirementDTO`）**：`id` / `title` / `description`（可空）/ `status` / `markdown`（可空）/ `sections`（`Record<string,string>`，可空）/ `conversationId`（可空）/ `createdAt` / `updatedAt`。需求文档 Markdown 固定含 `# 工具需求文档` + 9 个 `##` 维度标题，缺失维度填「（待补充）」。

### POST /api/custom-tools/conversations

新建澄清会话，写入 AI 开场白。**body(JSON)**：`{ title? }`（可选）。
**data**：`{ conversation: ConversationDTO }`（HTTP 201）。

### POST /api/custom-tools/conversations/:id/message

追加一条用户消息，mock AI 按顺序追问下一个未问维度（已问满 9 维则给出就绪提示）。首条用户消息会用于派生会话标题。**body(JSON)**：`{ content（必填、非空）}`，空内容 `40000`。
**data**：`{ conversation: ConversationDTO }`。

### POST /api/custom-tools/conversations/:id/generate-requirement

把会话内 9 维答案映射到各 section（首条用户消息作「一句话描述」），渲染需求文档 Markdown 并落 `custom_tool_requirements`，会话置 `completed` 并关联 `requirementId`。
**data**：`{ requirement: CustomToolRequirementDTO }`（HTTP 201）。

### GET /api/custom-tools/requirements

列出当前用户的需求文档（精简列表，按创建时间倒序）。
**data**：`{ requirements: CustomToolRequirementListItemDTO[] }`（`id` / `title` / `description` / `status` / `createdAt` / `updatedAt`）。

### GET /api/custom-tools/requirements/:id

需求文档详情（含完整 `markdown` / `sections`）。
**data**：`{ requirement: CustomToolRequirementDTO }`。

### PUT /api/custom-tools/requirements/:id

编辑需求文档。**body(JSON)**：`{ title?, description?, markdown?, sections?, status? }`，至少一项。**仅传 `sections`**（未传 `markdown`）时按 sections 重建 Markdown。
**data**：`{ requirement: CustomToolRequirementDTO }`。

## 项目空间 (T18，接口预留)

项目空间为**占位模块**，本卡仅预留接口契约，**不做真实持久化与业务功能**。6 个接口均需鉴权（`authGuard`，未带 token `40100`），无 token 之外的写操作目前不落库。所有接口统一返回占位标记 `{ placeholder: true, notice }`（`notice` 说明「接口已预留，功能即将上线」），后续接入真实实现时只替换 service 内部逻辑，路由与 DTO 形状不变。

**项目 DTO（`ProjectDTO`，预留）**：`id` / `name` / `description`（可空）/ `status` / `itemCount` / `createdAt` / `updatedAt`。
**项目条目 DTO（`ProjectItemDTO`，预留）**：`id` / `projectId` / `type`（`recording` | `conversation` | `file` | `tool_output` | `todo` | `memory`）/ `refId` / `title` / `createdAt`。

### GET /api/projects

项目列表（占位）。**data**：`{ projects: [], placeholder: true, notice }`。

### POST /api/projects

新建项目（占位，不持久化）。**body(JSON)**：`{ name?, description? }`。**data**：`{ project: null, placeholder: true, notice }`。

### GET /api/projects/:id

项目详情（占位）。**data**：`{ project: null, placeholder: true, notice }`。

### PUT /api/projects/:id

更新项目（占位，不持久化）。**body(JSON)**：`{ name?, description?, status? }`。**data**：`{ project: null, placeholder: true, notice }`。

### POST /api/projects/:id/items

向项目关联条目（占位，不持久化）。**body(JSON)**：`{ type?, refId?, title? }`。**data**：`{ item: null, placeholder: true, notice }`。

### GET /api/projects/:id/items

项目条目列表（占位）。**data**：`{ items: [], placeholder: true, notice }`。

## 审计日志 (T20)

记录删除 / 重要修改等敏感写操作留痕：删除录音（软删）、删除待办（硬删）、`generation_result` 重新生成（重要修改、就地覆盖旧版本）均写 `audit_logs`，含 `action`/`targetType`/`targetId`/`beforeData`/`afterData`/`ip`/`userAgent`/`createdAt`。

### GET /api/audit-logs

查询审计日志。**访问控制**：`authGuard` + 仅 `role=admin` 或开发环境（`NODE_ENV !== production`）放行，否则 `403`（`code=40300`）。第一版未建管理员后台，本接口不向普通前端暴露（无前端入口），仅供管理员账号 / 开发期排查。

**query**：`targetType?`（`recording`/`generation_result`/`todo`/`memory`）、`targetId?`、`action?`（`create`/`update`/`delete`/`restore`）、`limit?`（1–500，默认 100）。

**data**：`{ logs: AuditLogDTO[] }`，`AuditLogDTO = { id, userId, action, targetType, targetId, beforeData, afterData, ip, userAgent, createdAt }`（`beforeData`/`afterData` 为反序列化后的快照对象，可能为 `null`）。

> TODO（后续任务卡）：管理员审计后台页面 + 分页 / 时间范围 / 操作人筛选 / 导出留痕。
