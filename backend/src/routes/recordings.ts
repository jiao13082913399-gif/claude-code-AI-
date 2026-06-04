import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import multer, { MulterError } from 'multer';
import { authGuard } from '../middlewares/auth';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';
import { auditContextFromReq } from '../services/audit.service';
import * as recordingService from '../services/recording.service';
import {
  generateDefaultResults,
  generateOnDemandResult,
} from '../services/generation.service';
import { GenerationResultType } from '../constants/enums';

const router = Router();

// 所有录音接口均需鉴权，并以 req.currentUser.id 作数据归属过滤。
router.use(authGuard);

/** 内存存储 + 体积限制（超限由 multer 抛 LIMIT_FILE_SIZE，下方映射为明确错误）。 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.audio.maxSizeMb * 1024 * 1024, files: 1 },
});

/** 包装 multer 单文件中间件，把 multer 错误转为统一 AppError（如超限）。 */
function singleAudio(field: string) {
  const mw = upload.single(field);
  return (req: Request, res: Response, next: NextFunction) => {
    mw(req, res, (err: unknown) => {
      if (err instanceof MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            AppError.badRequest(
              `音频文件超过大小上限 ${env.audio.maxSizeMb}MB`,
            ),
          );
        }
        return next(AppError.badRequest(`文件上传失败：${err.message}`));
      }
      if (err) return next(err);
      next();
    });
  };
}

function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

/** 取 multipart/form-data 中的字符串字段（trim 后非空才有效）。 */
function field(req: Request, key: string): string | undefined {
  const v = (req.body as Record<string, unknown> | undefined)?.[key];
  if (typeof v === 'string' && v.trim() !== '') return v.trim();
  return undefined;
}

/** 校验请求确实带了音频文件，否则 400。 */
function requireFile(req: Request) {
  if (!req.file) {
    throw AppError.badRequest('未检测到音频文件，请通过表单字段 file 上传');
  }
  return req.file;
}

/**
 * POST /api/recordings/upload
 * 一次性上传音频（multipart: file + 可选 petOwnerName/petName/duration）。
 */
router.post(
  '/upload',
  singleAudio('file'),
  asyncHandler(async (req, res) => {
    const file = requireFile(req);
    const detail = await recordingService.uploadRecording(
      req.currentUser!.id,
      req.currentUser!.currentStoreId,
      {
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype,
      },
      {
        petOwnerName: field(req, 'petOwnerName'),
        petName: field(req, 'petName'),
        duration: field(req, 'duration'),
      },
    );
    sendSuccess(res, { recording: detail }, '上传成功', 201);
  }),
);

/**
 * POST /api/recordings/start
 * 开始录制：建占位记录（uploading），返回 id。body(JSON): { petOwnerName?, petName? }
 */
router.post(
  '/start',
  asyncHandler(async (req, res) => {
    const detail = await recordingService.startRecording(
      req.currentUser!.id,
      req.currentUser!.currentStoreId,
      {
        petOwnerName: field(req, 'petOwnerName'),
        petName: field(req, 'petName'),
      },
    );
    sendSuccess(res, { recording: detail }, '已开始录制', 201);
  }),
);

/**
 * POST /api/recordings/finish
 * 结束录制：回填音频到已 start 的记录（multipart: recordingId + file + 可选 duration）。
 */
router.post(
  '/finish',
  singleAudio('file'),
  asyncHandler(async (req, res) => {
    const recordingId = field(req, 'recordingId');
    if (!recordingId) {
      throw AppError.badRequest('recordingId 不能为空');
    }
    const file = requireFile(req);
    const detail = await recordingService.finishRecording(
      req.currentUser!.id,
      recordingId,
      {
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype,
      },
      {
        petOwnerName: field(req, 'petOwnerName'),
        petName: field(req, 'petName'),
        duration: field(req, 'duration'),
      },
    );
    sendSuccess(res, { recording: detail }, '录制已完成');
  }),
);

/** GET /api/recordings：当前用户自己的录音列表。 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const recordings = await recordingService.listRecordings(
      req.currentUser!.id,
    );
    sendSuccess(res, { recordings });
  }),
);

/**
 * GET /api/recordings/:id/audio
 * 受控音频下载（受鉴权 + 归属校验）。注意须置于 /:id 之前以免被其吞掉。
 */
