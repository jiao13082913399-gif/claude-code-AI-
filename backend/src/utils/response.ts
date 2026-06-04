import type { Response } from 'express';
import { ApiResponse, ErrorCode } from '../types/api';

function requestIdOf(res: Response): string {
  return (res.locals.requestId as string) || '';
}

/** 发送统一成功响应 */
export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'ok',
  httpStatus = 200,
): Response<ApiResponse<T>> {
  const body: ApiResponse<T> = {
    code: ErrorCode.SUCCESS,
    message,
    data,
    requestId: requestIdOf(res),
    timestamp: Date.now(),
  };
  return res.status(httpStatus).json(body);
}

/** 发送统一错误响应 */
export function sendError(
  res: Response,
  message: string,
  code: ErrorCode = ErrorCode.INTERNAL_ERROR,
  httpStatus = 500,
  details?: unknown,
): Response<ApiResponse<null>> {
  const body: ApiResponse<null> & { details?: unknown } = {
    code,
    message,
    data: null,
    requestId: requestIdOf(res),
    timestamp: Date.now(),
  };
  if (details !== undefined) body.details = details;
  return res.status(httpStatus).json(body);
}
