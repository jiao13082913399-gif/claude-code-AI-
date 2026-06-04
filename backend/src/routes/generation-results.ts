import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import { authGuard } from '../middlewares/auth';
import { sendSuccess } from '../utils/response';
import { auditContextFromReq } from '../services/audit.service';
import {
  getGenerationResult,
  updateGenerationResult,
  saveGenerationResult,
  adoptGenerationResult,
  rejectGenerationResult,
  regenerateGenerationResult,
} from '../services/generation.service';

/**
 * 生成结果反馈与版本机制 (T09)
 *
 * 默认 6 模块（T07）与按需 2 模块（T08）共用这组反馈接口：
 *   PUT  /:id           编辑 content_text / content_json
 *   POST /:id/save      保存（status=saved）
 *   POST /:id/adopt     采纳（status=adopted + feedback；医疗类写人工确认）
 *   POST /:id/reject    不采纳（reason 必填 + feedback）
 *   POST /:id/regenerate 重新生成（调 LLM、version+1、status=regenerated + feedback）
 *
 * 所有接口均需鉴权，并以 req.currentUser.id 作归属过滤（他人结果一律 404）。
 */
const router = Router();

router.use(authGuard);

function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

/** GET /api/generation-results/:id：读取单条生成结果完整内容（供详情页各 Tab 展示）。 */
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const result = await getGenerationResult(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { result });
  }),
);

/** PUT /api/generation-results/:id：编辑内容（body JSON: { contentText?, contentJson? }）。 */
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await updateGenerationResult(
      req.currentUser!.id,
      req.params.id,
      { contentText: body.contentText, contentJson: body.contentJson },
    );
    sendSuccess(res, { result }, '已保存编辑内容');
  }),
);

/** POST /api/generation-results/:id/save：保存 → status=saved（可附内容编辑）。 */
router.post(
  '/:id/save',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await saveGenerationResult(
      req.currentUser!.id,
      req.params.id,
      { contentText: body.contentText, contentJson: body.contentJson },
    );
    sendSuccess(res, { result }, '已保存');
  }),
);

/** POST /api/generation-results/:id/adopt：采纳 → status=adopted + feedback(adopt)。 */
router.post(
  '/:id/adopt',
  asyncHandler(async (req, res) => {
    const result = await adoptGenerationResult(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { result }, '已采纳');
  }),
);

/**
 * POST /api/generation-results/:id/reject：不采纳 → status=rejected + feedback(reject)。
 * body JSON: { reason（必填，取自固定选项）, customReason?（可选） }。
 */
router.post(
  '/:id/reject',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await rejectGenerationResult(
      req.currentUser!.id,
      req.params.id,
      { reason: body.reason, customReason: body.customReason },
    );
    sendSuccess(res, { result }, '已记录不采纳');
  }),
);

/**
 * POST /api/generation-results/:id/regenerate：重新生成 → 调 LLM、version+1、
 * status=regenerated + feedback(regenerate)。不删除旧反馈记录。
 */
router.post(
  '/:id/regenerate',
  asyncHandler(async (req, res) => {
    const result = await regenerateGenerationResult(
      req.currentUser!.id,
      req.params.id,
      auditContextFromReq(req),
    );
    sendSuccess(res, { result }, '已重新生成');
  }),
);

export default router;
