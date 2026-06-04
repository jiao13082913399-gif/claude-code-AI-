import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';
import { verifyToken } from '../utils/jwt';
import { getUserById } from '../services/auth.service';

/** 从 Authorization: Bearer <token> 头提取 token。 */
function extractToken(req: Request): string | null {
  const header = req.header('Authorization') ?? '';
  const [scheme, value] = header.split(' ');
  if (scheme === 'Bearer' && value && value.trim() !== '') {
    return value.trim();
  }
  return null;
}

/**
 * 鉴权中间件：校验 JWT，加载当前用户并挂到 req.currentUser。
 * 未携带 / 无效 / 过期 token 统一返回 401（由 errorHandler 处理）。
 * 后续业务路由用此中间件保护，并据 req.currentUser.id 做数据归属过滤。
 */
export async function authGuard(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw AppError.unauthorized('未登录，请先登录');
    }
    const payload = verifyToken(token);
    req.currentUser = await getUserById(payload.sub);
    next();
  } catch (err) {
    next(err);
  }
}
