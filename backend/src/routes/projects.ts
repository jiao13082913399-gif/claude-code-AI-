import { Router, type Request, type Response } from 'express';
import { authGuard } from '../middlewares/auth';
import { sendSuccess } from '../utils/response';
import {
  listProjects,
  createProject,
  getProject,
  updateProject,
  addProjectItem,
  listProjectItems,
} from '../services/project.service';

/**
 * 项目空间 (T18) — 占位模块的接口预留。
 *
 *   GET  /api/projects             项目列表（占位：空列表）
 *   POST /api/projects             新建项目（占位：不持久化）
 *   GET  /api/projects/:id         项目详情（占位）
 *   PUT  /api/projects/:id         更新项目（占位）
 *   POST /api/projects/:id/items   关联条目（占位）
 *   GET  /api/projects/:id/items   项目条目列表（占位：空列表）
 *
 * 本卡仅预留接口契约，统一返回占位提示，不做真实持久化。
 * 所有接口均需鉴权（authGuard），后续接入真实实现时以 req.currentUser.id 作归属过滤。
 */
const router = Router();

router.use(authGuard);

/** GET /api/projects */
router.get('/', (req: Request, res: Response) => {
  sendSuccess(res, listProjects(req.currentUser!.id), 'ok');
});

/** POST /api/projects */
router.post('/', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  sendSuccess(res, createProject(req.currentUser!.id, body), '接口已预留');
});

/** GET /api/projects/:id */
router.get('/:id', (req: Request, res: Response) => {
  sendSuccess(res, getProject(req.currentUser!.id, req.params.id), 'ok');
});

/** PUT /api/projects/:id */
router.put('/:id', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  sendSuccess(
    res,
    updateProject(req.currentUser!.id, req.params.id, body),
    '接口已预留',
  );
});

/** POST /api/projects/:id/items */
router.post('/:id/items', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  sendSuccess(
    res,
    addProjectItem(req.currentUser!.id, req.params.id, body),
    '接口已预留',
  );
});

/** GET /api/projects/:id/items */
router.get('/:id/items', (req: Request, res: Response) => {
  sendSuccess(res, listProjectItems(req.currentUser!.id, req.params.id), 'ok');
});

export default router;
