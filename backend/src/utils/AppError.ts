import { ErrorCode } from '../types/api';

/**
 * 业务异常基类。抛出后由全局 errorHandler 统一转换为标准错误响应。
 */
export class AppError extends Error {
  /** 业务错误码 */
  public readonly code: ErrorCode;
  /** HTTP 状态码 */
  public readonly httpStatus: number;
  /** 可选附加信息 (如字段校验详情)，不会暴露敏感数据 */
  public readonly details?: unknown;

  constructor(
    message: string,
    code: ErrorCode = ErrorCode.INTERNAL_ERROR,
    httpStatus = 500,
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }

  static badRequest(message = '请求参数错误', details?: unknown) {
    return new AppError(message, ErrorCode.BAD_REQUEST, 400, details);
  }

  static unauthorized(message = '未登录或登录已过期') {
    return new AppError(message, ErrorCode.UNAUTHORIZED, 401);
  }

  static forbidden(message = '无权限访问') {
    return new AppError(message, ErrorCode.FORBIDDEN, 403);
  }

  static notFound(message = '资源不存在') {
    return new AppError(message, ErrorCode.NOT_FOUND, 404);
  }

  static conflict(message = '资源冲突') {
    return new AppError(message, ErrorCode.CONFLICT, 409);
  }

  static validation(message = '数据校验失败', details?: unknown) {
    return new AppError(message, ErrorCode.VALIDATION_ERROR, 422, details);
  }

  static internal(message = '服务器内部错误') {
    return new AppError(message, ErrorCode.INTERNAL_ERROR, 500);
  }
}