router.get(
  '/:id/audio',
  asyncHandler(async (req, res) => {
    const { buffer, format } = await recordingService.getRecordingAudio(
      req.currentUser!.id,
      req.params.id,
    );
    const mimeByFormat: Record<string, string> = {
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/mp4',
    };
    res.set('Content-Type', mimeByFormat[format] ?? 'application/octet-stream');
    res.set('Content-Disposition', `attachment; filename="${req.params.id}.${format}"`);
    res.set('Cache-Control', 'private, no-store');
    res.send(buffer);
  }),
);

/**
 * POST /api/recordings/:id/transcribe
 * 触发统一转写（非实时）：uploaded → transcribing → uploaded/failed。
 */
router.post(
  '/:id/transcribe',
  asyncHandler(async (req, res) => {
    const transcript = await recordingService.startTranscription(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { transcript }, '转写完成');
  }),
);

/** GET /api/recordings/:id/transcript：读取转写文本与状态。 */
router.get(
  '/:id/transcript',
  asyncHandler(async (req, res) => {
    const transcript = await recordingService.getTranscript(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { transcript });
  }),
);

/** PUT /api/recordings/:id/transcript：手动编辑转写文本（body JSON: { transcriptText }）。 */
router.put(
  '/:id/transcript',
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const transcript = await recordingService.updateTranscript(
      req.currentUser!.id,
      req.params.id,
      body?.transcriptText,
    );
    sendSuccess(res, { transcript }, '转写文本已保存');
  }),
);

/** PUT /api/recordings/:id/binding：更新宠主 / 宠物姓名绑定（body JSON: { petOwnerName?, petName? }）。 */
router.put(
  '/:id/binding',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const recording = await recordingService.updateRecordingBinding(
      req.currentUser!.id,
      req.params.id,
      { petOwnerName: body.petOwnerName, petName: body.petName },
    );
    sendSuccess(res, { recording }, '已保存宠主 / 宠物信息');
  }),
);

/**
 * POST /api/recordings/:id/generate-default-results
 * 默认 AI 生成：转写完成后一键生成总摘要 + 5 个业务模块（共 6 条 generation_results）。
 * 每模块独立状态、允许部分成功；并尝试识别宠主/宠物姓名回写录音。
 */
router.post(
  '/:id/generate-default-results',
  asyncHandler(async (req, res) => {
    const result = await generateDefaultResults(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, result, '默认生成完成');
  }),
);

/**
 * POST /api/recordings/:id/generate-risk-control
 * 主动生成「医疗风险防控」（非默认）：用户点击 Tab 确认后触发，支持重新生成。
 * 安全：结果为 AI 辅助识别与提醒，须经执业兽医人工确认，前端必须展示人工确认提示。
 */
router.post(
  '/:id/generate-risk-control',
  asyncHandler(async (req, res) => {
    const result = await generateOnDemandResult(
      req.currentUser!.id,
      req.params.id,
      GenerationResultType.MEDICAL_RISK_CONTROL,
    );
    sendSuccess(res, result, '医疗风险防控生成完成（须人工确认）');
  }),
);

/**
 * POST /api/recordings/:id/generate-team-knowledge
 * 主动生成「团队经验共享」（非默认）：用户点击 Tab 确认后触发，支持重新生成。
 */
router.post(
  '/:id/generate-team-knowledge',
  asyncHandler(async (req, res) => {
    const result = await generateOnDemandResult(
      req.currentUser!.id,
      req.params.id,
      GenerationResultType.TEAM_KNOWLEDGE,
    );
    sendSuccess(res, result, '团队经验共享生成完成');
  }),
);

/** GET /api/recordings/:id：详情（转写文本 + 宠主/宠物 + 生成结果列表）。 */
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const recording = await recordingService.getRecordingDetail(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { recording });
  }),
);

/** DELETE /api/recordings/:id：软删除 + 写 audit_logs。 */
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const result = await recordingService.softDeleteRecording(
      req.currentUser!.id,
      req.params.id,
      auditContextFromReq(req),
    );
    sendSuccess(res, result, '录音已删除');
  }),
);

/** POST /api/recordings/:id/retry：重试处理（重置为 uploaded）。 */
router.post(
  '/:id/retry',
  asyncHandler(async (req, res) => {
    const recording = await recordingService.retryRecording(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { recording }, '已重新排队处理');
  }),
);

export default router;
