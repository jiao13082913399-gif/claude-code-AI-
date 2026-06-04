import { Router, type Request, type Response, type NextFunction } from 'express';
import { authGuard } from '../middlewares/auth';
import * as memoryService from '../services/memory.service';
import { sendSuccess } from '../utils/response';
import { AppError } from '../utils/AppError';
import type { MemoryInitInput } from '../types/memory';

const router = Router();

// 所有 Memory 接口均需鉴权，并以 req.currentUser.id 作数据归属过滤
router.use(authGuard);

/** 取请求体中的字符串字段（trim 后非空才有效）。 */
function reqStr(body: unknown, key: string): string | undefined {
  if (body && typeof body === 'object' && key in body) {
    const v = (body as Record<string, unknown>)[key];
    if (typeof v === 'string' && v.trim() !== '') return v.trim();
  }
  return undefined;
}

/** 包装 async 路由，统一把异常透传给 errorHandler。 */
function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

/**
 * GET /api/memory
 * 返回当前用户 Memory（可能为 null）+ 待处理建议列表
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await memoryService.getMemory(req.currentUser!.id);
    sendSuccess(res, result);
  }),
);

/**
 * POST /api/memory/init
 * 由初始化字段创建 Memory（已存在则 409）。
 * body: { city?, store?, position?, background?, workScenarios?, commonTasks?, preferences? }
 */
router.post(
  '/init',
  asyncHandler(async (req, res) => {
    const input: MemoryInitInput = {
      city: reqStr(req.body, 'city'),
      store: reqStr(req.body, 'store'),
      position: reqStr(req.body, 'position'),
      background: reqStr(req.body, 'background'),
      workScenarios: reqStr(req.body, 'workScenarios'),
      commonTasks: reqStr(req.body, 'commonTasks'),
      preferences: reqStr(req.body, 'preferences'),
    };
    const memory = await memoryService.initMemory(req.currentUser!.id, input);
    sendSuccess(res, { memory }, 'Memory 已创建');
  }),
);

/**
 * PUT /api/memory
 * 编辑保存 Markdown。body: { content }
 */
router.put(
  '/',
  asyncHandler(async (req, res) => {
    const content = reqStr(req.body, 'content');
    if (!content) {
      throw AppError.badRequest('content 不能为空');
    }
    const memory = await memoryService.updateMemory(req.currentUser!.id, content);
    sendSuccess(res, { memory }, 'Memory 已保存');
  }),
);

/**
 * POST /api/memory/suggestions
 * 依据来源文本判断是否存在长期有效信息，命中才创建 pending 建议；
 * 也可显式传 suggestion 直接建档。body: { text?, suggestion?, reason?, recordingId? }
 */
router.post(
  '/suggestions',
  asyncHandler(async (req, res) => {
    const text = reqStr(req.body, 'text');
    const suggestion = reqStr(req.body, 'suggestion');
    if (!text && !suggestion) {
      throw AppError.badRequest('text 或 suggestion 至少提供一个');
    }
    const result = await memoryService.createSuggestion(req.currentUser!.id, {
      text,
      suggestion,
      reason: reqStr(req.body, 'reason'),
      recordingId: reqStr(req.body, 'recordingId'),
    });
    sendSuccess(res, result, result.created ? '已创建建议' : '未触发更新');
  }),
);

/**
 * POST /api/memory/suggestions/:id/accept
 * 接受建议并写入 Memory
 */
router.post(
  '/suggestions/:id/accept',
  asyncHandler(async (req, res) => {
    const result = await memoryService.acceptSuggestion(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, result, '已接受建议');
  }),
);

/**
 * POST /api/memory/suggestions/:id/reject
 * 拒绝建议
 */
router.post(
  '/suggestions/:id/reject',
  asyncHandler(async (req, res) => {
    const suggestion = await memoryService.rejectSuggestion(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { suggestion }, '已拒绝建议');
  }),
);

export default router;
