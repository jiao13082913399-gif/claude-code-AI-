import { config } from '../config';
import { type ApiResponse, SUCCESS_CODE } from '../types/api';

export interface RequestOptions {
  url: string; // 业务路径，如 /health (会自动拼接 apiPrefix)
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  // 接受任意可序列化对象（含具体 DTO 接口类型，接口无隐式索引签名故不限定 Record）。
  data?: object | undefined;
  header?: Record<string, string>;
}

export class RequestError extends Error {
  code: number;
  requestId?: string;
  constructor(message: string, code: number, requestId?: string) {
    super(message);
    this.name = 'RequestError';
    this.code = code;
    this.requestId = requestId;
  }
}

/** 本地存储 JWT 的键名（登录后写入，请求时自动注入）。 */
export const TOKEN_STORAGE_KEY = 'petai_token';

function getToken(): string {
  try {
    return (uni.getStorageSync(TOKEN_STORAGE_KEY) as string) || '';
  } catch {
    return '';
  }
}

/**
 * 统一请求封装：基于 uni.request，自动拼接 baseUrl + apiPrefix，
 * 自动注入 Authorization: Bearer <token>（若已登录），
 * 解析统一响应结构；code !== 0 时抛出 RequestError。
 */
export function request<T = unknown>(options: RequestOptions): Promise<T> {
  const fullUrl = `${config.apiBaseUrl}${config.apiPrefix}${options.url}`;
  const token = getToken();
  return new Promise<T>((resolve, reject) => {
    uni.request({
      url: fullUrl,
      method: options.method || 'GET',
      data: options.data as Record<string, unknown> | undefined,
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.header || {}),
      },
      success: (res) => {
        const body = res.data as ApiResponse<T>;
        if (res.statusCode >= 200 && res.statusCode < 300 && body && body.code === SUCCESS_CODE) {
          resolve(body.data as T);
        } else {
          reject(
            new RequestError(
              body?.message || `请求失败 (HTTP ${res.statusCode})`,
              body?.code ?? res.statusCode,
              body?.requestId,
            ),
          );
        }
      },
      fail: (err) => {
        reject(new RequestError(err.errMsg || '网络请求失败', -1));
      },
    });
  });
}
