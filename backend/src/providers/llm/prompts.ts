// 按生成任务类型构建提示词。各类型对应一段系统指令模板，拼接转写正文与可选上下文。
// 第一版 mock provider 不真正消费 prompt 文本，但业务层照常构建并把 prompt_version 写入日志，
// 接入真实模型时可直接复用本模块。

import { GenerationResultType } from '../../constants/enums';

const TASK_INSTRUCTION: Record<GenerationResultType, string> = {
  [GenerationResultType.SUMMARY]:
    '你是宠物诊疗助手，请基于以下问诊录音转写，输出一段简明的诊疗摘要。',
  [GenerationResultType.MEDICAL_RECORD]:
    '你是宠物诊疗助手，请基于转写整理结构化电子病历（主诉、现病史、检查、初步诊断、处置建议）。所有内容仅供辅助，需医生人工确认。',
  [GenerationResultType.COMMUNICATION_REVIEW]:
    '你是沟通教练，请复盘本次医患沟通，给出做得好的点与可改进点。',
  [GenerationResultType.CUSTOMER_PROFILE]:
    '你是客户运营助手，请基于转写提炼宠物主人与宠物的客户画像。',
  [GenerationResultType.UPSELL_OPPORTUNITIES]:
    '你是服务推荐助手，请基于诊疗内容识别合规的增值服务/商品机会，避免过度推销。',
  [GenerationResultType.SMART_FOLLOWUP]:
    '你是回访助手，请基于诊疗内容生成回访待办与建议回访时间。',
  [GenerationResultType.MEDICAL_RISK_CONTROL]:
    '你是医疗风控助手，请识别本次诊疗中的潜在风险点与合规提示。医疗/用药内容需给出更强提示。',
  [GenerationResultType.TEAM_KNOWLEDGE]:
    '你是知识沉淀助手，请把本次诊疗中可复用的经验整理为团队知识条目。',
};

/** 构建某类生成任务的完整提示词。 */
export function buildPrompt(
  generationType: GenerationResultType,
  transcript: string,
  context?: string,
): string {
  const instruction = TASK_INSTRUCTION[generationType] ?? TASK_INSTRUCTION[GenerationResultType.SUMMARY];
  const parts = [instruction];
  if (context && context.trim()) {
    parts.push(`【参考上下文】\n${context.trim()}`);
  }
  parts.push(`【问诊录音转写】\n${transcript}`);
  return parts.join('\n\n');
}
