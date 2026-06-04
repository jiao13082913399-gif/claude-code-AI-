import type { GenerationResult } from '@prisma/client';

/**
 * AI 生成结果类型与 DTO (T07)
 *
 * 默认生成（录音转写后一键生成）落库 6 条 generation_results：
 *   summary（总摘要）+ 五个业务模块（medical_record / communication_review /
 *   customer_profile / upsell_opportunities / smart_followup）。
 * medical_risk_control 与 team_knowledge 不在默认生成范围内。
 */

/** 默认生成的 6 个 result_type（顺序即展示顺序：总摘要在前，五个业务模块在后）。 */
export const DEFAULT_GENERATION_TYPES = [
  'summary',
  'medical_record',
  'communication_review',
  'customer_profile',
  'upsell_opportunities',
  'smart_followup',
] as const;
export type DefaultGenerationType = (typeof DEFAULT_GENERATION_TYPES)[number];

/**
 * 按需（主动）生成的 result_type (T08)：医疗风险防控 + 团队经验共享。
 * 默认生成不含这两个模块；用户点击对应 Tab 确认后才单独触发生成，支持重新生成。
 */
export const ON_DEMAND_GENERATION_TYPES = [
  'medical_risk_control',
  'team_knowledge',
] as const;
export type OnDemandGenerationType =
  (typeof ON_DEMAND_GENERATION_TYPES)[number];

/**
 * 必须支持人工确认（confirmed_by_user / confirmed_at）的 result_type (T09)。
 * 病历、医疗风险防控涉及医疗 / 用药判断，采纳时写入人工确认标记；
 * 前端对应页面（medical_record / medical_risk_control）必须展示人工确认提示。
 */
export const CONFIRMATION_REQUIRED_TYPES = [
  'medical_record',
  'medical_risk_control',
] as const;

/** 人工确认提示文案（医疗 / 用药相关内容前端必须展示）。 */
export const HUMAN_CONFIRMATION_NOTICE =
  '本内容涉及医疗 / 用药判断，AI 仅供辅助识别与提醒，须由执业兽医人工确认后方可使用。';

/** 判断某 result_type 是否需要人工确认。 */
export function requiresHumanConfirmation(resultType: string): boolean {
  return (CONFIRMATION_REQUIRED_TYPES as readonly string[]).includes(
    resultType,
  );
}

/**
 * 不采纳（reject）的固定原因选项 (T09)。
 * 提交不采纳时 reason 必填且须取自本列表；选择「其他」时可附 customReason。
 */
export const REJECT_REASONS = [
  '内容不准确',
  '信息不完整',
  '表达不符合医院习惯',
  '医疗判断不可靠',
  '话术不适合客户',
  '格式不符合预期',
  '其他',
] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

/** 各 result_type 的中文标题（写入 generation_results.title，供前端展示）。 */
export const GENERATION_TYPE_TITLES: Record<string, string> = {
  summary: '总摘要',
  medical_record: '电子病历',
  communication_review: '沟通复盘',
  customer_profile: '客户画像',
  upsell_opportunities: '增值机会',
  smart_followup: '智能回访',
  medical_risk_control: '医疗风控',
  team_knowledge: '团队知识',
};

/** 单条生成结果 DTO：含解析后的结构化内容与可展示文本。 */
export interface GenerationResultDTO {
  id: string;
  recordingId: string;
  resultType: string;
  title: string | null;
  /** 解析后的结构化内容（contentJson 反序列化）；解析失败或为空时为 null。 */
  content: unknown;
  /** 人类可读文本。 */
  contentText: string | null;
  moduleStatus: string;
  status: string;
  isDefaultGenerated: boolean;
  version: number;
  confirmedByUser: boolean;
  /** 人工确认时间（未确认为 null）。 */
  confirmedAt: string | null;
  /** 该模块是否需要人工确认（病历 / 医疗风险防控为 true）。 */
  requiresHumanConfirmation: boolean;
  /** 需人工确认时的提示文案（前端必须展示）；不需要时为 null。 */
  humanConfirmationNotice: string | null;
  /** 模块失败时的错误信息（成功时为 null）。 */
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 默认生成接口的返回：各模块结果 + 识别到的宠主/宠物 + 整体处理状态。 */
export interface GenerateDefaultResultsDTO {
  recordingId: string;
  /** 录音整体处理状态：completed（至少总摘要+一个业务模块成功）/ failed（全部失败）/ generating。 */
  processingStatus: string;
  /** 本次识别并回写的宠主姓名（未识别或已有则为 null）。 */
  detectedPetOwnerName: string | null;
  /** 本次识别并回写的宠物姓名（未识别或已有则为 null）。 */
  detectedPetName: string | null;
  /** 成功模块数 / 总模块数，便于前端提示。 */
  succeededCount: number;
  totalCount: number;
  results: GenerationResultDTO[];
}

/**
 * 按需生成接口的返回 (T08)：单个模块结果 + 是否为重新生成 + 当前版本号。
 * 该模块独立于默认生成，失败仅影响自身、不改动录音整体 processingStatus。
 */
export interface GenerateOnDemandResultDTO {
  recordingId: string;
  resultType: string;
  /** 本次是否为重新生成（此前已有同类型结果被软删替换）。 */
  regenerated: boolean;
  result: GenerationResultDTO;
}

/** 把结果错误信息从 contentJson 中剥离不易，单独以入参传入；此处只做基础映射。 */
export function toGenerationResultDTO(
  g: GenerationResult,
  errorMessage: string | null = null,
): GenerationResultDTO {
  let content: unknown = null;
  if (g.contentJson) {
    try {
      content = JSON.parse(g.contentJson);
    } catch {
      content = null;
    }
  }
  return {
    id: g.id,
    recordingId: g.recordingId,
    resultType: g.resultType,
    title: g.title,
    content,
    contentText: g.contentText,
    moduleStatus: g.moduleStatus,
    status: g.status,
    isDefaultGenerated: g.isDefaultGenerated,
    version: g.version,
    confirmedByUser: g.confirmedByUser,
    confirmedAt: g.confirmedAt ? g.confirmedAt.toISOString() : null,
    requiresHumanConfirmation: requiresHumanConfirmation(g.resultType),
    humanConfirmationNotice: requiresHumanConfirmation(g.resultType)
      ? HUMAN_CONFIRMATION_NOTICE
      : null,
    errorMessage,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  };
}
