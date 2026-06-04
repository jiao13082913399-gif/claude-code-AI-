# 数据库 Schema 设计 (T01 第一版)

> 模型定义：[`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma)
> 枚举常量：[`backend/src/constants/enums.ts`](../backend/src/constants/enums.ts)
> 适用范围：MVP 第一阶段。本地默认 **SQLite**，schema 设计保证可平滑迁移 **PostgreSQL**。

## 设计原则

1. **列名 snake_case，Client 字段 camelCase**：用 `@map` 映射列名、`@@map` 映射表名，DB 层保持 snake_case，Prisma Client 层用 camelCase。
2. **枚举用 String 存储**：SQLite 不支持 Prisma 原生 `enum`，所有枚举字段以 `String` 存储，合法取值集中在 `backend/src/constants/enums.ts`，并在 schema 字段后注释标注。迁移 PostgreSQL 时可替换为原生 enum。
3. **JSON 字段用 String 存储**：SQLite 连接器不支持 Prisma `Json` 类型，`content_json` / `requirement_json` / `before_data` / `after_data` 用 `String` 存“序列化 JSON 字符串”（写前 `JSON.stringify`，读后 `JSON.parse`）。迁移 PostgreSQL 时可替换为原生 `Json`。
4. **时间戳**：所有业务表含 `created_at`（`@default(now())`）、`updated_at`（`@updatedAt`）。
5. **软删除**：需要软删的表用 `deleted_at`（默认 `null`，删除即置时间，不物理删除），并配合 `audit_logs` 留痕。当前含软删的表：`recordings`、`generation_results`、`memories`、`projects`、`resources`。
6. **主键**：统一 `String @id @default(cuid())`。
7. **索引**：覆盖 `user_id` / `recording_id` / `store_id` / `status` / `created_at` 等高频过滤字段。

## 表清单 (16 张)

| # | 表 | 模型 | 说明 | 软删 |
| --- | --- | --- | --- | --- |
| 1 | users | User | 用户（医生/院长/管理员） | |
| 2 | user_auth_bindings | UserAuthBinding | 登录方式/第三方绑定（密码、微信等） | |
| 3 | stores | Store | 门店 | |
| 4 | user_store_relations | UserStoreRelation | 用户-门店关系（一人多店） | |
| 5 | memories | Memory | 长期记忆库（用户/门店级） | ✅ |
| 6 | memory_update_suggestions | MemoryUpdateSuggestion | 记忆更新建议 | |
| 7 | recordings | Recording | 录音/上传音频 | ✅ |
| 8 | generation_results | GenerationResult | AI 生成结果（多模块） | ✅ |
| 9 | generation_feedback | GenerationFeedback | 采纳/拒绝/重生成反馈 | |
| 10 | todos | Todo | 智能回访待办 | |
| 11 | custom_tool_requirements | CustomToolRequirement | 自定义工具需求 | |
| 12 | projects | Project | 项目/工作集 | ✅ |
| 13 | project_items | ProjectItem | 项目条目 | |
| 14 | resources | Resource | 资源库（文件/链接/笔记） | ✅ |
| 15 | audit_logs | AuditLog | 审计日志（敏感操作/软删留痕） | |
| 16 | ai_call_logs | AiCallLog | AI 调用日志（转写/生成的成本与延迟） | |

## 关键字段 (任务卡明确要求的表)

### users
`id` · `username`(unique) · `password_hash` · `phone`(unique?) · `nickname` · `avatar` · `role` · `position` · `city` · `current_store_id`(FK stores) · `is_director` · `status` · `created_at` · `updated_at` · `last_login_at`

### recordings
`id` · `user_id`(FK) · `store_id`(FK?) · `audio_url` · `audio_format` · `audio_duration`(秒) · `upload_type` · `transcript_text` · `ai_detected_scene` · `processing_status` · `pet_owner_name` · `pet_name` · `error_message` · `created_at` · `updated_at` · `deleted_at`

### generation_results
`id` · `recording_id`(FK) · `user_id`(FK) · `result_type` · `title` · `content_json` · `content_text` · `module_status` · `status` · `is_default_generated` · `version` · `confirmed_by_user` · `confirmed_at` · `created_at` · `updated_at` · `deleted_at`

### generation_feedback
`id` · `generation_result_id`(FK) · `user_id`(FK) · `action` · `reason` · `custom_reason` · `created_at`

### todos
`id` · `user_id`(FK) · `recording_id`(FK?) · `generation_result_id`(FK?) · `title` · `description` · `pet_owner_name` · `pet_name` · `due_time` · `status` · `created_at` · `updated_at`

### audit_logs
`id` · `user_id`(FK?) · `action` · `target_type` · `target_id` · `before_data` · `after_data` · `ip` · `user_agent` · `created_at`

### ai_call_logs
`id` · `user_id`(FK?) · `recording_id`(FK?) · `generation_result_id`(FK?) · `call_type` · `provider` · `model_name` · `prompt_version` · `input_tokens` · `output_tokens` · `latency_ms` · `status` · `error_message` · `estimated_cost` · `created_at`

## 枚举设计

| 字段 | 取值 | 常量 |
| --- | --- | --- |
| `recordings.processing_status` | uploading · uploaded · transcribing · generating · completed · failed | `RecordingProcessingStatus` |
| `recordings.upload_type` | record · upload | `RecordingUploadType` |
| `generation_results.result_type` | summary · medical_record · communication_review · customer_profile · upsell_opportunities · smart_followup · medical_risk_control · team_knowledge | `GenerationResultType` |
| `generation_results.module_status` | pending · generating · completed · failed · regenerated | `GenerationModuleStatus` |
| `generation_results.status` | draft · saved · adopted · rejected · regenerated · confirmed | `GenerationStatus` |
| `generation_feedback.action` | adopt · reject · regenerate | `GenerationFeedbackAction` |
| `todos.status` | pending · completed · cancelled | `TodoStatus` |
| `memory_update_suggestions.status` | pending · accepted · rejected | `MemorySuggestionStatus` |
| `custom_tool_requirements.status` | draft · generated · archived | `CustomToolRequirementStatus` |
| `users.role` | doctor · director · admin | `UserRole` |
| `users.status` / `stores.status` | active · disabled | `CommonStatus` |
| `memories.scope` | user · store · global | `MemoryScope` |
| `ai_call_logs.call_type` | transcription · generation | `AiCallType` |
| `ai_call_logs.status` | success · failed | `AiCallStatus` |

## 关系概览

- `User 1—N Recording / GenerationResult / Todo / Memory / Project / ...`
- `User N—1 Store`（`current_store_id`，当前门店） + `User N—N Store`（经 `user_store_relations`）。
- `Recording 1—N GenerationResult`；`GenerationResult 1—N GenerationFeedback`。
- `Recording / GenerationResult 1—N Todo`（回访可由结果转待办）。
- `Project 1—N ProjectItem`，`ProjectItem` 可引用 recording / generation_result / resource。
- `AuditLog` / `AiCallLog` 为旁路日志表，外键多为可空（保留历史，不随业务级联删除）。

## 迁移与种子

```bash
cd backend
npx prisma migrate dev      # 应用迁移（首个迁移：migrations/<ts>_init）
npm run db:seed             # 写入测试门店 + 测试用户（幂等）
npx prisma studio          # 可视化查看数据（可选）
npx prisma migrate reset   # 重置并重跑迁移+seed（清空数据，慎用）
```

种子数据（`backend/prisma/seed.ts`）：
- 门店：`示范宠物医院（测试店）`（code `DEMO-STORE-001`）。
- 用户：`demo_doctor` / 密码 `demo123456`（bcrypt 哈希存储，仅本地测试）。
- 用户-门店默认关系 + 1 条示例记忆。

## 迁移到 PostgreSQL 的注意点

1. `schema.prisma` 的 `datasource.provider` 改为 `postgresql`，`.env` 的 `DATABASE_URL` 改为 PG 连接串。
2. 可将枚举 String 字段替换为原生 `enum`（取值见上表 / `enums.ts`）。
3. 可将 4 个 JSON String 字段替换为原生 `Json`。
4. 重新生成迁移（建议在新环境用 `prisma migrate dev` 生成 PG 版迁移，或 `prisma db push` 验证后再产出迁移）。
