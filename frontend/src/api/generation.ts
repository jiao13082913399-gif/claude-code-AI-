import { request } from '../utils/request';

/** 单条生成结果 DTO（与后端 GenerationResultDTO 对齐）。 */
export interface GenerationResultDTO {
  id: string;
  recordingId: string;
  resultType: string;
  title: string | null;
  /** 结构化内容（contentJson 反序列化）；为空时为 null。 */
  content: unknown;
  /** 人类可读文本。 */
  contentText: string | null;
  moduleStatus: string;
  status: string;
  isDefaultGenerated: boolean;
  version: number;
  confirmedByUser: boolean;
  confirmedAt: string | null;
  /** 是否需要人工确认（病历 / 医疗风控为 true）。 */
  requiresHumanConfirmation: boolean;
  /** 需人工确认时的提示文案；不需要时为 null。 */
  humanConfirmationNotice: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 不采纳原因固定选项（与后端 REJECT_REASONS 对齐）。 */
export const REJECT_REASONS = [
  '内容不准确',
  '信息不完整',
  '表达不符合医院习惯',
  '医疗判断不可靠',
  '话术不适合客户',
  '格式不符合预期',
  '其他',
] as const;

/** 七大结果模块的中文标题。 */
export const RESULT_TYPE_TITLES: Record<string, string> = {
  summary: '总摘要',
  medical_record: '病历自动生成',
  communication_review: '沟通复盘',
  customer_profile: '客户全景画像',
  upsell_opportunities: '升单机会挖掘',
  smart_followup: '智能回访',
  medical_risk_control: '医疗风险防控',
  team_knowledge: '团队经验共享',
};

/** GET /api/generation-results/:id：读取单条生成结果完整内容。 */
export function getGenerationResult(id: string) {
  return request<{ result: GenerationResultDTO }>({
    url: `/generation-results/${id}`,
  });
}

export interface EditGenerationResultInput {
  contentText?: string;
  contentJson?: unknown;
}

/** PUT /api/generation-results/:id：编辑内容。 */
export function updateGenerationResult(id: string, input: EditGenerationResultInput) {
  return request<{ result: GenerationResultDTO }>({
    url: `/generation-results/${id}`,
    method: 'PUT',
    data: input as Record<string, unknown>,
  });
}

/** POST /api/generation-results/:id/save：保存（status=saved），可附内容编辑。 */
export function saveGenerationResult(id: string, input: EditGenerationResultInput = {}) {
  return request<{ result: GenerationResultDTO }>({
    url: `/generation-results/${id}/save`,
    method: 'POST',
    data: input as Record<string, unknown>,
  });
}

/** POST /api/generation-results/:id/adopt：采纳。 */
export function adoptGenerationResult(id: string) {
  return request<{ result: GenerationResultDTO }>({
    url: `/generation-results/${id}/adopt`,
    method: 'POST',
  });
}

/** POST /api/generation-results/:id/reject：不采纳（reason 必填，取自固定选项）。 */
export function rejectGenerationResult(
  id: string,
  input: { reason: string; customReason?: string },
) {
  return request<{ result: GenerationResultDTO }>({
    url: `/generation-results/${id}/reject`,
    method: 'POST',
    data: input as Record<string, unknown>,
  });
}

/** POST /api/generation-results/:id/regenerate：重新生成（version+1）。 */
export function regenerateGenerationResult(id: string) {
  return request<{ result: GenerationResultDTO }>({
    url: `/generation-results/${id}/regenerate`,
    method: 'POST',
  });
}

/** POST /api/recordings/:id/generate-risk-control：主动生成医疗风险防控。 */
export function generateRiskControl(recordingId: string) {
  return request<{ result: GenerationResultDTO; regenerated: boolean }>({
    url: `/recordings/${recordingId}/generate-risk-control`,
    method: 'POST',
  });
}

/** POST /api/recordings/:id/generate-team-knowledge：主动生成团队经验共享。 */
export function generateTeamKnowledge(recordingId: string) {
  return request<{ result: GenerationResultDTO; regenerated: boolean }>({
    url: `/recordings/${recordingId}/generate-team-knowledge`,
    method: 'POST',
  });
}
