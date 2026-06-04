/**
 * 统一 API 响应结构
 * 成功: { code: 0, data, message, requestId, timestamp }
 * 失败: { code: <非0>, data: null, message, requestId, timestamp }
 */
export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T | null;
  requestId: string;
  timestamp: number;
}

/** 业务错误码 (0 表示成功) */
export enum ErrorCode {
  SUCCESS = 0,
  // 通用
  BAD_REQUEST = 40000,
  UNAUTHORIZED = 40100,
  FORBIDDEN = 40300,
  NOT_FOUND = 40400,
  METHOD_NOT_ALLOWED = 40500,
  CONFLICT = 40900,
  VALIDATION_ERROR = 42200,
  RATE_LIMITED = 42900,
  // 服务端
  INTERNAL_ERROR = 50000,
  PROVIDER_ERROR = 50200,
  TIMEOUT = 50400,
}
