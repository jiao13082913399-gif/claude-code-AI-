import bcrypt from 'bcryptjs';
import type { User } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { signToken } from '../utils/jwt';
import { toPublicUser, type AuthResult, type PublicUser } from '../types/auth';
import { AuthProvider, CommonStatus, UserRole } from '../constants/enums';

const BCRYPT_ROUNDS = 10;

/** 颁发登录态：签发 token + 脱敏用户。 */
function issueAuth(user: User): AuthResult {
  const token = signToken({ sub: user.id, username: user.username });
  return { token, user: toPublicUser(user) };
}

/**
 * Web 端账号密码登录。
 * 失败（用户不存在 / 密码错误 / 账号停用）返回明确错误。
 */
export async function loginWithPassword(
  username: string,
  password: string,
): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    throw AppError.unauthorized('用户名或密码错误');
  }
  if (user.status !== CommonStatus.ACTIVE) {
    throw AppError.forbidden('账号已停用，请联系管理员');
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw AppError.unauthorized('用户名或密码错误');
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  return issueAuth(updated);
}

/** 按 id 取当前用户（脱敏）。供 GET /api/auth/me 与 authGuard 使用。 */
export async function getUserById(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw AppError.unauthorized('用户不存在或登录已失效');
  }
  if (user.status !== CommonStatus.ACTIVE) {
    throw AppError.forbidden('账号已停用，请联系管理员');
  }
  return toPublicUser(user);
}

/**
 * 记录用户「录音/隐私授权」已确认。
 * 幂等：已确认过则保留首次确认时间，不覆盖。供首次登录隐私弹窗确认后调用。
 */
export async function recordPrivacyConsent(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw AppError.unauthorized('用户不存在或登录已失效');
  }
  if (user.status !== CommonStatus.ACTIVE) {
    throw AppError.forbidden('账号已停用，请联系管理员');
  }
  if (user.privacyConsentAt) {
    return toPublicUser(user);
  }
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { privacyConsentAt: new Date() },
  });
  return toPublicUser(updated);
}

/**
 * 小程序微信登录（第一版 mock）。
 * 真实环境应先用 code 调用微信 jscode2session 换取 openid/unionid；
 * mock 直接接收入参 openid/unionid。
 * - 已绑定 → 直接登录。
 * - 未绑定 → 自动创建用户并建立 wechat 绑定（openid/unionid → user_id）。
 */
export async function wechatLoginMock(input: {
  openid: string;
  unionid?: string;
  nickname?: string;
  avatar?: string;
}): Promise<AuthResult & { isNewUser: boolean }> {
  const existing = await prisma.userAuthBinding.findUnique({
    where: { provider_openId: { provider: AuthProvider.WECHAT, openId: input.openid } },
    include: { user: true },
  });

  if (existing?.user) {
    if (existing.user.status !== CommonStatus.ACTIVE) {
      throw AppError.forbidden('账号已停用，请联系管理员');
    }
    const updated = await prisma.user.update({
      where: { id: existing.user.id },
      data: { lastLoginAt: new Date() },
    });
    return { ...issueAuth(updated), isNewUser: false };
  }

  // 自动注册：占位用户名 + 占位密码哈希（微信用户无需密码登录）。
  const username = `wx_${input.openid.slice(0, 16)}`;
  const placeholderHash = await bcrypt.hash(`wx_${input.openid}_${Date.now()}`, BCRYPT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      username,
      passwordHash: placeholderHash,
      nickname: input.nickname ?? '微信用户',
      avatar: input.avatar ?? null,
      role: UserRole.DOCTOR,
      status: CommonStatus.ACTIVE,
      lastLoginAt: new Date(),
      authBindings: {
        create: {
          provider: AuthProvider.WECHAT,
          openId: input.openid,
          unionId: input.unionid ?? null,
        },
      },
    },
  });

  return { ...issueAuth(user), isNewUser: true };
}

/**
 * 将微信 openid/unionid 绑定到当前已登录用户。
 * 若该 openid 已绑定到其他账号 → 冲突。
 */
export async function bindWechat(
  userId: string,
  input: { openid: string; unionid?: string },
): Promise<PublicUser> {
  const existing = await prisma.userAuthBinding.findUnique({
    where: { provider_openId: { provider: AuthProvider.WECHAT, openId: input.openid } },
  });

  if (existing && existing.userId !== userId) {
    throw AppError.conflict('该微信已绑定其他账号');
  }

  if (!existing) {
    await prisma.userAuthBinding.create({
      data: {
        userId,
        provider: AuthProvider.WECHAT,
        openId: input.openid,
        unionId: input.unionid ?? null,
      },
    });
  } else if (input.unionid && existing.unionId !== input.unionid) {
    await prisma.userAuthBinding.update({
      where: { id: existing.id },
      data: { unionId: input.unionid },
    });
  }

  return getUserById(userId);
}
