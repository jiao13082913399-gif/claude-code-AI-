// 统一异常处理工具 (T20)
//
// 把后端 / 网络错误归一化为面向用户的明确提示，并区分「登录过期」与「网络中断」。
// 各面板统一引用，避免直接展示底层 errMsg（如 "request:fail"）。

import { RequestError } from './request';

/** 登录过期 / 未登录的业务码（与后端 ErrorCode.UNAUTHORIZED 对齐）。 */
export const UNAUTHORIZED_CODE = 40100;
/** 网络层失败（uni.request / uploadFile 的 fail 回调）统一用 -1。 */
export const NETWORK_ERROR_CODE = -1;

/** 是否为登录过期 / 未登录错误。 */
export function isUnauthorized(e: unknown): boolean {
  return e instanceof RequestError && e.code === UNAUTHORIZED_CODE;
}

/** 是否为网络中断 / 请求失败。 */
export function isNetworkError(e: unknown): boolean {
  return e instanceof RequestError && e.code === NETWORK_ERROR_CODE;
}

/**
 * 把任意异常转为面向用户的明确提示。
 * - 登录过期：提示重新登录；
 * - 网络中断：提示检查网络后重试；
 * - 其余：使用后端 message 或兜底文案。
 */
export function formatError(e: unknown, fallback = '操作失败，请稍后重试'): string {
  if (isUnauthorized(e)) return '登录已过期，请重新登录';
  if (isNetworkError(e)) return '网络连接中断，请检查网络后重试';
  if (e instanceof RequestError) return e.message || fallback;
  if (e instanceof Error) return e.message || fallback;
  return fallback;
}
