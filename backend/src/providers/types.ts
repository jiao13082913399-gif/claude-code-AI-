// AI 抽象层共享类型契约 (T03)
//
// 定义转写 Provider 与大模型 Provider 的输入/输出与接口，使业务调用方与具体厂商实现解耦：
// 新增/替换 provider 时只实现本文件的接口，业务层无需改动。

import type { GenerationResultType } from '../constants/enums';

// ============================================================
// 转写 Provider
// ============================================================

export interface TranscriptionInput {
  /** 录音逻辑标识（透传给 provider，用于日志/回调关联）。 */
  recordingId: string;
  /** 音频文件路径（本地路径或受控访问 URL）。 */
  audioFilePath: string;
  /** 音频格式，如 mp3 | wav | m4a。 */
  audioFormat?: string;
}

export interface TranscriptionOutput {
  /** 转写正文（必填，mock 也不返回空串）。 */
  transcriptText: string;
  /** 识别到的说话人标签，如 ['医生', '宠物主人']（可选）。 */
  detectedSpeakers?: string[];
  /** 音频时长（秒，可选）。 */
  duration?: number;
}

export interface TranscriptionProvider {
  /** provider 名称，与 TranscriptionProviderType 取值一致。 */
  readonly name: string;
  /** 该 provider 对应的模型/服务标识，写入 ai_call_logs.model_name。 */
  readonly modelName: string;
  transcribe(input: TranscriptionInput): Promise<TranscriptionOutput>;
}

// ============================================================
// 大模型 (LLM) Provider
// ============================================================

export interface LLMInput {
  /** 已构建好的提示词正文。 */
  prompt: string;
  /** 附加上下文（如记忆库内容、历史摘要），可选。 */
  context?: string;
  /** 指定模型名；缺省时由 provider 决定。 */
  modelName?: string;
  /** 生成任务类型，决定结构化输出形态与 prompt 版本。 */
  generationType: GenerationResultType;
}

export interface LLMTokens {
  input: number;
  output: number;
  total: number;
}

export interface LLMOutput {
  /** 结构化结果（对象）。调用方按需 JSON.stringify 落库 content_json。 */
  contentJson: unknown;
  /** 人类可读文本（必填，mock 也不返回空串）。 */
  contentText: string;
  /** token 用量。 */
  tokens: LLMTokens;
  /** 本次调用耗时（毫秒）。 */
  latencyMs: number;
  /** 实际使用的模型名，写入 ai_call_logs.model_name。 */
  modelName: string;
}

export interface LLMProvider {
  /** provider 名称，与 LLMProviderType 取值一致。 */
  readonly name: string;
  generate(input: LLMInput): Promise<LLMOutput>;
}
