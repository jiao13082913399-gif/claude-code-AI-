// AICallLogger：统一把每次转写/生成调用写入 ai_call_logs 表（成功与失败都记录）。
//
// 设计：写日志失败不应中断主流程，故内部捕获异常并仅打印告警。
// recordingId / generationResultId / userId 为外键，调用方须传入真实存在的 id，
// 不确定时留空（undefined），避免外键约束失败。

import { prisma } from '../lib/prisma';
import { AiCallStatus, AiCallType } from '../constants/enums';

export interface AiCallLogInput {
  userId?: string;
  recordingId?: string;
  generationResultId?: string;
  callType: AiCallType;
  provider: string;
  modelName: string;
  promptVersion?: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
  status: AiCallStatus;
  errorMessage?: string;
  estimatedCost?: number;
}

/** 写入一条 AI 调用日志，返回日志 id；写入失败仅告警，不抛出。 */
export async function logAiCall(input: AiCallLogInput): Promise<string | null> {
  try {
    const log = await prisma.aiCallLog.create({
      data: {
        userId: input.userId ?? null,
        recordingId: input.recordingId ?? null,
        generationResultId: input.generationResultId ?? null,
        callType: input.callType,
        provider: input.provider,
        modelName: input.modelName,
        promptVersion: input.promptVersion ?? null,
        inputTokens: input.inputTokens ?? null,
        outputTokens: input.outputTokens ?? null,
        latencyMs: input.latencyMs ?? null,
        status: input.status,
        errorMessage: input.errorMessage ?? null,
        estimatedCost: input.estimatedCost ?? null,
      },
    });
    return log.id;
  } catch (err) {
    // 日志写入失败不阻断主流程。
    console.warn('[aiCallLogger] 写入 ai_call_logs 失败：', err);
    return null;
  }
}
