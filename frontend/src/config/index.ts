/**
 * 前端运行时配置。
 * H5 开发态默认走 Vite 代理 (/api -> 后端)，故 baseUrl 留空即可走同源。
 * 小程序 / 生产可通过 VITE_API_BASE_URL 注入完整后端地址。
 */
// #ifdef H5
const H5_BASE = (import.meta.env.VITE_API_BASE_URL as string) || '';
// #endif

function resolveBaseUrl(): string {
  // #ifdef H5
  return H5_BASE;
  // #endif
  // #ifndef H5
  // 小程序等非 H5 端不支持代理，需显式后端地址
  return (
    (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_API_BASE_URL as string)) ||
    'http://localhost:3000'
  );
  // #endif
}

export const config = {
  apiBaseUrl: resolveBaseUrl(),
  apiPrefix: '/api',
} as const;
