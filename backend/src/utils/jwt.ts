import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './AppError';

/**
 * JWT 载荷。仅放置无敏感信息的最小标识，业务用户信息由 authGuard 实时查库获取。
 */
export interface JwtPayload {
  sub: string; // 用户 id
  username: string;
}

/** 签发 token。secret 来自环境变量 JWT_SECRET。 */
export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

/**
 * 校验并解析 token。失败（无效/过期）统一抛 401 AppError，
 * 由全局 errorHandler 转成统一 401 响应。
 */
export function verifyToken(token: string): JwtPayload {
  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    if (typeof decoded === 'string' || !decoded.sub || !('username' in decoded)) {
      throw AppError.unauthorized('登录凭证无效');
    }
    return { sub: String(decoded.sub), username: String(decoded.username) };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw AppError.unauthorized('登录已过期或凭证无效，请重新登录');
  }
}
