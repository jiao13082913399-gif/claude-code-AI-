import type { User } from '@prisma/client';

/**
 * 对外返回的用户信息（已剔除 password_hash 等敏感字段）。
 * 任何接口都不得直接返回 Prisma User（含 passwordHash）。
 */
export interface PublicUser {
  id: string;
  username: string;
  phone: string | null;
  nickname: string | null;
  avatar: string | null;
  role: string;
  position: string | null;
  city: string | null;
  currentStoreId: string | null;
  isDirector: boolean;
  status: string;
  privacyConsentAt: string | null; // 录音/隐私授权确认时间；null 表示首次登录尚未确认
  createdAt: string;
  lastLoginAt: string | null;
}

/** 将 Prisma User 脱敏为可对外返回的 PublicUser。 */
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    username: user.username,
    phone: user.phone,
    nickname: user.nickname,
    avatar: user.avatar,
    role: user.role,
    position: user.position,
    city: user.city,
    currentStoreId: user.currentStoreId,
    isDirector: user.isDirector,
    status: user.status,
    privacyConsentAt: user.privacyConsentAt ? user.privacyConsentAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  };
}

/** 登录成功返回体 */
export interface AuthResult {
  token: string;
  user: PublicUser;
}
