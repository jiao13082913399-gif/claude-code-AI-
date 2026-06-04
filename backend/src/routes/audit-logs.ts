import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import { authGuard } from '../middlewares/auth';
import { sendSuccess } from '../utils/response';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';
import { UserRole } from '../constants/enums';
import { listAuditLogs } from '../services/audit.service';

/**
 * 审计日志查询 (T20)
 *
 * GET /api/audit-logs：查询删除 / 重要修改等敏感写操作留痕（含 before/after 快照）。
 *
 * 访问控制：仅「管理员（role=admin）」或「开发环境（NODE_ENV !== production）」可访问。
 * 第一版尚未建设管理员后台，本接口不向普通前端暴露（无前端入口），
 * 仅供管理员账号或开发期排查使用。
 * TODO（后续任务卡）：建设管理员审计后台页面 + 分页 / 时间范围 / 操作人筛选 + 导出留痕。
 */
const router = Router();

router.use(authGuard);

/** 仅管理员或开发环境放行；否则 403，避免普通用户读取全量审计数据。 */
function adminOrDevGuard(req: Request, _res: Response, next: NextFunction) {
  const isAdmin = req.currentUser?.role === UserRole.ADMIN;
  if (isAdmin || !env.isProd) {
    next();
    return;
  }
  next(AppError.forbidden('仅管理员可访问审计日志'));
}

router.get(
  '/',
  adminOrDevGuard,
  (req: Request, res: Response, next: NextFunction) => {
    const q = req.query as Record<string, string | undefined>;
    listAuditLogs({
      targetType: q.targetType,
      targetId: q.targetId,
      action: q.action,
      limit: q.limit ? Number(q.limit) : undefined,
    })
      .then((logs) => sendSuccess(res, { logs }))
      .catch(next);
  },
);

export default router;
