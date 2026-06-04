import type {
  TranscriptionInput,
  TranscriptionOutput,
  TranscriptionProvider,
} from '../types';
import { TranscriptionProviderType } from '../../constants/enums';

// Mock 转写 provider：不调用任何真实语音服务，返回一段结构合理的宠物诊疗对话转写，
// 便于前端在没有真实 ASR key 的情况下联调完整闭环。绝不返回空字符串。

const MOCK_TRANSCRIPT = [
  '医生：您好，今天带毛孩子过来主要是哪里不舒服？',
  '宠物主人：这几天它一直拉肚子，精神也不太好，食欲下降了。',
  '医生：大概持续几天了？有没有呕吐？最近有没有换粮或者吃过别的东西？',
  '宠物主人：差不多三天了，吐过一次，前几天换了新狗粮。',
  '医生：好的，我先做个基础检查，体温有点偏高。初步判断可能是换粮引起的肠胃应激，先开点益生菌和止泻的药，注意清淡饮食。',
  '宠物主人：好的，那需要忌口什么吗？',
  '医生：这两天先喂处方肠胃粮，别给零食。如果三天后还没好转，或者出现持续呕吐、便血，请马上回来复诊。',
].join('\n');

export class MockTranscriptionProvider implements TranscriptionProvider {
  public readonly name = TranscriptionProviderType.MOCK;
  public readonly modelName = 'mock-asr-v1';

  async transcribe(_input: TranscriptionInput): Promise<TranscriptionOutput> {
    // 模拟网络/识别耗时，便于观察 latency 写入。
    await new Promise((r) => setTimeout(r, 30));
    return {
      transcriptText: MOCK_TRANSCRIPT,
      detectedSpeakers: ['医生', '宠物主人'],
      duration: 92,
    };
  }
}
