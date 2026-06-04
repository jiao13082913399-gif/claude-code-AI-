// 转写 Provider 工厂：根据环境变量 TRANSCRIPTION_PROVIDER 选择实现。
// 新增 provider 只需在此登记，业务调用方通过 getTranscriptionProvider() 获取实例，互不耦合。

import type { TranscriptionProvider } from '../types';
import { env } from '../../config/env';
import { TranscriptionProviderType, enumValues } from '../../constants/enums';
import { MockTranscriptionProvider } from './mock.provider';
import { NotImplementedTranscriptionProvider } from './notImplemented.provider';

const VALID = enumValues(TranscriptionProviderType);

export function getTranscriptionProvider(
  providerName: string = env.transcriptionProvider,
): TranscriptionProvider {
  const name = VALID.includes(providerName)
    ? providerName
    : TranscriptionProviderType.MOCK;

  switch (name) {
    case TranscriptionProviderType.MOCK:
      return new MockTranscriptionProvider();
    // dingtalk / feishu / aliyun / tencent / manual / other：保留结构，待接入。
    default:
      return new NotImplementedTranscriptionProvider(name);
  }
}
