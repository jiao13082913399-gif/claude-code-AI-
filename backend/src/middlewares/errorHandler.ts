import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';
import { sendError } from '../utils/response';
import { ErrorCode } from '../types/api';
import { env } from '../config/env';

/**
 * 全局错误处理中间件。务必注册在所有路由与 notFound 之后。
 * 统一把任意抛出的错误转换为标准错误响应格式。
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    sendError(res, err.message, err.code, err.httpStatus, err.details);
    return;
  }

  // 非预期错误：开发环境返回原始信息，生产环境屏蔽细节
  const message =
    err instanceof Error ? err.message : '服务器内部错误';

  // 服务端日志保留完整堆栈
  // eslint-disable-next-line no-console
  console.error('[UnhandledError]', err);

  sendError(
    res,
    env.isProd ? '服务器内部错误' : message,
    ErrorCode.INTERNAL_ERROR,
    500,
    env.isProd ? undefined : err instanceof Error ? { stack: err.stack } : undefined,
  );
}
