// 生成编排服务：构建 prompt → 选择 provider → 执行生成 → 写入 ai_call_logs（成功/失败均记录）。
// 业务层（AI 生成任务卡）调用本服务，无需关心具体 provider 与 prompt 版本管理。

import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { getLLMProvider } from '../providers/llm';
import { buildPrompt } from '../providers/llm/prompts';
import type { LLMOutput } from '../providers/types';
import { logAiCall } from './aiCallLogger';
import { getPromptVersion } from '../constants/promptVersions';
import {
  AiCallStatus,
  AiCallType,
  GenerationModuleStatus,
  GenerationStatus,
  GenerationFeedbackAction,
  RecordingProcessingStatus,
  GenerationResultType,
} from '../constants/enums';
import {
  DEFAULT_GENERATION_TYPES,
  ON_DEMAND_GENERATION_TYPES,
  GENERATION_TYPE_TITLES,
  REJECT_REASONS,
  requiresHumanConfirmation,
  toGenerationResultDTO,
  type GenerationResultDTO,
  type GenerateDefaultResultsDTO,
  type GenerateOnDemandResultDTO,
  type OnDemandGenerationType,
} from '../types/generation';
import type { AiCallRefs } from './transcription.service';
import {
  writeAuditLog,
  AuditAction,
  AuditTargetType,
  type AuditContext,
} from './audit.service';

export interface GenerateOptions {
  generationType: GenerationResultType;
  transcript: string;
  context?: string;
  modelName?: string;
}

export interface GenerateResult extends LLMOutput {
  promptVersion: string;
}

