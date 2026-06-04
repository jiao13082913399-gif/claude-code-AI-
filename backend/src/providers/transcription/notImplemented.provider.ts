import type {
  TranscriptionInput,
  TranscriptionOutput,
  TranscriptionProvider,
} from '../types';
import { AppError } from '../../utils/AppError';
import { ErrorCode } from '../../types/api';

// 占位转写 provider：保留可替换结构但尚未真正接入（dingtalk/feishu/aliyun/tencent/manual/other）。
// 被调用时抛出明确错误，提示需先完成接入或切回 mock。

export class NotImplementedTranscriptionProvider
  implements TranscriptionProvider
{
  public readonly modelName: string;

  constructor(public readonly name: string) {
    this.modelName = `${name}-not-implemented`;
  }

  async transcribe(_input: TranscriptionInput): Promise<TranscriptionOutput> {
    throw new AppError(
      `转写 provider "${this.name}" 尚未接入，请完成接入或将 TRANSCRIPTION_PROVIDER 设为 mock`,
      ErrorCode.PROVIDER_ERROR,
      502,
    );
  }
}
