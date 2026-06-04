import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';

/** 未匹配任何路由时进入此中间件，交由 errorHandler 统一处理 */
export function notFound(req: Request, _res: Response, next: NextFunction): void {
  next(AppError.notFound(`接口不存在: ${req.method} ${req.originalUrl}`));
}
