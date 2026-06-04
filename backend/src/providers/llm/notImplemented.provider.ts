import type { LLMInput, LLMOutput, LLMProvider } from '../types';
import { AppError } from '../../utils/AppError';
import { ErrorCode } from '../../types/api';

// 占位大模型 provider：保留可替换结构但尚未真正接入（deepseek/qwen）。
// 被调用时抛出明确错误，提示需先完成接入或切回 mock。

export class NotImplementedLLMProvider implements LLMProvider {
  constructor(public readonly name: string) {}

  async generate(_input: LLMInput): Promise<LLMOutput> {
    throw new AppError(
      `大模型 provider "${this.name}" 尚未接入，请完成接入或将 LLM_PROVIDER 设为 mock`,
      ErrorCode.PROVIDER_ERROR,
      502,
    );
  }
}
