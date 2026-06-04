// 业务枚举常量集中定义
//
// 由于本地 MVP 使用 SQLite（不支持 Prisma 原生 enum），所有“枚举”字段在数据库中
// 以 String 存储；其合法取值统一在此声明，供业务校验、类型推导与文档引用。
// 迁移到 PostgreSQL 时，可据此替换为原生 enum，取值保持一致。

export const RecordingProcessingStatus = {
  UPLOADING: 'uploading',
  UPLOADED: 'uploaded',
  TRANSCRIBING: 'transcribing',
  GENERATING: 'generating',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;
export type RecordingProcessingStatus =
  (typeof RecordingProcessingStatus)[keyof typeof RecordingProcessingStatus];

export const RecordingUploadType = {
  RECORD: 'record',
  UPLOAD: 'upload',
} as const;
export type RecordingUploadType =
  (typeof RecordingUploadType)[keyof typeof RecordingUploadType];

export const GenerationResultType = {
  SUMMARY: 'summary',
  MEDICAL_RECORD: 'medical_record',
  COMMUNICATION_REVIEW: 'communication_review',
  CUSTOMER_PROFILE: 'customer_profile',
  UPSELL_OPPORTUNITIES: 'upsell_opportunities',
  SMART_FOLLOWUP: 'smart_followup',
  MEDICAL_RISK_CONTROL: 'medical_risk_control',
  TEAM_KNOWLEDGE: 'team_knowledge',
} as const;
export type GenerationResultType =
  (typeof GenerationResultType)[keyof typeof GenerationResultType];

export const GenerationModuleStatus = {
  PENDING: 'pending',
  GENERATING: 'generating',
  COMPLETED: 'completed',
  FAILED: 'failed',
  REGENERATED: 'regenerated',
} as const;
export type GenerationModuleStatus =
  (typeof GenerationModuleStatus)[keyof typeof GenerationModuleStatus];

export const GenerationStatus = {
  DRAFT: 'draft',
  SAVED: 'saved',
  ADOPTED: 'adopted',
  REJECTED: 'rejected',
  REGENERATED: 'regenerated',
  CONFIRMED: 'confirmed',
} as const;
export type GenerationStatus =
  (typeof GenerationStatus)[keyof typeof GenerationStatus];

export const GenerationFeedbackAction = {
  ADOPT: 'adopt',
  REJECT: 'reject',
  REGENERATE: 'regenerate',
} as const;
export type GenerationFeedbackAction =
  (typeof GenerationFeedbackAction)[keyof typeof GenerationFeedbackAction];

export const TodoStatus = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;
export type TodoStatus = (typeof TodoStatus)[keyof typeof TodoStatus];

export const MemorySuggestionStatus = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
} as const;
export type MemorySuggestionStatus =
  (typeof MemorySuggestionStatus)[keyof typeof MemorySuggestionStatus];

export const CustomToolRequirementStatus = {
  DRAFT: 'draft',
  GENERATED: 'generated',
  ARCHIVED: 'archived',
} as const;
export type CustomToolRequirementStatus =
  (typeof CustomToolRequirementStatus)[keyof typeof CustomToolRequirementStatus];

// ---- 通用/共享取值 ----

export const UserRole = {
  DOCTOR: 'doctor',
  DIRECTOR: 'director',
  ADMIN: 'admin',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const AuthProvider = {
  PASSWORD: 'password',
  WECHAT: 'wechat',
  DINGTALK: 'dingtalk',
  FEISHU: 'feishu',
} as const;
export type AuthProvider = (typeof AuthProvider)[keyof typeof AuthProvider];

export const CommonStatus = {
  ACTIVE: 'active',
  DISABLED: 'disabled',
} as const;
export type CommonStatus = (typeof CommonStatus)[keyof typeof CommonStatus];

export const MemoryScope = {
  USER: 'user',
  STORE: 'store',
  GLOBAL: 'global',
} as const;
export type MemoryScope = (typeof MemoryScope)[keyof typeof MemoryScope];

export const AiCallType = {
  TRANSCRIPTION: 'transcription',
  GENERATION: 'generation',
} as const;
export type AiCallType = (typeof AiCallType)[keyof typeof AiCallType];

export const AiCallStatus = {
  SUCCESS: 'success',
  FAILED: 'failed',
} as const;
export type AiCallStatus = (typeof AiCallStatus)[keyof typeof AiCallStatus];

// 转写 Provider 可选实现（第一版仅 mock 真正可用，其余为占位，凭证/接入留待后续）。
export const TranscriptionProviderType = {
  MOCK: 'mock',
  DINGTALK: 'dingtalk',
  FEISHU: 'feishu',
  ALIYUN: 'aliyun',
  TENCENT: 'tencent',
  MANUAL: 'manual',
  OTHER: 'other',
} as const;
export type TranscriptionProviderType =
  (typeof TranscriptionProviderType)[keyof typeof TranscriptionProviderType];

// 大模型 Provider 可选实现（第一版仅 mock 真正可用，deepseek/qwen 为占位）。
export const LLMProviderType = {
  MOCK: 'mock',
  DEEPSEEK: 'deepseek',
  QWEN: 'qwen',
} as const;
export type LLMProviderType =
  (typeof LLMProviderType)[keyof typeof LLMProviderType];

// 工具方法：列出某枚举的全部合法值（用于校验/文档）。
export function enumValues<T extends Record<string, string>>(e: T): string[] {
  return Object.values(e);
}