export async function generateFromTranscript(
  options: GenerateOptions,
  refs: AiCallRefs = {},
): Promise<GenerateResult> {
  const provider = getLLMProvider();
  const promptVersion = getPromptVersion(options.generationType);
  const prompt = buildPrompt(
    options.generationType,
    options.transcript,
    options.context,
  );
  const start = Date.now();

  try {
    const output = await provider.generate({
      prompt,
      context: options.context,
      modelName: options.modelName,
      generationType: options.generationType,
    });
    await logAiCall({
      userId: refs.userId,
      recordingId: refs.recordingId,
      generationResultId: refs.generationResultId,
      callType: AiCallType.GENERATION,
      provider: provider.name,
      modelName: output.modelName,
      promptVersion,
      inputTokens: output.tokens.input,
      outputTokens: output.tokens.output,
      latencyMs: output.latencyMs,
      status: AiCallStatus.SUCCESS,
    });
    return { ...output, promptVersion };
  } catch (err) {
    await logAiCall({
      userId: refs.userId,
      recordingId: refs.recordingId,
      generationResultId: refs.generationResultId,
      callType: AiCallType.GENERATION,
      provider: provider.name,
      modelName: options.modelName ?? 'unknown',
      promptVersion,
      latencyMs: Date.now() - start,
      status: AiCallStatus.FAILED,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

/* ============================================================
 * 默认生成编排 (T07)
 *
 * POST /api/recordings/:id/generate-default-results
 * 录音转写完成后，对 6 个默认模块（总摘要 summary + 5 个业务模块）逐个独立生成：
 *   每模块独立 generation_results 行、独立 module_status，允许部分成功/部分失败。
 * 每次 AI 调用经 generateFromTranscript 写入 ai_call_logs。
 * 全部结束后尝试从内容识别宠主/宠物姓名回写 recordings（识别不到留空，由前端补填）。
 * 整体状态：至少 summary + 一个业务模块成功 → completed；全部失败 → failed。
 * ============================================================ */

/** 取归属当前用户且未软删的录音，否则 404。 */
async function getOwnedRecording(userId: string, id: string) {
  const r = await prisma.recording.findFirst({
    where: { id, userId, deletedAt: null },
  });
  if (!r) throw AppError.notFound('录音不存在');
  return r;
}

/** 读取当前用户的个人 Memory 正文，作为生成上下文（无则返回空串）。 */
async function getUserMemoryContent(userId: string): Promise<string> {
  const memory = await prisma.memory.findFirst({
    where: { userId, scope: 'user', deletedAt: null },
    orderBy: { updatedAt: 'desc' },
  });
  return memory?.content ?? '';
}

/** 判断一个字段值是否「未识别/占位」，用于跳过宠主/宠物姓名回写。 */
function isUnsetName(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  const t = v.trim();
  if (!t) return true;
  if (t.startsWith('（') || t.startsWith('(')) return true;
  return /待补充|待确认|未提及|未知|不详|无$|^无/.test(t);
}

type OwnedRecording = Awaited<ReturnType<typeof getOwnedRecording>>;

/** 组装生成上下文：医生个人 Memory + 录音基础信息（无内容则返回 undefined）。 */
async function buildGenerationContext(
  userId: string,
  recording: OwnedRecording,
): Promise<string | undefined> {
  const memoryContent = await getUserMemoryContent(userId);
  const contextParts: string[] = [];
  if (memoryContent.trim()) {
    contextParts.push(`【医生个人记忆库】\n${memoryContent.trim()}`);
  }
  const baseInfo: string[] = [];
  if (recording.petOwnerName) baseInfo.push(`宠主：${recording.petOwnerName}`);
  if (recording.petName) baseInfo.push(`宠物：${recording.petName}`);
  if (recording.audioDuration) baseInfo.push(`录音时长：${recording.audioDuration} 秒`);
  if (recording.aiDetectedScene) baseInfo.push(`场景：${recording.aiDetectedScene}`);
  if (baseInfo.length) {
    contextParts.push(`【录音基础信息】\n${baseInfo.join('；')}`);
  }
  return contextParts.join('\n\n') || undefined;
}

/** 从 customer_profile 的结构化内容中尝试取宠主/宠物姓名（占位/空则返回 null）。 */
function extractIdentity(content: unknown): {
  ownerName: string | null;
  petName: string | null;
} {
  const obj =
    content && typeof content === 'object'
      ? (content as Record<string, unknown>)
      : {};
  const owner = obj.ownerName;
  const pet = obj.petName;
  return {
    ownerName: isUnsetName(owner) ? null : (owner as string).trim(),
    petName: isUnsetName(pet) ? null : (pet as string).trim(),
  };
}

export async function generateDefaultResults(
  userId: string,
  recordingId: string,
): Promise<GenerateDefaultResultsDTO> {
  const recording = await getOwnedRecording(userId, recordingId);
  const transcript = recording.transcriptText?.trim();
  if (!transcript) {
    throw AppError.badRequest('该录音尚无转写文本，请先完成转写再生成');
  }

  // 重新生成语义：软删此前的默认生成结果，避免详情列表堆叠重复模块。
  await prisma.generationResult.updateMany({
    where: { recordingId, isDefaultGenerated: true, deletedAt: null },
    data: { deletedAt: new Date() },
  });

  // 进入生成态，前端可据此显示进行中。
  await prisma.recording.update({
    where: { id: recording.id },
    data: {
      processingStatus: RecordingProcessingStatus.GENERATING,
      errorMessage: null,
    },
  });

  // 组装生成上下文：个人 Memory + 录音基础信息 + 已知宠主/宠物。
  const context = await buildGenerationContext(userId, recording);

  const results: GenerationResultDTO[] = [];
  const succeededTypes = new Set<string>();
  let customerProfileContent: unknown = null;

  // 逐模块独立生成：单模块失败不影响其余模块。
  for (const resultType of DEFAULT_GENERATION_TYPES) {
    const type = resultType as GenerationResultType;
    // 先建行（generating），使 ai_call_logs.generation_result_id 外键可关联。
    const row = await prisma.generationResult.create({
      data: {
        recordingId: recording.id,
        userId,
        resultType: type,
        title: GENERATION_TYPE_TITLES[type] ?? type,
        moduleStatus: GenerationModuleStatus.GENERATING,
        status: GenerationStatus.DRAFT,
        isDefaultGenerated: true,
      },
    });

    try {
      const output = await generateFromTranscript(
        { generationType: type, transcript, context },
        { userId, recordingId: recording.id, generationResultId: row.id },
      );
      const updated = await prisma.generationResult.update({
        where: { id: row.id },
        data: {
          contentJson: JSON.stringify(output.contentJson),
          contentText: output.contentText,
          moduleStatus: GenerationModuleStatus.COMPLETED,
        },
      });
      succeededTypes.add(type);
      if (type === GenerationResultType.CUSTOMER_PROFILE) {
        customerProfileContent = output.contentJson;
      }
      results.push(toGenerationResultDTO(updated));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const failed = await prisma.generationResult.update({
        where: { id: row.id },
        data: { moduleStatus: GenerationModuleStatus.FAILED },
      });
      results.push(toGenerationResultDTO(failed, message));
    }
  }

  // 从客户画像识别宠主/宠物姓名，仅在录音对应字段为空时回写（识别不到留空）。
  const identity = extractIdentity(customerProfileContent);
  let detectedPetOwnerName: string | null = null;
  let detectedPetName: string | null = null;
  const writeBack: { petOwnerName?: string; petName?: string } = {};
  if (!recording.petOwnerName && identity.ownerName) {
    writeBack.petOwnerName = identity.ownerName;
    detectedPetOwnerName = identity.ownerName;
  }
  if (!recording.petName && identity.petName) {
    writeBack.petName = identity.petName;
    detectedPetName = identity.petName;
  }

  // 整体状态：至少 summary + 一个业务模块成功 → completed；全部失败 → failed；
  // 其余部分成功情形按 MVP 闭环优先置 completed（前端可对失败模块重生成）。
  const summaryOk = succeededTypes.has(GenerationResultType.SUMMARY);
  const businessOk = DEFAULT_GENERATION_TYPES.some(
    (t) => t !== GenerationResultType.SUMMARY && succeededTypes.has(t),
  );
  const anyOk = succeededTypes.size > 0;
  let processingStatus: string;
  let errorMessage: string | null = null;
  if (summaryOk && businessOk) {
    processingStatus = RecordingProcessingStatus.COMPLETED;
  } else if (!anyOk) {
    processingStatus = RecordingProcessingStatus.FAILED;
    errorMessage = '默认生成全部失败，请重试';
  } else {
    processingStatus = RecordingProcessingStatus.COMPLETED;
  }

  await prisma.recording.update({
    where: { id: recording.id },
    data: {
      ...writeBack,
      processingStatus,
      errorMessage,
    },
  });

  return {
    recordingId: recording.id,
    processingStatus,
    detectedPetOwnerName,
    detectedPetName,
    succeededCount: succeededTypes.size,
    totalCount: DEFAULT_GENERATION_TYPES.length,
    results,
  };
}

/* ============================================================
 * 按需（主动）生成编排 (T08)
 *
 * POST /api/recordings/:id/generate-risk-control   → medical_risk_control
 * POST /api/recordings/:id/generate-team-knowledge → team_knowledge
 *
 * 这两个模块默认不生成；用户在前端点击对应 Tab、确认「该内容需主动生成」后才触发。
 * 单模块独立落 generation_results 行，失败仅影响自身、不改动录音整体 processingStatus
 * （即不会回退默认生成已得到的 completed 状态）。支持重复调用重新生成（软删旧行 + version 递增）。
 * ============================================================ */

export async function generateOnDemandResult(
  userId: string,
  recordingId: string,
  resultType: OnDemandGenerationType,
): Promise<GenerateOnDemandResultDTO> {
  if (!ON_DEMAND_GENERATION_TYPES.includes(resultType)) {
    throw AppError.badRequest('该模块不支持按需生成');
  }
  const recording = await getOwnedRecording(userId, recordingId);
  const transcript = recording.transcriptText?.trim();
  if (!transcript) {
    throw AppError.badRequest('该录音尚无转写文本，请先完成转写再生成');
  }

  // 重新生成语义：软删此前同类型的有效结果，并据历史（含软删）行计算下一版本号。
  const prior = await prisma.generationResult.findMany({
    where: { recordingId, resultType },
    select: { id: true, version: true, deletedAt: true },
  });
  const regenerated = prior.some((p) => p.deletedAt === null);
  const nextVersion =
    prior.reduce((max, p) => Math.max(max, p.version), 0) + 1;
  if (regenerated) {
    await prisma.generationResult.updateMany({
      where: { recordingId, resultType, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  const context = await buildGenerationContext(userId, recording);

  // 先建行（generating），使 ai_call_logs.generation_result_id 外键可关联。
  const row = await prisma.generationResult.create({
    data: {
      recordingId: recording.id,
      userId,
      resultType,
      title: GENERATION_TYPE_TITLES[resultType] ?? resultType,
      moduleStatus: GenerationModuleStatus.GENERATING,
      status: GenerationStatus.DRAFT,
      isDefaultGenerated: false,
      version: nextVersion,
    },
  });

  let dto: GenerationResultDTO;
  try {
    const output = await generateFromTranscript(
      { generationType: resultType, transcript, context },
      { userId, recordingId: recording.id, generationResultId: row.id },
    );
    const updated = await prisma.generationResult.update({
      where: { id: row.id },
      data: {
        contentJson: JSON.stringify(output.contentJson),
        contentText: output.contentText,
        moduleStatus: GenerationModuleStatus.COMPLETED,
      },
    });
    dto = toGenerationResultDTO(updated);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const failed = await prisma.generationResult.update({
      where: { id: row.id },
      data: { moduleStatus: GenerationModuleStatus.FAILED },
    });
    dto = toGenerationResultDTO(failed, message);
  }

  return {
    recordingId: recording.id,
    resultType,
    regenerated,
    result: dto,
  };
}

/* ============================================================
 * 生成结果反馈与版本机制 (T09)
 *
 * PUT    /api/generation-results/:id            编辑 content_text / content_json
 * POST   /api/generation-results/:id/save       保存 → status=saved
 * POST   /api/generation-results/:id/adopt      采纳 → status=adopted + feedback(adopt)；
 *                                               医疗类（病历 / 风险）写人工确认标记
 * POST   /api/generation-results/:id/reject     不采纳 → status=rejected + feedback(reject)，reason 必填
 * POST   /api/generation-results/:id/regenerate 重新生成 → 调 LLM、version+1、status=regenerated
 *                                               + feedback(regenerate)（不删除旧反馈）
 *
 * 反馈写入 generation_feedback；多次操作只追加反馈行，绝不删除历史反馈。
 * ============================================================ */

/** 取归属当前用户且未软删的生成结果，否则 404。 */
async function getOwnedGenerationResult(userId: string, id: string) {
  const g = await prisma.generationResult.findFirst({
    where: { id, userId, deletedAt: null },
  });
  if (!g) throw AppError.notFound('生成结果不存在');
  return g;
}

/**
 * GET /api/generation-results/:id：读取单条生成结果完整内容（含结构化 content）。
 * 供前端结果详情页各 Tab 展示与重新生成后刷新使用。归属过滤：他人/不存在 404。
 */
export async function getGenerationResult(
  userId: string,
  id: string,
): Promise<GenerationResultDTO> {
  const g = await getOwnedGenerationResult(userId, id);
  return toGenerationResultDTO(g);
}

/** 守卫：仅当模块内容已生成（completed / regenerated）时才允许编辑 / 保存 / 采纳 / 不采纳。 */
function assertContentReady(moduleStatus: string) {
  const ready: string[] = [
    GenerationModuleStatus.COMPLETED,
    GenerationModuleStatus.REGENERATED,
  ];
  if (!ready.includes(moduleStatus)) {
    throw AppError.badRequest('该模块尚未生成完成，无法操作');
  }
}

export interface EditGenerationResultInput {
  contentText?: unknown;
  contentJson?: unknown;
}

/**
 * 编辑生成结果内容（content_text / content_json）。
 * 至少提供一项；content_json 以序列化字符串入库（SQLite 限制）。状态保持不变（仍为草稿）。
 */
export async function updateGenerationResult(
  userId: string,
  id: string,
  input: EditGenerationResultInput,
): Promise<GenerationResultDTO> {
  const g = await getOwnedGenerationResult(userId, id);
  assertContentReady(g.moduleStatus);

  const data: { contentText?: string; contentJson?: string } = {};
  if (input.contentText !== undefined) {
    if (typeof input.contentText !== 'string') {
      throw AppError.badRequest('contentText 必须为字符串');
    }
    data.contentText = input.contentText;
  }
  if (input.contentJson !== undefined) {
    data.contentJson =
      typeof input.contentJson === 'string'
        ? input.contentJson
        : JSON.stringify(input.contentJson);
  }
  if (data.contentText === undefined && data.contentJson === undefined) {
    throw AppError.badRequest('请至少提供 contentText 或 contentJson');
  }

  const updated = await prisma.generationResult.update({
    where: { id: g.id },
    data,
  });
  return toGenerationResultDTO(updated);
}

/**
 * 保存生成结果 → status=saved。可在保存同时附带内容编辑（contentText / contentJson）。
 */
export async function saveGenerationResult(
  userId: string,
  id: string,
  input: EditGenerationResultInput = {},
): Promise<GenerationResultDTO> {
  const g = await getOwnedGenerationResult(userId, id);
  assertContentReady(g.moduleStatus);

  const data: {
    contentText?: string;
    contentJson?: string;
    status: string;
  } = { status: GenerationStatus.SAVED };
  if (input.contentText !== undefined) {
    if (typeof input.contentText !== 'string') {
      throw AppError.badRequest('contentText 必须为字符串');
    }
    data.contentText = input.contentText;
  }
  if (input.contentJson !== undefined) {
    data.contentJson =
      typeof input.contentJson === 'string'
        ? input.contentJson
        : JSON.stringify(input.contentJson);
  }

  const updated = await prisma.generationResult.update({
    where: { id: g.id },
    data,
  });
  return toGenerationResultDTO(updated);
}

/**
 * 采纳生成结果 → status=adopted，写 generation_feedback(action=adopt)。
 * 医疗类（病历 / 医疗风险防控）同时写入人工确认标记（confirmed_by_user / confirmed_at）。
 */
export async function adoptGenerationResult(
  userId: string,
  id: string,
): Promise<GenerationResultDTO> {
  const g = await getOwnedGenerationResult(userId, id);
  assertContentReady(g.moduleStatus);

  const needsConfirm = requiresHumanConfirmation(g.resultType);
  const updated = await prisma.generationResult.update({
    where: { id: g.id },
    data: {
      status: GenerationStatus.ADOPTED,
      ...(needsConfirm
        ? { confirmedByUser: true, confirmedAt: new Date() }
        : {}),
    },
  });
  await prisma.generationFeedback.create({
    data: {
      generationResultId: g.id,
      userId,
      action: GenerationFeedbackAction.ADOPT,
    },
  });
  return toGenerationResultDTO(updated);
}

export interface RejectGenerationResultInput {
  reason?: unknown;
  customReason?: unknown;
}

/**
 * 不采纳生成结果 → status=rejected，写 generation_feedback(action=reject)。
 * reason 必填且须取自 REJECT_REASONS；customReason 可选（选择「其他」时建议附上）。
 */
export async function rejectGenerationResult(
  userId: string,
  id: string,
  input: RejectGenerationResultInput,
): Promise<GenerationResultDTO> {
  const g = await getOwnedGenerationResult(userId, id);
  assertContentReady(g.moduleStatus);

  const reason =
    typeof input.reason === 'string' ? input.reason.trim() : '';
  if (!reason) {
    throw AppError.badRequest('不采纳必须提交 reason（不采纳原因）');
  }
  if (!(REJECT_REASONS as readonly string[]).includes(reason)) {
    throw AppError.badRequest(
      `reason 取值无效，须为：${REJECT_REASONS.join(' / ')}`,
    );
  }
  const customReason =
    typeof input.customReason === 'string' && input.customReason.trim()
      ? input.customReason.trim()
      : null;

  const updated = await prisma.generationResult.update({
    where: { id: g.id },
    data: { status: GenerationStatus.REJECTED },
  });
  await prisma.generationFeedback.create({
    data: {
      generationResultId: g.id,
      userId,
      action: GenerationFeedbackAction.REJECT,
      reason,
      customReason,
    },
  });
  return toGenerationResultDTO(updated);
}

/**
 * 重新生成单个生成结果（就地更新该行）：
 *   调 LLMProvider → version+1 → status=regenerated、module_status=completed（成功）
 *   写 generation_feedback(action=regenerate)；不删除旧反馈记录。
 *   重新生成后内容变化，重置人工确认标记（需重新确认）。
 *   失败：module_status=failed，随 DTO 返回 errorMessage，version 仍递增、写 feedback。
 */
export async function regenerateGenerationResult(
  userId: string,
  id: string,
  ctx?: AuditContext,
): Promise<GenerationResultDTO> {
  const g = await getOwnedGenerationResult(userId, id);
  const recording = await getOwnedRecording(userId, g.recordingId);
  const transcript = recording.transcriptText?.trim();
  if (!transcript) {
    throw AppError.badRequest('该录音尚无转写文本，无法重新生成');
  }

  // 重新生成会就地覆盖原内容（重要修改），先留存 before 快照供审计回溯。
  const beforeSnapshot = {
    version: g.version,
    status: g.status,
    moduleStatus: g.moduleStatus,
    confirmedByUser: g.confirmedByUser,
    contentText: g.contentText,
    contentJson: g.contentJson,
  };

  const type = g.resultType as GenerationResultType;
  const context = await buildGenerationContext(userId, recording);
  const nextVersion = g.version + 1;

  // 先标记进入重新生成态（version 递增），使 ai_call_logs 可关联本结果。
  await prisma.generationResult.update({
    where: { id: g.id },
    data: {
      version: nextVersion,
      moduleStatus: GenerationModuleStatus.GENERATING,
      confirmedByUser: false,
      confirmedAt: null,
    },
  });

  let dto: GenerationResultDTO;
  try {
    const output = await generateFromTranscript(
      { generationType: type, transcript, context },
      { userId, recordingId: recording.id, generationResultId: g.id },
    );
    const updated = await prisma.generationResult.update({
      where: { id: g.id },
      data: {
        contentJson: JSON.stringify(output.contentJson),
        contentText: output.contentText,
        moduleStatus: GenerationModuleStatus.COMPLETED,
        status: GenerationStatus.REGENERATED,
      },
    });
    dto = toGenerationResultDTO(updated);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const failed = await prisma.generationResult.update({
      where: { id: g.id },
      data: {
        moduleStatus: GenerationModuleStatus.FAILED,
        status: GenerationStatus.REGENERATED,
      },
    });
    dto = toGenerationResultDTO(failed, message);
  }

  // 追加重新生成反馈（不删除旧反馈记录）。
  await prisma.generationFeedback.create({
    data: {
      generationResultId: g.id,
      userId,
      action: GenerationFeedbackAction.REGENERATE,
    },
  });

  // 重要修改写审计：记录覆盖前后内容快照（before/after）。
  await writeAuditLog({
    userId,
    action: AuditAction.UPDATE,
    targetType: AuditTargetType.GENERATION_RESULT,
    targetId: g.id,
    before: beforeSnapshot,
    after: {
      version: dto.version,
      status: dto.status,
      moduleStatus: dto.moduleStatus,
      confirmedByUser: dto.confirmedByUser,
      contentText: dto.contentText,
      contentJson: dto.content,
    },
    ctx,
  });

  return dto;
}
