import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

/**
 * 为每个请求生成 requestId，写入 res.locals 与响应头 X-Request-Id，
 * 便于统一响应携带与日志/审计链路追踪。
 */
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('X-Request-Id');
  const id = incoming && incoming.trim() !== '' ? incoming : randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}
