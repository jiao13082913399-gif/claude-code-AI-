import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import { authGuard } from '../middlewares/auth';
import { sendSuccess } from '../utils/response';
import {
  createConversation,
  addConversationMessage,
  generateRequirement,
  listRequirements,
  getRequirement,
  updateRequirement,
} from '../services/custom-tool.service';

/**
 * 自建工具 (T17)
 *
 *   POST /api/custom-tools/conversations                       新建需求澄清对话（AI 发出引导语）
 *   POST /api/custom-tools/conversations/:id/message           追加用户消息 + AI 追问
 *   POST /api/custom-tools/conversations/:id/generate-requirement  据对话生成结构化需求文档
 *   GET  /api/custom-tools/requirements                        列出本人需求文档
 *   GET  /api/custom-tools/requirements/:id                    查看单条需求文档（含 markdown）
 *   PUT  /api/custom-tools/requirements/:id                    编辑需求文档
 *
 * 所有接口均需鉴权，并以 req.currentUser.id 作归属过滤（他人资源一律 404）。
 */
const router = Router();

router.use(authGuard);

function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

/** POST /api/custom-tools/conversations */
router.post(
  '/conversations',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const conversation = await createConversation(req.currentUser!.id, body);
    sendSuccess(res, { conversation }, '已创建对话', 201);
  }),
);

/** POST /api/custom-tools/conversations/:id/message */
router.post(
  '/conversations/:id/message',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const conversation = await addConversationMessage(
      req.currentUser!.id,
      req.params.id,
      body,
    );
    sendSuccess(res, { conversation }, 'ok');
  }),
);

/** POST /api/custom-tools/conversations/:id/generate-requirement */
router.post(
  '/conversations/:id/generate-requirement',
  asyncHandler(async (req, res) => {
    const requirement = await generateRequirement(
      req.currentUser!.id,
      req.params.id,
    );
    sendSuccess(res, { requirement }, '已生成需求文档', 201);
  }),
);

/** GET /api/custom-tools/requirements */
router.get(
  '/requirements',
  asyncHandler(async (req, res) => {
    const requirements = await listRequirements(req.currentUser!.id);
    sendSuccess(res, { requirements }, 'ok');
  }),
);

/** GET /api/custom-tools/requirements/:id */
router.get(
  '/requirements/:id',
  asyncHandler(async (req, res) => {
    const requirement = await getRequirement(req.currentUser!.id, req.params.id);
    sendSuccess(res, { requirement }, 'ok');
  }),
);

/** PUT /api/custom-tools/requirements/:id */
router.put(
  '/requirements/:id',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const requirement = await updateRequirement(
      req.currentUser!.id,
      req.params.id,
      body,
    );
    sendSuccess(res, { requirement }, '已保存');
  }),
);

export default router;
