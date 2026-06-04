import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { ErrorCode } from '../types/api';
import { getStorageProvider } from '../providers/storage';
import {
  RecordingProcessingStatus,
  RecordingUploadType,
} from '../constants/enums';
import {
  assertSupportedAudio,
  assertDurationWithinLimit,
  toRecordingListItem,
  toRecordingDetail,
  toTranscriptDTO,
  type RecordingListItemDTO,
  type RecordingDetailDTO,
  type TranscriptDTO,
  type AudioFormat,
} from '../types/recording';
import { transcribeRecording } from './transcription.service';
import {
  writeAuditLog,
  AuditAction,
  AuditTargetType,
  type AuditContext,
} from './audit.service';

/**
 * 录音 / 上传音频业务逻辑 (T05)
 *
 * 数据归属：所有读写均以 userId 过滤，普通用户只能访问自己的录音。
 * 软删：deletedAt 标记，并写 audit_logs。
 * 状态流转：uploading（录制中/待传）→ uploaded（音频就绪，待转写）。
 *   后续转写 / 生成任务卡再推进 transcribing / generating / completed / failed。
 * 音频访问：audioUrl 存「受控 storageKey」，对外只暴露受鉴权下载接口，绝不返回公开 URL。
 */

interface UploadedFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

interface RecordingMeta {
  petOwnerName?: string;
  petName?: string;
  duration?: unknown;
}

/** 取归属当前用户且未软删的录音，否则 404（不泄露他人录音是否存在）。 */
async function getOwnedRecording(userId: string, id: string) {
  const r = await prisma.recording.findFirst({
    where: { id, userId, deletedAt: null },
  });
  if (!r) {
    throw AppError.notFound('录音不存在');
  }
  return r;
}

/**
 * POST /api/recordings/upload
 * 一次性上传音频文件并创建录音记录（uploadType=upload，状态直接到 uploaded）。
 */
export async function uploadRecording(
  userId: string,
  storeId: string | null,
  file: UploadedFile,
  meta: RecordingMeta,
): Promise<RecordingDetailDTO> {
  const fmt: AudioFormat = assertSupportedAudio(file.originalname, file.mimetype);
  const duration = assertDurationWithinLimit(meta.duration);

  const saved = await getStorageProvider().save(file.buffer, fmt, userId);

  const recording = await prisma.recording.create({
    data: {
      userId,
      storeId,
      audioUrl: saved.storageKey,
      audioFormat: fmt,
      audioDuration: duration ?? null,
      uploadType: RecordingUploadType.UPLOAD,
      processingStatus: RecordingProcessingStatus.UPLOADED,
      petOwnerName: meta.petOwnerName ?? null,
      petName: meta.petName ?? null,
    },
    include: { generationResults: false },
  });

  return toRecordingDetail(recording);
}

/**
 * POST /api/recordings/start
 * 开始一次录制：先建占位记录（状态 uploading，暂无音频），返回 id 供 finish 回填。
 */
export async function startRecording(
  userId: string,
  storeId: string | null,
  meta: RecordingMeta,
): Promise<RecordingDetailDTO> {
  const recording = await prisma.recording.create({
    data: {
      userId,
      storeId,
      audioUrl: '',
      uploadType: RecordingUploadType.RECORD,
      processingStatus: RecordingProcessingStatus.UPLOADING,
      petOwnerName: meta.petOwnerName ?? null,
      petName: meta.petName ?? null,
    },
  });
  return toRecordingDetail(recording);
}

/**
 * POST /api/recordings/finish
 * 录制结束：把音频回填到已 start 的记录，状态 uploading → uploaded。
 * 要求记录归属当前用户、处于 uploading、且尚未绑定音频。
 */
export async function finishRecording(
  userId: string,
  recordingId: string,
  file: UploadedFile,
  meta: RecordingMeta,
): Promise<RecordingDetailDTO> {
  const existing = await getOwnedRecording(userId, recordingId);
  if (existing.processingStatus !== RecordingProcessingStatus.UPLOADING) {
    throw AppError.conflict('该录音已结束或正在处理，无法重复结束');
  }
  if (existing.audioUrl) {
    throw AppError.conflict('该录音已绑定音频');
  }

  const fmt: AudioFormat = assertSupportedAudio(file.originalname, file.mimetype);
  const duration = assertDurationWithinLimit(meta.duration);

  const saved = await getStorageProvider().save(file.buffer, fmt, userId);

  const updated = await prisma.recording.update({
    where: { id: existing.id },
    data: {
      audioUrl: saved.storageKey,
      audioFormat: fmt,
      audioDuration: duration ?? existing.audioDuration,
      processingStatus: RecordingProcessingStatus.UPLOADED,
      petOwnerName: meta.petOwnerName ?? existing.petOwnerName,
      petName: meta.petName ?? existing.petName,
    },
  });

  return toRecordingDetail(updated);
}

