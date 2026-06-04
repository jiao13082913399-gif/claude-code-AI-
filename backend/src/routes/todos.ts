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
  createTodo,
  listTodos,
  updateTodo,
  completeTodo,
  deleteTodo,
} from '../services/todo.service';

/**
 * 智能回访待办 (T10)
 *
 *   POST   /api/todos             新建待办（手动 / 智能回访结果转待办）
 *   GET    /api/todos             列出当前用户自己的待办（?status= 可选过滤）
 *   PUT    /api/todos/:id         编辑待办
 *   POST   /api/todos/:id/complete 勾选完成（status=completed）
 *   DELETE /api/todos/:id         删除待办（写 audit_logs）
 *
 * 所有接口均需鉴权，并以 req.currentUser.id 作归属过滤（他人待办一律 404）。
 */
const router = Router();

router.use(authGuard);

function asyncHandler(fn: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

/** POST /api/todos：新建待办。body 含 title 等字段，或 generationResultId（智能回访结果转待办）。 */
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const todo = await createTodo(req.currentUser!.id, body);
    sendSuccess(res, { todo }, '已创建待办', 201);
  }),
);

/** GET /api/todos：仅返回当前用户自己的待办。 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const status =
      typeof req.query.status === 'string' ? req.query.status : undefined;
    const todos = await listTodos(req.currentUser!.id, { status });
    sendSuccess(res, { todos }, 'ok');
  }),
);

/** PUT /api/todos/:id：编辑待办。 */
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const todo = await updateTodo(req.currentUser!.id, req.params.id, body);
    sendSuccess(res, { todo }, '已保存');
  }),
);

/** POST /api/todos/:id/complete：勾选完成。 */
router.post(
  '/:id/complete',
  asyncHandler(async (req, res) => {
    const todo = await completeTodo(req.currentUser!.id, req.params.id);
    sendSuccess(res, { todo }, '已完成');
  }),
);

/** DELETE /api/todos/:id：删除待办（写 audit_logs）。 */
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    await deleteTodo(
      req.currentUser!.id,
      req.params.id,
      auditContextFromReq(req),
    );
    sendSuccess(res, { deleted: true }, '已删除');
  }),
);

export default router;
