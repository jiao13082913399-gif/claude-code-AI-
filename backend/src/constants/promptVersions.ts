// 各类生成任务的 Prompt 版本登记表。
//
// 每个 GenerationResultType 对应一个稳定的 prompt_version 标识，写入 ai_call_logs.prompt_version，
// 便于回溯「某条生成结果是用哪一版提示词产出的」。后续迭代提示词时新增 v2-xxx，旧版本保留以便对比。

import { GenerationResultType } from './enums';

export const PROMPT_VERSIONS: Record<GenerationResultType, string> = {
  [GenerationResultType.SUMMARY]: 'v1-summary',
  [GenerationResultType.MEDICAL_RECORD]: 'v1-medical-record',
  [GenerationResultType.COMMUNICATION_REVIEW]: 'v1-communication-review',
  [GenerationResultType.CUSTOMER_PROFILE]: 'v1-customer-profile',
  [GenerationResultType.UPSELL_OPPORTUNITIES]: 'v1-upsell-opportunities',
  [GenerationResultType.SMART_FOLLOWUP]: 'v1-smart-followup',
  [GenerationResultType.MEDICAL_RISK_CONTROL]: 'v1-medical-risk-control',
  [GenerationResultType.TEAM_KNOWLEDGE]: 'v1-team-knowledge',
};

/** 取某类生成任务当前使用的 prompt 版本。 */
export function getPromptVersion(type: GenerationResultType): string {
  return PROMPT_VERSIONS[type] ?? 'v1-unknown';
}