/** GET /api/recordings：仅返回当前用户自己的、未软删的录音列表。 */
export async function listRecordings(
  userId: string,
): Promise<RecordingListItemDTO[]> {
  const rows = await prisma.recording.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(toRecordingListItem);
}

/**
 * GET /api/recordings/:id：详情，含转写文本、宠主/宠物绑定、生成结果列表。
 * 仅归属当前用户可见，否则 404。
 */
export async function getRecordingDetail(
  userId: string,
  id: string,
): Promise<RecordingDetailDTO> {
  const r = await prisma.recording.findFirst({
    where: { id, userId, deletedAt: null },
    include: {
      generationResults: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!r) {
    throw AppError.notFound('录音不存在');
  }
  return toRecordingDetail(r);
}

/**
 * PUT /api/recordings/:id/binding：更新宠主 / 宠物姓名绑定（详情页可编辑保存）。
 * 至少提供一项；空字符串视为清空（置 null）。归属过滤：他人/不存在 404。
 */
export async function updateRecordingBinding(
  userId: string,
  id: string,
  input: { petOwnerName?: unknown; petName?: unknown },
): Promise<RecordingDetailDTO> {
  const existing = await getOwnedRecording(userId, id);

  const data: { petOwnerName?: string | null; petName?: string | null } = {};
  const normalize = (v: unknown): string | null => {
    if (typeof v !== 'string') {
      throw AppError.badRequest('姓名必须为字符串');
    }
    const t = v.trim();
    return t.length ? t : null;
  };
  if (input.petOwnerName !== undefined) {
    data.petOwnerName = normalize(input.petOwnerName);
  }
  if (input.petName !== undefined) {
    data.petName = normalize(input.petName);
  }
  if (data.petOwnerName === undefined && data.petName === undefined) {
    throw AppError.badRequest('请至少提供 petOwnerName 或 petName');
  }

  const updated = await prisma.recording.update({
    where: { id: existing.id },
    data,
    include: {
      generationResults: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  return toRecordingDetail(updated);
}

/**
 * DELETE /api/recordings/:id：软删除（写 deletedAt），并记 audit_logs。
 * 不物理删除音频文件（保留以便审计/恢复）。
 */
export async function softDeleteRecording(
  userId: string,
  id: string,
  ctx: AuditContext,
): Promise<{ id: string }> {
  const existing = await getOwnedRecording(userId, id);

  const deleted = await prisma.recording.update({
    where: { id: existing.id },
    data: { deletedAt: new Date() },
  });

  await writeAuditLog({
    userId,
    action: AuditAction.DELETE,
    targetType: AuditTargetType.RECORDING,
    targetId: existing.id,
    before: {
      processingStatus: existing.processingStatus,
      deletedAt: existing.deletedAt,
    },
    after: { deletedAt: deleted.deletedAt },
    ctx,
  });

  return { id: existing.id };
}

/**
 * POST /api/recordings/:id/retry：重试处理。
 * 仅当记录已绑定音频且当前为 failed（或卡在 uploaded）时，重置为 uploaded 并清错误信息，
 * 供后续转写 / 生成流程重新拾取。
 */
export async function retryRecording(
  userId: string,
  id: string,
): Promise<RecordingDetailDTO> {
  const existing = await getOwnedRecording(userId, id);
  if (!existing.audioUrl) {
    throw AppError.badRequest('该录音尚未绑定音频，无法重试');
  }
  const retryable: string[] = [
    RecordingProcessingStatus.FAILED,
    RecordingProcessingStatus.UPLOADED,
    RecordingProcessingStatus.TRANSCRIBING,
    RecordingProcessingStatus.GENERATING,
  ];
  if (!retryable.includes(existing.processingStatus)) {
    throw AppError.conflict(
      `当前状态「${existing.processingStatus}」无需重试`,
    );
  }

  const updated = await prisma.recording.update({
    where: { id: existing.id },
    data: {
      processingStatus: RecordingProcessingStatus.UPLOADED,
      errorMessage: null,
    },
  });
  return toRecordingDetail(updated);
}

/**
 * 取受控音频，用于受鉴权的下载接口。
 * 校验归属（仅本人）+ 软删 + 音频存在，返回二进制流与格式。
 */
export async function getRecordingAudio(
  userId: string,
  id: string,
): Promise<{ buffer: Buffer; format: string; recordingId: string }> {
  const r = await getOwnedRecording(userId, id);
  if (!r.audioUrl) {
    throw AppError.notFound('该录音暂无音频');
  }
  const storage = getStorageProvider();
  if (!(await storage.exists(r.audioUrl))) {
    throw AppError.notFound('音频文件丢失');
  }
  const buffer = await storage.read(r.audioUrl);
  return { buffer, format: r.audioFormat ?? 'mp3', recordingId: r.id };
}

/* ============================================================
 * 语音转写流程 (T06)
 *
 * 第一版不做实时转写：录音上传完成后由前端显式触发统一转写。
 * 状态流转：uploaded（待转写）→ transcribing（转写中）→ uploaded（转写就绪、可生成）/ failed（失败）。
 *   说明：当前枚举无独立「已转写」态，按任务卡约定成功后回到可生成态 uploaded；
 *   是否已转写由 transcriptText 是否非空判别（见 toTranscriptDTO.hasTranscript）。
 * 失败：保留已上传音频，记 errorMessage，允许再次触发转写（重试）。
 * 转写调用经 transcribeRecording 编排，成功/失败均写 ai_call_logs。
 * ============================================================ */

/**
 * POST /api/recordings/:id/transcribe
 * 触发统一转写：置 transcribing → 调 TranscriptionProvider → 成功写 transcriptText 并回到 uploaded；
 * 失败置 failed 并写 errorMessage（保留音频，可重试）。
 */
export async function startTranscription(
  userId: string,
  id: string,
): Promise<TranscriptDTO> {
  const existing = await getOwnedRecording(userId, id);
  if (!existing.audioUrl) {
    throw AppError.badRequest('该录音尚未绑定音频，无法转写');
  }
  if (existing.processingStatus === RecordingProcessingStatus.TRANSCRIBING) {
    throw AppError.conflict('该录音正在转写中，请稍候');
  }

  // 置「转写中」并清除上次错误，前端可据此显示进行态。
  await prisma.recording.update({
    where: { id: existing.id },
    data: {
      processingStatus: RecordingProcessingStatus.TRANSCRIBING,
      errorMessage: null,
    },
  });

  try {
    // audioFilePath 传受控 storageKey；mock 不依赖它，真实 ASR provider 接入时再经存储 provider 解析为本地路径/签名 URL。
    const output = await transcribeRecording(
      {
        recordingId: existing.id,
        audioFilePath: existing.audioUrl,
        audioFormat: existing.audioFormat ?? undefined,
      },
      { userId, recordingId: existing.id },
    );

    const updated = await prisma.recording.update({
      where: { id: existing.id },
      data: {
        transcriptText: output.transcriptText,
        audioDuration: existing.audioDuration ?? output.duration ?? null,
        processingStatus: RecordingProcessingStatus.UPLOADED,
        errorMessage: null,
      },
    });
    return toTranscriptDTO(updated);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // 保留已上传音频，仅置失败态并记录错误，允许重新触发转写。
    await prisma.recording.update({
      where: { id: existing.id },
      data: {
        processingStatus: RecordingProcessingStatus.FAILED,
        errorMessage: message,
      },
    });
    throw new AppError(`转写失败：${message}`, ErrorCode.PROVIDER_ERROR, 502);
  }
}

/** GET /api/recordings/:id/transcript：读取转写文本与状态（前端轮询/展示用）。 */
export async function getTranscript(
  userId: string,
  id: string,
): Promise<TranscriptDTO> {
  const r = await getOwnedRecording(userId, id);
  return toTranscriptDTO(r);
}

/**
 * PUT /api/recordings/:id/transcript
 * 用户手动编辑转写文本。转写中禁止编辑（避免与异步结果竞争）；
 * 若此前为 failed，提交手动文本后视为已恢复，回到可生成态 uploaded 并清错误。
 */
export async function updateTranscript(
  userId: string,
  id: string,
  rawText: unknown,
): Promise<TranscriptDTO> {
  if (typeof rawText !== 'string' || rawText.trim() === '') {
    throw AppError.badRequest('转写文本不能为空');
  }
  const existing = await getOwnedRecording(userId, id);
  if (existing.processingStatus === RecordingProcessingStatus.TRANSCRIBING) {
    throw AppError.conflict('该录音正在转写中，暂不能编辑文本');
  }

  const nextStatus =
    existing.processingStatus === RecordingProcessingStatus.FAILED
      ? RecordingProcessingStatus.UPLOADED
      : existing.processingStatus;

  const updated = await prisma.recording.update({
    where: { id: existing.id },
    data: {
      transcriptText: rawText.trim(),
      processingStatus: nextStatus,
      errorMessage:
        nextStatus === RecordingProcessingStatus.UPLOADED
          ? null
          : existing.errorMessage,
    },
  });
  return toTranscriptDTO(updated);
}
