// 大模型 Provider 工厂：根据环境变量 LLM_PROVIDER 选择实现。
// 新增 provider 只需在此登记，业务调用方通过 getLLMProvider() 获取实例，互不耦合。

import type { LLMProvider } from '../types';
import { env } from '../../config/env';
import { LLMProviderType, enumValues } from '../../constants/enums';
import { MockLLMProvider } from './mock.provider';
import { NotImplementedLLMProvider } from './notImplemented.provider';

const VALID = enumValues(LLMProviderType);

export function getLLMProvider(
  providerName: string = env.llm.provider,
): LLMProvider {
  const name = VALID.includes(providerName)
    ? providerName
    : LLMProviderType.MOCK;

  switch (name) {
    case LLMProviderType.MOCK:
      return new MockLLMProvider();
    // deepseek / qwen：保留结构，待接入。
    default:
      return new NotImplementedLLMProvider(name);
  }
}
