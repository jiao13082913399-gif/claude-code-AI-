/** 与后端约定一致的统一响应结构 */
export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T | null;
  requestId: string;
  timestamp: number;
}

export const SUCCESS_CODE = 0;
