import type { Recording, GenerationResult } from '@prisma/client';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

/**
 * 录音相关类型与校验 (T05)
 */

/** 支持的音频格式（小写扩展名）。不支持视频。 */
export const ALLOWED_AUDIO_FORMATS = ['mp3', 'wav', 'm4a'] as const;
export type AudioFormat = (typeof ALLOWED_AUDIO_FORMATS)[number];

/** 各格式可接受的 MIME 类型（不同客户端/系统对 m4a/wav 的 MIME 命名不一致，故多列）。 */
const AUDIO_MIME_WHITELIST: Record<AudioFormat, string[]> = {
  mp3: ['audio/mpeg', 'audio/mp3'],
  wav: ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
  m4a: ['audio/m4a', 'audio/x-m4a', 'audio/mp4', 'audio/aac'],
};

/** 由原始文件名取小写扩展名（无点号）。 */
export function extOf(filename: string): string {
  const i = filename.lastIndexOf('.');
  return i >= 0 ? filename.slice(i + 1).toLowerCase() : '';
}

/**
 * 校验上传文件是否为受支持的音频格式。
 * 规则：扩展名必须在白名单内；MIME 若为 video/* 一律拒绝；MIME 命中对应白名单或为通用 octet-stream 时放行。
 * 命中失败抛 400，错误信息明确指出支持的格式。
 */
export function assertSupportedAudio(filename: string, mimetype: string): AudioFormat {
  const ext = extOf(filename);
  if (mimetype.startsWith('video/')) {
    throw AppError.badRequest('不支持视频文件，仅支持音频：mp3 / wav / m4a');
  }
  if (!(ALLOWED_AUDIO_FORMATS as readonly string[]).includes(ext)) {
    throw AppError.badRequest(
      `不支持的文件格式「${ext || '未知'}」，仅支持 mp3 / wav / m4a`,
    );
  }
  const fmt = ext as AudioFormat;
  const allowedMimes = AUDIO_MIME_WHITELIST[fmt];
  const mimeOk =
    mimetype === '' ||
    mimetype === 'application/octet-stream' ||
    allowedMimes.includes(mimetype.toLowerCase());
  if (!mimeOk) {
    throw AppError.badRequest(
      `文件 MIME「${mimetype}」与扩展名「${ext}」不匹配，仅支持 mp3 / wav / m4a 音频`,
    );
  }
  return fmt;
}

/** 校验客户端上报的时长（秒），超过 MAX_AUDIO_DURATION_SECONDS 抛 400。返回规整后的整数或 undefined。 */
export function assertDurationWithinLimit(
  raw: unknown,
): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  if (Number.isNaN(n) || n < 0) {
    throw AppError.badRequest('音频时长非法');
  }
  const max = env.audio.maxDurationSeconds;
  if (n > max) {
    throw AppError.badRequest(`音频时长超限，最长 ${max} 秒`);
  }
  return Math.round(n);
}

/** 受控音频下载接口路径（受鉴权 + 归属校验），对外永不暴露公开永久 URL 或存储 key。 */
export function audioDownloadPath(recordingId: string): string {
  return `${env.apiPrefix}/recordings/${recordingId}/audio`;
}

/** 列表项 DTO（不含转写全文与生成结果，避免列表过重）。 */
export interface RecordingListItemDTO {
  id: string;
  uploadType: string;
  audioFormat: string | null;
  audioDuration: number | null;
  processingStatus: string;
  aiDetectedScene: string | null;
  petOwnerName: string | null;
  petName: string | null;
  errorMessage: string | null;
  hasAudio: boolean;
  audioDownloadUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 生成结果精简项（详情页用）。 */
export interface RecordingGenerationItemDTO {
  id: string;
  resultType: string;
  title: string | null;
  moduleStatus: string;
  status: string;
  version: number;
  confirmedByUser: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 详情 DTO：基础信息 + 转写文本 + 宠主/宠物绑定 + 生成结果列表。 */
export interface RecordingDetailDTO extends RecordingListItemDTO {
  storeId: string | null;
  transcriptText: string | null;
  generationResults: RecordingGenerationItemDTO[];
}

export function toRecordingListItem(r: Recording): RecordingListItemDTO {
  const hasAudio = !!r.audioUrl;
  return {
    id: r.id,
    uploadType: r.uploadType,
    audioFormat: r.audioFormat,
    audioDuration: r.audioDuration,
    processingStatus: r.processingStatus,
    aiDetectedScene: r.aiDetectedScene,
    petOwnerName: r.petOwnerName,
    petName: r.petName,
    errorMessage: r.errorMessage,
    hasAudio,
    audioDownloadUrl: hasAudio ? audioDownloadPath(r.id) : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function toGenerationItem(g: GenerationResult): RecordingGenerationItemDTO {
  return {
    id: g.id,
    resultType: g.resultType,
    title: g.title,
    moduleStatus: g.moduleStatus,
    status: g.status,
    version: g.version,
    confirmedByUser: g.confirmedByUser,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  };
}

export function toRecordingDetail(
  r: Recording & { generationResults?: GenerationResult[] },
): RecordingDetailDTO {
  return {
    ...toRecordingListItem(r),
    storeId: r.storeId,
    transcriptText: r.transcriptText,
    generationResults: (r.generationResults ?? []).map(toGenerationItem),
  };
}

/** 转写专用 DTO（T06）：供 GET/PUT /transcript 与 transcribe 返回，前端据此读取状态与文本。 */
export interface TranscriptDTO {
  recordingId: string;
  /** 处理状态：uploading|uploaded|transcribing|generating|completed|failed。 */
  processingStatus: string;
  /** 转写正文（未转写或转写失败时为 null）。 */
  transcriptText: string | null;
  /** 转写失败时的错误信息（成功/未失败时为 null）。 */
  errorMessage: string | null;
  /** 是否已绑定音频（无音频不可转写）。 */
  hasAudio: boolean;
  /** 转写文本是否就绪（非空），前端据此判断可否进入生成。 */
  hasTranscript: boolean;
  updatedAt: string;
}

export function toTranscriptDTO(r: Recording): TranscriptDTO {
  const text = r.transcriptText ?? null;
  return {
    recordingId: r.id,
    processingStatus: r.processingStatus,
    transcriptText: text,
    errorMessage: r.errorMessage,
    hasAudio: !!r.audioUrl,
    hasTranscript: !!text && text.trim() !== '',
    updatedAt: r.updatedAt.toISOString(),
  };
}
