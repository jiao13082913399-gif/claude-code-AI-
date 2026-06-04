// 转写编排服务：选择 provider → 执行转写 → 写入 ai_call_logs（成功/失败均记录）。
// 业务层（录音任务卡）调用本服务，无需关心具体 provider。

import { getTranscriptionProvider } from '../providers/transcription';
import type { TranscriptionInput, TranscriptionOutput } from '../providers/types';
import { logAiCall } from './aiCallLogger';
import { AiCallStatus, AiCallType } from '../constants/enums';

/** 写日志用的外键引用（调用方传入真实存在的 id；不确定时留空）。 */
export interface AiCallRefs {
  userId?: string;
  recordingId?: string;
  generationResultId?: string;
}

export async function transcribeRecording(
  input: TranscriptionInput,
  refs: AiCallRefs = {},
): Promise<TranscriptionOutput> {
  const provider = getTranscriptionProvider();
  const start = Date.now();

  try {
    const output = await provider.transcribe(input);
    await logAiCall({
      userId: refs.userId,
      recordingId: refs.recordingId,
      generationResultId: refs.generationResultId,
      callType: AiCallType.TRANSCRIPTION,
      provider: provider.name,
      modelName: provider.modelName,
      latencyMs: Date.now() - start,
      status: AiCallStatus.SUCCESS,
    });
    return output;
  } catch (err) {
    await logAiCall({
      userId: refs.userId,
      recordingId: refs.recordingId,
      generationResultId: refs.generationResultId,
      callType: AiCallType.TRANSCRIPTION,
      provider: provider.name,
      modelName: provider.modelName,
      latencyMs: Date.now() - start,
      status: AiCallStatus.FAILED,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}
