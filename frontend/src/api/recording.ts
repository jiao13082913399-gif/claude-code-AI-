import { config } from '../config';
import { request, RequestError, TOKEN_STORAGE_KEY } from '../utils/request';
import { type ApiResponse, SUCCESS_CODE } from '../types/api';

/** 录音列表项 DTO（与后端 RecordingListItemDTO 对齐）。 */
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

/** 详情页生成结果精简项（与后端 RecordingGenerationItemDTO 对齐）。 */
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

/** 录音详情 DTO（与后端 RecordingDetailDTO 对齐）。 */
export interface RecordingDetailDTO extends RecordingListItemDTO {
  storeId: string | null;
  transcriptText: string | null;
  generationResults: RecordingGenerationItemDTO[];
}

/** 转写 DTO（与后端 TranscriptDTO 对齐）。 */
export interface TranscriptDTO {
  recordingId: string;
  processingStatus: string;
  transcriptText: string | null;
  errorMessage: string | null;
  hasAudio: boolean;
  hasTranscript: boolean;
  updatedAt: string;
}

export interface UploadRecordingInput {
  /** H5：MediaRecorder 录音得到的 Blob，或 chooseFile 得到的 File 对象。 */
  file?: Blob | File;
  /** 部分端要求传临时文件路径。 */
  filePath?: string;
  /** 上传文件名（含扩展名，须为 mp3/wav/m4a）。 */
  filename: string;
  petOwnerName?: string;
  petName?: string;
  /** 音频时长（秒）。 */
  duration?: number;
}

/** GET /api/recordings：当前用户自己的录音列表。 */
export function listRecordings() {
  return request<{ recordings: RecordingListItemDTO[] }>({
    url: '/recordings',
  });
}

/** GET /api/recordings/:id：录音详情（基础信息 + 转写文本 + 宠主宠物 + 生成结果列表）。 */
export function getRecordingDetail(id: string) {
  return request<{ recording: RecordingDetailDTO }>({
    url: `/recordings/${id}`,
  });
}

/** GET /api/recordings/:id/transcript：读取转写文本与状态。 */
export function getTranscript(id: string) {
  return request<{ transcript: TranscriptDTO }>({
    url: `/recordings/${id}/transcript`,
  });
}

/** PUT /api/recordings/:id/transcript：手动编辑转写文本。 */
export function updateTranscript(id: string, transcriptText: string) {
  return request<{ transcript: TranscriptDTO }>({
    url: `/recordings/${id}/transcript`,
    method: 'PUT',
    data: { transcriptText },
  });
}

/** PUT /api/recordings/:id/binding：更新宠主 / 宠物姓名绑定。 */
export function updateRecordingBinding(
  id: string,
  input: { petOwnerName?: string; petName?: string },
) {
  return request<{ recording: RecordingDetailDTO }>({
    url: `/recordings/${id}/binding`,
    method: 'PUT',
    data: input as Record<string, unknown>,
  });
}

/** POST /api/recordings/:id/transcribe：触发统一转写。 */
export function transcribeRecording(id: string) {
  return request<{ transcript: unknown }>({
    url: `/recordings/${id}/transcribe`,
    method: 'POST',
  });
}

/** POST /api/recordings/:id/generate-default-results：转写后默认生成。 */
export function generateDefaultResults(id: string) {
  return request<unknown>({
    url: `/recordings/${id}/generate-default-results`,
    method: 'POST',
  });
}

/** POST /api/recordings/:id/retry：失败后重试（重置为 uploaded）。 */
export function retryRecording(id: string) {
  return request<{ recording: RecordingListItemDTO }>({
    url: `/recordings/${id}/retry`,
    method: 'POST',
  });
}

function getToken(): string {
  try {
    return (uni.getStorageSync(TOKEN_STORAGE_KEY) as string) || '';
  } catch {
    return '';
  }
}

/**
 * POST /api/recordings/upload（multipart）。
 * 基于 uni.uploadFile：自动注入 token、拼接 baseUrl + apiPrefix，
 * 解析统一响应结构，code !== 0 时抛 RequestError。
 */
export function uploadRecording(
  input: UploadRecordingInput,
): Promise<{ recording: RecordingListItemDTO }> {
  const fullUrl = `${config.apiBaseUrl}${config.apiPrefix}/recordings/upload`;
  const token = getToken();
  const formData: Record<string, string> = {};
  if (input.petOwnerName) formData.petOwnerName = input.petOwnerName;
  if (input.petName) formData.petName = input.petName;
  if (typeof input.duration === 'number' && input.duration > 0) {
    formData.duration = String(Math.round(input.duration));
  }

  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: fullUrl,
      name: 'file',
      // H5 下传 Blob/File 走 file 字段；其余端用 filePath。
      // 运行时 H5 接受 Blob，uni 类型仅声明 File，故此处收窄断言。
      file: input.file as File | undefined,
      filePath: input.filePath,
      // uni 用 filename 决定 multipart 文件名（后端据扩展名校验格式）。
      filename: input.filename,
      formData,
      header: token ? { Authorization: `Bearer ${token}` } : {},
      success: (res) => {
        let body: ApiResponse<{ recording: RecordingListItemDTO }> | undefined;
        try {
          body =
            typeof res.data === 'string'
              ? JSON.parse(res.data)
              : (res.data as ApiResponse<{ recording: RecordingListItemDTO }>);
        } catch {
          body = undefined;
        }
        if (
          res.statusCode >= 200 &&
          res.statusCode < 300 &&
          body &&
          body.code === SUCCESS_CODE &&
          body.data
        ) {
          resolve(body.data);
        } else {
          reject(
            new RequestError(
              body?.message || `上传失败 (HTTP ${res.statusCode})`,
              body?.code ?? res.statusCode,
              body?.requestId,
            ),
          );
        }
      },
      fail: (err) => {
        reject(new RequestError(err.errMsg || '上传请求失败', -1));
      },
    });
  });
}
